import { spawnSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import net from 'node:net';

function binary(name) {
  if (process.env.PG_BINDIR) return path.join(process.env.PG_BINDIR,name);
  const configured=spawnSync('pg_config',['--bindir'],{encoding:'utf8'});
  return configured.status===0 ? path.join(configured.stdout.trim(),name) : name;
}
function csvRows(text) {
  const rows=[];let row=[],value='',quoted=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(c==='"') { if(quoted && text[i+1]==='"'){value+='"';i++;}else quoted=!quoted; }
    else if(!quoted && (c===',' || c==='\n')) {row.push(value);value='';if(c==='\n'){rows.push(row);row=[];}}
    else if(c!=='\r' || quoted)value+=c;
  }
  if(value || row.length){row.push(value);rows.push(row);}return rows;
}
export async function startPostgres() {
  const dir=mkdtempSync(path.join(tmpdir(),'hydro-test-db-'));
  const port=await new Promise((resolve,reject)=>{const socket=net.createServer();socket.once('error',reject);socket.listen(0,'127.0.0.1',()=>{const p=socket.address().port;socket.close(()=>resolve(p));});});
  const init=spawnSync(binary('initdb'),['-D',dir,'-A','trust','--no-locale','-U','hydro_test'],{encoding:'utf8'});
  if(init.status!==0)throw Error('Temporary PostgreSQL init failed: '+init.stderr);
  const start=spawnSync(binary('pg_ctl'),['-D',dir,'-l',path.join(dir,'postgres.log'),'-o',`-h 127.0.0.1 -p ${port} -k ${dir}`,'-w','start'],{encoding:'utf8'});
  if(start.status!==0)throw Error('Temporary PostgreSQL startup failed: '+start.stderr);
  const args=['--no-psqlrc','-h','127.0.0.1','-p',String(port),'-U','hydro_test','-d','postgres','--quiet','--csv','--set=ON_ERROR_STOP=1','--pset=null=__HYDRO_NULL__'];
  async function query(query,params=[]) {
    // psql quoted variables handle values; arguments never pass through a shell.
    const vars=[];
    const statement=query.replace(/\$(\d+)/g,(_,n)=>{
      const value=params[Number(n)-1];
      if(value===null || value===undefined)return 'NULL';
      vars.push(`--set=p${n}=${value}`);return `:'p${n}'`;
    });
    const output=await new Promise((resolve,reject)=>{
      const child=spawn(binary('psql'),[...args,...vars],{stdio:['pipe','pipe','pipe']});let stdout='',stderr='';
      child.stdout.on('data',x=>stdout+=x);child.stderr.on('data',x=>stderr+=x);child.once('error',reject);
      child.once('close',code=>{if(code){const error=Error(stderr);if(stderr.includes('duplicate key value'))error.code='23505';reject(error);}else resolve(stdout);});
      child.stdin.end(statement+';\n');
    });
    const [columns=[],...raw]=csvRows(output);
    const boolean=new Set(['public_consent','public_name','active']);const numbers=new Set(['hits','retry_after','count','w','h','sort_order','source_serial','source_row','source_rows','matched_rows']);
    const fields=columns.map(name=>({name,dataTypeID:boolean.has(name)?16:numbers.has(name)?23:25}));
    const values=raw.map(row=>row.map(x=>x==='__HYDRO_NULL__'?null:x));
    const rows=values.map(row=>Object.fromEntries(fields.map((f,i)=>[f.name,row[i]===null?null:f.dataTypeID===16?row[i]==='t':f.dataTypeID===23?Number(row[i]):row[i]])));
    return {rows,fields,values};
  }
  async function sql(strings,...params){return(await query(strings.reduce((out,s,i)=>out+(i?`$${i}`:'')+s,''),params)).rows;}
  const stop=()=>spawnSync(binary('pg_ctl'),['-D',dir,'-m','fast','-w','stop'],{encoding:'utf8'});
  const migrate=async()=>{await query(readFileSync('db/schema.sql','utf8'));await query(readFileSync('db/shareholders.sql','utf8'));await query(readFileSync('db/gallery-visibility.sql','utf8'));await query(readFileSync('db/shareholder-register.sql','utf8'));await query(readFileSync('db/admin-controls.sql','utf8'));};
  async function lockRegisterRow(id) {
    if (!/^[a-f0-9-]{36}$/.test(id)) throw Error('Invalid synthetic register ID');
    const child=spawn(binary('psql'),args,{stdio:['pipe','pipe','pipe']});
    let output='',errors='';
    child.stderr.on('data',chunk=>{errors+=chunk;});
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Row lock fixture did not become ready')),5000);
      child.once('error',error=>{clearTimeout(timer);reject(error);});
      child.once('exit',code=>{if(code!==0){clearTimeout(timer);reject(Error(errors));}});
      child.stdout.on('data',chunk=>{
        output+=chunk;
        if(output.includes('HYDRO_ROW_LOCK_READY')){clearTimeout(timer);resolve();}
      });
      child.stdin.write("begin; select id from shareholder_register_entries where id='"+id+"' for update;\n\\echo HYDRO_ROW_LOCK_READY\n");
    });
    return ()=>new Promise((resolve,reject)=>{
      child.once('close',code=>code===0?resolve():reject(Error(errors)));
      child.stdin.end('commit;\n');
    });
  }
  return {query,sql,stop,migrate,dir,port,lockRegisterRow};
}
