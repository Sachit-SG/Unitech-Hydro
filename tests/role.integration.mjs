import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startPostgres } from './helpers/postgres.mjs';
import { sourceLoader } from './helpers/source-loader.mjs';
import { importShareholderRegister } from '../scripts/lib/import-shareholder-register.mjs';

test('runtime role supports company workflows but cannot read or change imported financial data',async()=>{
 const db=await startPostgres();process.env.SHAREHOLDER_DATA_KEY='42'.repeat(32);
 try {
  await db.migrate();
  await db.query('create role hydro_app nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls');
  await db.query(readFileSync('db/app-role-grants.sql','utf8'));
  await importShareholderRegister(db.sql,{sourceSha256:'f'.repeat(64),records:[{serial:1,sourceRow:2,name:'Synthetic Runtime Role',shares:10,amount:1000}]},{registerKey:'role-test',authorization:'Synthetic QA',publishNames:true});
  async function appSql(strings,...params){return(await db.query('set role hydro_app; '+strings.reduce((out,s,i)=>out+(i?'$'+i:'')+s,''),params)).rows;}
  const repo=sourceLoader({'@/lib/db':{getSql:()=>appSql,isDbConfigured:()=>true}})('@/lib/shareholders');
  assert.equal((await repo.searchShareholders('Synthetic Runtime',0)).results.length,1);
  const input={id:crypto.randomUUID(),name:'Synthetic Runtime Role',address:'Synthetic address',contact:'9800000000',citizenshipNumber:'TEST',nidNumber:'TEST',dmatNumber:'0000000000000991',dob:'1990-01-01',shares:null,publicConsent:true};
  await repo.submitShareholder(input);await repo.submitShareholder(input);
  const detail=await repo.getShareholderSubmission(input.id);
  assert.equal(detail.registerCandidates.length,1);
  await repo.reviewShareholderSubmission(input.id,'pending','approved',detail.registerCandidates[0].id);
  assert.equal((await repo.searchShareholders('Synthetic Runtime',0)).results[0].contact,input.contact);
  await repo.reviewShareholderSubmission(input.id,'approved','rejected');
  assert.equal((await repo.searchShareholders('Synthetic Runtime',0)).results[0].contact,null);
  await db.query("set role hydro_app; insert into posts(slug,title) values ('synthetic-role-post','Synthetic'); update posts set title='Updated' where slug='synthetic-role-post'; delete from posts where slug='synthetic-role-post'");
  await db.query("set role hydro_app; insert into gallery_hidden_images(project_id,src) values ('synthetic','/synthetic.png'); insert into rate_limit_buckets(bucket_key,hits) values ('synthetic-role',1) on conflict(bucket_key) do update set hits=2");
  await db.query("insert into rate_limit_buckets(bucket_key,hits,reset_at) values ('search:198.51.100.7',1,now()-interval '2 days'),('search:198.51.100.8',1,now()-interval '1 hour')");
  const limiter=sourceLoader({'@/lib/db':{getSql:()=>appSql,isDbConfigured:()=>true}})('@/lib/rate-limit');
  assert.equal((await limiter.checkRateLimit('search:198.51.100.9',5,60)).allowed,true);
  assert.deepEqual((await db.query("select bucket_key from rate_limit_buckets where bucket_key like 'search:%' order by 1")).rows.map(r=>r.bucket_key),['search:198.51.100.8','search:198.51.100.9']);
  await db.query('revoke delete on rate_limit_buckets from hydro_app');
  await db.query("insert into rate_limit_buckets(bucket_key,hits,reset_at) values ('search:198.51.100.10',1,now()-interval '2 days')");
  assert.equal((await limiter.checkRateLimit('search:198.51.100.11',5,60)).allowed,true,'limiter must keep working if the purge grant is missing');
  await db.query('grant delete on rate_limit_buckets to hydro_app');
  const protectedBefore=(await db.query('select id,private_details from shareholder_register_entries order by id')).rows;
  await assert.rejects(db.query('set role hydro_app; select private_details from shareholder_register_entries'),/permission denied/i);
  await assert.rejects(db.query("set role hydro_app; update shareholder_register_entries set private_details='Unauthorized'"),/permission denied/i);
  await assert.rejects(db.query('set role hydro_app; insert into shareholder_register_entries default values'),/permission denied/i);
  await assert.rejects(db.query('set role hydro_app; delete from shareholder_register_entries'),/permission denied/i);
  await assert.rejects(db.query('set role hydro_app; truncate shareholder_register_entries cascade'),/permission denied/i);
  await assert.rejects(db.query('set role hydro_app; insert into shareholder_import_batches default values'),/permission denied/i);
  await assert.rejects(db.query("set role hydro_app; update shareholder_import_batches set authorization_note='Unauthorized'"),/permission denied/i);
  await assert.rejects(db.query('set role hydro_app; delete from shareholder_import_batches'),/permission denied/i);
  assert.deepEqual((await db.query('select id,private_details from shareholder_register_entries order by id')).rows,protectedBefore);

  await assert.rejects(db.query("set role hydro_app; update shareholder_register_entries set name='Unauthorized'"),/permission denied/i);
  await assert.rejects(db.query('set role hydro_app; select * from shareholder_import_batches'),/permission denied/i);
  await assert.rejects(db.query('set role hydro_app; create table unauthorized_table(id int)'),/permission denied/i);
  await assert.rejects(db.query('set role hydro_app; create role unauthorized_role'),/permission denied/i);
  assert.equal((await db.query("select count(*) from pg_roles where rolname='hydro_app' and (rolsuper or rolcreatedb or rolcreaterole or rolbypassrls)")).rows[0].count,0);
  console.log('Runtime grants verified: submissions/retries/review/audit/search/CMS succeed; imported ciphertext/source edits/import metadata/schema/role creation denied.');
 } finally {delete process.env.SHAREHOLDER_DATA_KEY;db.stop();}
});
