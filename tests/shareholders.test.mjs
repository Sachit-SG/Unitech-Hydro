import test from 'node:test';
import assert from 'node:assert/strict';
import { sourceLoader } from './helpers/source-loader.mjs';
const sample={requestId:'00000000-0000-4000-8000-000000000001',name:'Synthetic Shareholder',address:'Test Address',contact:'+977 9800000000',citizenshipNumber:'SYNTHETIC-CITIZEN',nidNumber:'SYNTHETIC-NID',dmatNumber:'0000000000000001',dob:'1990-02-28',shares:20,processingConsent:true,publicConsent:false};

test('required shareholder fields and processing consent are validated; shares are optional',()=>{
  const {sanitizeShareholderInput}=sourceLoader()('@/lib/shareholder-input');
  assert.equal(sanitizeShareholderInput(sample).contact,'+9779800000000');
  assert.equal(sanitizeShareholderInput({...sample, shares:undefined}).shares,null);
  assert.equal(sanitizeShareholderInput({...sample, shares:null}).shares,null);
  for(const field of ['name','address','contact','citizenshipNumber','nidNumber','dmatNumber','dob','processingConsent','publicConsent']) {
    const body={...sample};delete body[field];assert.throws(()=>sanitizeShareholderInput(body),field);
  }
  for(const patch of [{dob:'2025-02-30'},{dob:'2999-01-01'},{shares:1.5},{shares:-1},{dmatNumber:'123'},{name:42},{publicConsent:'true'}])assert.throws(()=>sanitizeShareholderInput({...sample,...patch}));
});

test('private payload encryption round-trips and binds ciphertext to its record',async()=>{
  process.env.SHAREHOLDER_DATA_KEY='42'.repeat(32);
  const crypt=sourceLoader()('@/lib/shareholder-private');
  const details={citizenshipNumber:sample.citizenshipNumber,dob:sample.dob};
  const sealed=await crypt.sealShareholderDetails(sample.requestId,details);
  assert(!sealed.includes(sample.citizenshipNumber));
  assert.deepEqual(await crypt.openShareholderDetails(sample.requestId,sealed),details);
  await assert.rejects(crypt.openShareholderDetails('another-record',sealed));
  assert.equal(await crypt.shareholderFingerprint('a'),await crypt.shareholderFingerprint('a'));
  assert.notEqual(await crypt.shareholderFingerprint('a'),await crypt.shareholderFingerprint('b'));
  process.env.SHAREHOLDER_DATA_KEY='43'.repeat(32);await assert.rejects(crypt.openShareholderDetails(sample.requestId,sealed));
  delete process.env.SHAREHOLDER_DATA_KEY;await assert.rejects(crypt.sealShareholderDetails('id',details),e=>e.status===503);
});

test('search strips unexpected private fields even if a service response contains them',async()=>{
  let query='';let params;
  const sql=async(strings,...values)=>{query=strings.join('?');params=values;return [{name:'Synthetic',address:'Test',contact:'9800000000',private_details:'NEVER PUBLIC',dob:'1990-01-01',shares:20}];};
  const api=sourceLoader({'@/lib/db':{getSql:()=>sql,isDbConfigured:()=>true}})('@/lib/shareholders');
  const result=await api.searchShareholders('Syn%',0);
  assert.deepEqual(Object.keys(result.results[0]).sort(),['address','contact','name']);
  assert(!query.includes('select *'));assert(query.includes("s.status = 'approved' and s.public_consent = true"));
  assert.equal(params[0],'syn\\%%');
});

test('shareholder collection is disabled by default',()=>{
  delete process.env.SHAREHOLDER_FORMS_ENABLED;
  const svc=sourceLoader({'@/lib/db':{isDbConfigured:()=>true}})('@/lib/shareholders');
  assert.equal(svc.shareholderFeatureEnabled(),false);assert.throws(()=>svc.requireShareholderService(),e=>e.status===503);
});


test('public search API validates queries, pagination and throttling',async()=>{
  const original=process.env.SHAREHOLDER_FORMS_ENABLED;process.env.SHAREHOLDER_FORMS_ENABLED='true';
  let queries=0;let allowed=true;
  const load=sourceLoader({
    '@/lib/shareholders':{requireShareholderDirectory:()=>{},searchShareholders:async()=>{queries++;return {results:[],hasMore:false};}},
    '@/lib/rate-limit':{enforceRateLimit:async()=>({allowed,retryAfterSeconds:30})},
  });
  try{
    const route=load('@/app/api/shareholders/route');
    for(const query of ['', '?q=ab','?q=%20%20%20','?q=Valid&page=-1','?q=Valid&page=1.5','?q=Valid&page=101','?q=Valid&page=oops','?q='+('a'.repeat(101))]){
      const result=await route.GET(new Request('https://example.test/api/shareholders'+query));
      assert.equal(result.status,400,query);
    }
    assert.equal(queries,0);
    const noMatch=await route.GET(new Request('https://example.test/api/shareholders?q=Valid'));
    assert.equal(noMatch.status,200);assert.deepEqual(await noMatch.json(),{results:[],hasMore:false});
    assert.equal(noMatch.headers.get('cache-control'),'no-store');
    allowed=false;
    const limited=await route.GET(new Request('https://example.test/api/shareholders?q=Valid'));
    assert.equal(limited.status,429);assert.equal(limited.headers.get('retry-after'),'30');
    assert.equal(queries,1);
  } finally { if(original===undefined)delete process.env.SHAREHOLDER_FORMS_ENABLED;else process.env.SHAREHOLDER_FORMS_ENABLED=original; }
});

