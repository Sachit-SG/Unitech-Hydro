import test from 'node:test';
import assert from 'node:assert/strict';
import { startPostgres } from './helpers/postgres.mjs';
import { sourceLoader } from './helpers/source-loader.mjs';
import { importShareholderRegister, verifyShareholderRegister } from '../scripts/lib/import-shareholder-register.mjs';

test('imported name-only register stays separate until staff verify a completion',async()=>{
 const db=await startPostgres();process.env.SHAREHOLDER_DATA_KEY='42'.repeat(32);
 try {
  await db.migrate();await db.migrate();
  const manifest={sourceSha256:'a'.repeat(64),records:[
   {serial:1,sourceRow:2,name:'Synthetic Same Name',shares:10,amount:1000},
   {serial:2,sourceRow:3,name:'Synthetic Same Name',shares:20,amount:2000},
   {serial:3,sourceRow:4,name:'Synthetic Other Person',shares:30,amount:3000},
  ]};
  const options={registerKey:'synthetic-register',authorization:'Synthetic QA authorization only',publishNames:true};
  await importShareholderRegister(db.sql,manifest,options);
  await importShareholderRegister(db.sql,manifest,options);
  assert.deepEqual(await verifyShareholderRegister(db.sql,manifest,options.registerKey),{verifiedRows:3,totalRegisterRows:3});
  assert.equal((await db.query('select count(*) from shareholder_import_batches')).rows[0].count,1);
  const changed={sourceSha256:'b'.repeat(64),records:[{serial:4,sourceRow:5,name:'Must Roll Back',shares:1,amount:100},{...manifest.records[0],shares:999}]};
  await assert.rejects(importShareholderRegister(db.sql,changed,options));
  assert.equal((await db.query('select count(*) from shareholder_register_entries')).rows[0].count,3,'batch cannot partially apply');
  assert.equal((await db.query('select count(*) from shareholder_import_batches')).rows[0].count,1,'failed batch metadata rolls back');
  const repo=sourceLoader({'@/lib/db':{getSql:()=>db.sql,isDbConfigured:()=>true}})('@/lib/shareholders');
  let results=(await repo.searchShareholders('Synthetic Same',0)).results;
  assert.equal(results.length,2,'duplicate names are distinct source records');
  for(const row of results){assert.deepEqual(Object.keys(row).sort(),['address','contact','name']);assert.equal(row.address,null);assert.equal(row.contact,null);}
  const profile={id:crypto.randomUUID(),name:'Synthetic Same Name',address:'Synthetic Verified Address',contact:'9800000000',citizenshipNumber:'TEST-CITIZEN',nidNumber:'TEST-NID',dmatNumber:'0000000000000001',dob:'1990-01-01',shares:null,publicConsent:true};
  await repo.submitShareholder(profile);
  assert.equal((await repo.searchShareholders('Synthetic Same',0)).results.filter(r=>r.contact!==null).length,0);
  const detail=await repo.getShareholderSubmission(profile.id);
  assert.equal(detail.registerCandidates.length,2);
  await assert.rejects(repo.reviewShareholderSubmission(profile.id,'pending','approved'),e=>e.status===409,'a name alone is not a link');
  const first=detail.registerCandidates.find(r=>Number(r.source_serial)===1).id;
  await repo.reviewShareholderSubmission(profile.id,'pending','approved',first);
  results=(await repo.searchShareholders('Synthetic Same',0)).results;
  assert.equal(results.length,2,'linked completion is not duplicated as a third public record');
  assert.equal(results.filter(r=>r.contact===profile.contact).length,1);
  await repo.reviewShareholderSubmission(profile.id,'approved','rejected');
  assert.equal((await repo.searchShareholders('Synthetic Same',0)).results.filter(r=>r.contact!==null).length,0,'register name remains but rejected contacts disappear');
  assert.deepEqual(await verifyShareholderRegister(db.sql,manifest,options.registerKey),{verifiedRows:3,totalRegisterRows:3},'completion never overwrites source financial values');
  const claimantA={...profile,id:crypto.randomUUID(),dmatNumber:'0000000000000002'};
  const claimantB={...profile,id:crypto.randomUUID(),dmatNumber:'0000000000000003'};
  await repo.submitShareholder(claimantA);await repo.submitShareholder(claimantB);
  const claims=await Promise.allSettled([repo.reviewShareholderSubmission(claimantA.id,'pending','approved',first),repo.reviewShareholderSubmission(claimantB.id,'pending','approved',first)]);
  assert.equal(claims.filter(x=>x.status==='fulfilled').length,1,'only one completion may claim a register row');
  assert.equal(claims.find(x=>x.status==='rejected').reason.status,409);

  console.log('Verified import retry, duplicate-name preservation, atomic conflict rollback, independent decrypted readback, name-only search, explicit private staff matching and contact removal.');
 } finally {delete process.env.SHAREHOLDER_DATA_KEY;db.stop();}
});


