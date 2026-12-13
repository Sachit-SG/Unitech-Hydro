/** Local synthetic-data preview only. Never load this transport into a deployment. */
import { startPostgres } from './postgres.mjs';
import { importShareholderRegister } from '../../scripts/lib/import-shareholder-register.mjs';
const db=await startPostgres();await db.migrate();
const fixtureUrl='postgresql://hydro_test:synthetic-fixture@hydro-fixture.neon.tech/postgres';
Object.assign(process.env,{
  NODE_ENV:'production',DATABASE_URL:fixtureUrl,
  SHAREHOLDER_FORMS_ENABLED:'true',SHAREHOLDER_DIRECTORY_ENABLED:'true',SHAREHOLDER_DATA_KEY:'42'.repeat(32),
  ADMIN_SECRET:'local-synthetic-admin',SESSION_SIGNING_SECRET:'local-synthetic-signing-key-at-least-32-characters',
});
await importShareholderRegister(db.sql,{sourceSha256:'f'.repeat(64),records:[
  {serial:1,sourceRow:2,name:'Synthetic Register Shareholder',shares:10,amount:1000},
  {serial:2,sourceRow:3,name:'Synthetic Duplicate Name',shares:20,amount:2000},
  {serial:3,sourceRow:4,name:'Synthetic Duplicate Name',shares:30,amount:3000},
]},{registerKey:'synthetic-register',authorization:'Synthetic local QA only',publishNames:true});
const originalFetch=globalThis.fetch;
globalThis.fetch=async(input,options)=>{
  const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url);
  if(url.hostname.endsWith('.neon.tech')){
    const headers=new Headers(options?.headers);
    if(new URL(headers.get('Neon-Connection-String')).hostname!=='hydro-fixture.neon.tech')throw Error('Real database connections are forbidden in this fixture');
    const {query,params}=JSON.parse(options.body);
    try{
      const result=await db.query(query,params);
      return Response.json({fields:result.fields,rows:result.values,rowCount:result.rows.length,command:'SELECT'});
    }catch(err){console.error('Synthetic query error:',err.message);return Response.json({message:'Synthetic database query failed',code:err.code},{status:400});}
  }
  return originalFetch(input,options);
};
let stopped=false;
function stop(){if(stopped)return;stopped=true;db.stop();}
process.on('exit',stop);process.on('SIGINT',()=>{stop();process.exit(0);});process.on('SIGTERM',()=>{stop();process.exit(0);});
console.log('Synthetic preview only. Admin password: local-synthetic-admin. Temporary PostgreSQL port:',db.port);
process.argv=[process.argv[0],'next','start','--hostname','127.0.0.1','--port','3127'];
await import('next/dist/bin/next');