test('public search reports a database failure instead of a successful empty result',async()=>{
  const load=sourceLoader({
    '@/lib/shareholders':{requireShareholderDirectory:()=>{},searchShareholders:async()=>{throw Error('synthetic outage');}},
    '@/lib/rate-limit':{enforceRateLimit:async()=>({allowed:true})},
  });
  const result=await load('@/app/api/shareholders/route').GET(new Request('https://example.test/api/shareholders?q=Valid'));
  assert.equal(result.status,500);assert.deepEqual(Object.keys(await result.json()),['error']);
});


test('directory can serve authorized names while submissions remain closed',async()=>{
  const previous={directory:process.env.SHAREHOLDER_DIRECTORY_ENABLED,forms:process.env.SHAREHOLDER_FORMS_ENABLED};
  process.env.SHAREHOLDER_DIRECTORY_ENABLED='true';process.env.SHAREHOLDER_FORMS_ENABLED='false';
  const sql=async()=>[{name:'Synthetic Directory',address:null,contact:null,private_details:'NEVER PUBLIC'}];
  const load=sourceLoader({'@/lib/db':{getSql:()=>sql,isDbConfigured:()=>true},'@/lib/rate-limit':{enforceRateLimit:async()=>({allowed:true})}});
  try{
    const route=load('@/app/api/shareholders/route');
    const search=await route.GET(new Request('https://example.test/api/shareholders?q=Synthetic'));
    assert.equal(search.status,200);assert.deepEqual(await search.json(),{results:[{name:'Synthetic Directory',address:null,contact:null}],hasMore:false});
    const submission=await route.POST(new Request('https://example.test/api/shareholders',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(sample)}));
    assert.equal(submission.status,503);
    process.env.SHAREHOLDER_DIRECTORY_ENABLED='false';process.env.SHAREHOLDER_FORMS_ENABLED='true';
    assert.equal((await route.GET(new Request('https://example.test/api/shareholders?q=Synthetic'))).status,503);
  }finally{
    for(const [key,value] of [['SHAREHOLDER_DIRECTORY_ENABLED',previous.directory],['SHAREHOLDER_FORMS_ENABLED',previous.forms]]){if(value===undefined)delete process.env[key];else process.env[key]=value;}
  }
});

test('directory-only page exposes search and keeps identity inputs absent',()=>{
  const {createElement}=sourceLoader()('react');const {renderToStaticMarkup}=sourceLoader()('react-dom/server');
  const {ShareholderForm}=sourceLoader()(process.cwd()+'/src/components/shareholders/shareholder-form.tsx');
  const html=renderToStaticMarkup(createElement(ShareholderForm,{enabled:false,directoryEnabled:true}));
  assert(html.includes('shareholder-search'));assert(html.includes('detail submissions will open soon'));
  for(const key of ['citizenshipNumber','nidNumber','dmatNumber','processingConsent'])assert(!html.includes(key),key);
});

test('CSV cells neutralise spreadsheet formulas and quote safely',()=>{
  const {csvCell,toCsv}=sourceLoader()('@/lib/shareholder-csv');
  for(const bad of ['=HYPERLINK("x")','+1+cmd','-2*3','@SUM(A1)','\tx','\rx'])assert.equal(csvCell(bad)[1],"'",bad);
  assert.equal(csvCell('Ram "Shyam"'),'"Ram ""Shyam"""');
  assert.equal(csvCell(null),'""');
  assert.equal(csvCell('+9779812345678'),'"+9779812345678"','phone numbers stay readable');
  assert.equal(csvCell('-1+2'),'"\'-1+2"');
  const csv=toCsv(['Name'],[['a,b'],['line\nbreak']]);
  assert(csv.startsWith('﻿"Name"\r\n'));assert(csv.includes('"a,b"'));assert(csv.includes('"line\nbreak"'));
});

test('review checks: only an approved DMAT blocks, including an archived approval',()=>{
  const {reviewChecks,ageOn}=sourceLoader()('@/lib/shareholder-checks');
  const base={dob:'1990-06-15',today:'2026-12-21',sameDmat:[],samePhone:[]};
  assert.equal(ageOn('1990-12-22','2026-12-21'),35);assert.equal(ageOn('1990-12-21','2026-12-21'),36);
  let r=reviewChecks(base);assert.equal(r.blocksApproval,false);assert(r.checks.every(c=>c.level==='ok'));
  r=reviewChecks({...base,sameDmat:[{name:'A',status:'rejected',archived:false}],samePhone:[{name:'B',status:'pending',archived:false}]});
  assert.equal(r.blocksApproval,false);assert.deepEqual(r.checks.map(c=>c.level),['warn','warn','ok']);
  assert.equal(reviewChecks({...base,sameDmat:[{name:'A',status:'approved',archived:false}]}).blocksApproval,true);
  r=reviewChecks({...base,sameDmat:[{name:'A',status:'approved',archived:true}]});
  assert.equal(r.blocksApproval,true);assert.match(r.checks[0].detail,/delete the archived record/);
  r=reviewChecks({...base,dob:'2015-01-01'});assert.equal(r.blocksApproval,false);assert.equal(r.checks[2].level,'fail');
});