test('verification rejects an incomplete source serial set',async()=>{
 const db=await startPostgres();process.env.SHAREHOLDER_DATA_KEY='42'.repeat(32);
 try {
  await db.migrate();
  const input={sourceSha256:'c'.repeat(64),records:[
   {serial:1,sourceRow:2,name:'Synthetic First',shares:1,amount:100},
   {serial:2,sourceRow:3,name:'Synthetic Second',shares:2,amount:200},
  ]};
  await importShareholderRegister(db.sql,input,{registerKey:'exact-source',authorization:'Synthetic QA',publishNames:true});
  await assert.rejects(verifyShareholderRegister(db.sql,{...input,records:[input.records[0]]},'exact-source'),/serial set|row count/i);
 } finally {delete process.env.SHAREHOLDER_DATA_KEY;db.stop();}
});

test('retry refuses an implicit publication change and readback verifies publication',async()=>{
 const db=await startPostgres();process.env.SHAREHOLDER_DATA_KEY='42'.repeat(32);
 try {
  await db.migrate();
  const input={sourceSha256:'d'.repeat(64),records:[{serial:1,sourceRow:2,name:'Synthetic Private Register',shares:1,amount:100}]};
  const options={registerKey:'publication-policy',authorization:'Synthetic QA',publishNames:false};
  await importShareholderRegister(db.sql,input,options);
  await assert.rejects(importShareholderRegister(db.sql,input,{...options,publishNames:true}));
  await assert.rejects(verifyShareholderRegister(db.sql,input,options.registerKey,{publishNames:true}),/publication/i);
  assert.equal((await db.query('select public_name from shareholder_register_entries')).rows[0].public_name,false);
 } finally {delete process.env.SHAREHOLDER_DATA_KEY;db.stop();}
});

test('forced contested register lock cannot approve two replacement claims',async()=>{
 const db=await startPostgres();process.env.SHAREHOLDER_DATA_KEY='42'.repeat(32);
 let release;
 try {
  await db.migrate();
  const input={sourceSha256:'e'.repeat(64),records:[{serial:1,sourceRow:2,name:'Synthetic Locked Claim',shares:1,amount:100}]};
  await importShareholderRegister(db.sql,input,{registerKey:'locked-claims',authorization:'Synthetic QA',publishNames:true});
  const registerId=(await db.query('select id from shareholder_register_entries')).rows[0].id;
  const repo=sourceLoader({'@/lib/db':{getSql:()=>db.sql,isDbConfigured:()=>true}})('@/lib/shareholders');
  const first={id:crypto.randomUUID(),name:'Synthetic Locked Claim',address:'Synthetic address',contact:'9800000000',citizenshipNumber:'TEST',nidNumber:'TEST',dmatNumber:'0000000000000101',dob:'1990-01-01',shares:null,publicConsent:true};
  await repo.submitShareholder(first);await repo.reviewShareholderSubmission(first.id,'pending','approved',registerId);await repo.reviewShareholderSubmission(first.id,'approved','rejected');
  const a={...first,id:crypto.randomUUID(),dmatNumber:'0000000000000102'},b={...first,id:crypto.randomUUID(),dmatNumber:'0000000000000103'};
  await repo.submitShareholder(a);await repo.submitShareholder(b);
  release=await db.lockRegisterRow(registerId);
  const settled=Promise.allSettled([repo.reviewShareholderSubmission(a.id,'pending','approved',registerId),repo.reviewShareholderSubmission(b.id,'pending','approved',registerId)]);
  const deadline=Date.now()+5000;let waiters=0;
  while(Date.now()<deadline){
   waiters=Number((await db.query("select count(*) from pg_stat_activity where wait_event_type='Lock' and query like '%with candidate as%'")).rows[0].count);
   if(waiters===2)break;
   await new Promise(resolve=>setTimeout(resolve,20));
  }
  assert.equal(waiters,2,'both independent review connections reached the contested lock');
  await release();release=null;
  const results=await settled;
  assert.equal(results.filter(x=>x.status==='fulfilled').length,1,'only one replacement claim can approve');
  assert.equal((await db.query("select count(*) from shareholder_submissions where status='approved'")).rows[0].count,1);
  assert.equal((await repo.searchShareholders('Synthetic Locked',0)).results.length,1);
 } finally {if(release)await release();delete process.env.SHAREHOLDER_DATA_KEY;db.stop();}
});
