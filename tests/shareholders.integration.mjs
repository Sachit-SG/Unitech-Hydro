import test from 'node:test';
import assert from 'node:assert/strict';
import { startPostgres } from './helpers/postgres.mjs';
import { sourceLoader } from './helpers/source-loader.mjs';

test('real PostgreSQL: submission, private review, consent-aware search, retries and concurrent decisions',async()=>{
  const db=await startPostgres();
  process.env.SHAREHOLDER_DATA_KEY='42'.repeat(32);
  try {
    await db.migrate(); await db.migrate(); // Additive migration is repeatable.
    const load=sourceLoader({'@/lib/db':{getSql:()=>db.sql,isDbConfigured:()=>true}});
    const repo=load('@/lib/shareholders');
    const base={id:'00000000-0000-4000-8000-000000000001',name:'Synthetic Person',address:'Synthetic Address',contact:'+9779800000000',citizenshipNumber:'TEST-CITIZEN',nidNumber:'TEST-NID',dmatNumber:'0000000000000001',dob:'1990-01-01',shares:20,publicConsent:true};
    assert.equal(await repo.submitShareholder(base),base.id);
    assert.equal(await repo.submitShareholder(base),base.id);
    assert.equal((await db.query('select count(*) from shareholder_submissions')).rows[0].count,1);
    await assert.rejects(repo.submitShareholder({...base,name:'Changed'}),e=>e.status===409);
    assert.equal((await repo.searchShareholders('Synthetic',0)).results.length,0);
    const detail=await repo.getShareholderSubmission(base.id);
    assert.equal(detail.details.citizenshipNumber,'TEST-CITIZEN');
    const stored=(await db.query('select private_details from shareholder_submissions')).rows[0].private_details;
    assert(!stored.includes(base.citizenshipNumber));assert(!stored.includes(base.dob));
    await repo.reviewShareholderSubmission(base.id,'pending','approved');
    const publicRows=(await repo.searchShareholders('Synthetic',0)).results;
    assert.deepEqual(Object.keys(publicRows[0]).sort(),['address','contact','name']);
    assert.equal(publicRows[0].name,base.name);
    assert.equal((await repo.searchShareholders('Syn%',0)).results.length,0,'wildcards are literal');
    await repo.reviewShareholderSubmission(base.id,'approved','rejected');
    assert.equal((await repo.searchShareholders('Synthetic',0)).results.length,0);
    const privateOnly={...base,id:'00000000-0000-4000-8000-000000000002',dmatNumber:'0000000000000002',publicConsent:false};
    await repo.submitShareholder(privateOnly);await repo.reviewShareholderSubmission(privateOnly.id,'pending','approved');
    assert.equal((await repo.searchShareholders('Synthetic',0)).results.length,0,'no consent means no public result');
    const concurrent={...base,id:'00000000-0000-4000-8000-000000000003',dmatNumber:'0000000000000003'};
    await repo.submitShareholder(concurrent);
    const decisions=await Promise.allSettled([repo.reviewShareholderSubmission(concurrent.id,'pending','approved'),repo.reviewShareholderSubmission(concurrent.id,'pending','rejected')]);
    assert.equal(decisions.filter(x=>x.status==='fulfilled').length,1);
    assert.equal(decisions.find(x=>x.status==='rejected').reason.status,409);
    const events=(await db.query('select count(*) from shareholder_review_events where submission_id = $1',[concurrent.id])).rows;
    assert.equal(events[0].count,1,'decision and audit event commit together');
    // A second live submission for one DMAT is refused at submit time; nothing is stored.
    const duplicate={...privateOnly,id:'00000000-0000-4000-8000-000000000004'};
    await assert.rejects(repo.submitShareholder(duplicate),e=>e.status===409&&/already have a submission/.test(e.message));
    const waiting={...base,id:'00000000-0000-4000-8000-000000000007',dmatNumber:'0000000000000007'};await repo.submitShareholder(waiting);
    await assert.rejects(repo.submitShareholder({...waiting,id:'00000000-0000-4000-8000-000000000005'}),e=>e.status===409,'pending also blocks');
    assert.equal(Number((await db.query('select count(*)::int as n from shareholder_submissions where id in ($1::uuid,$2::uuid)',[duplicate.id,'00000000-0000-4000-8000-000000000005'])).rows[0].n),0);
    // A rejected DMAT may submit again.
    const again={...base,id:'00000000-0000-4000-8000-000000000006'};
    assert.equal(await repo.submitShareholder(again),again.id);
    // Archiving frees submission, but the approved index still refuses a second approval.
    await repo.setShareholderSubmissionArchived(privateOnly.id,true);
    assert.equal(await repo.submitShareholder(duplicate),duplicate.id);
    await assert.rejects(repo.reviewShareholderSubmission(duplicate.id,'pending','approved'),e=>e.status===409);
    assert.equal((await repo.getShareholderSubmission(duplicate.id)).status,'pending');
    const galleryRepo=load('@/lib/repos');
    const gallery=load('@/lib/gallery-public');
    const seeded=await galleryRepo.createGalleryImage({project_id:'middle-iwa-khola',src:'/gallery/iwa-1.jpeg',alt:'Synthetic seeded photo',category:'Other'});
    assert((await gallery.getMergedGalleryForProject('middle-iwa-khola')).some(r=>r.src===seeded.src));
    await galleryRepo.deleteGalleryImage(seeded.id);
    assert(!(await gallery.getMergedGalleryForProject('middle-iwa-khola')).some(r=>r.src===seeded.src),'deleted built-in photo cannot reappear');
    assert.equal((await galleryRepo.listHiddenGalleryImages('middle-iwa-khola')).length,1);
    // Search QA fixtures: only synthetic names and deliberately public contact fields.
    await db.query(`insert into shareholder_submissions
      (id,name,address,contact,private_details,identity_fingerprint,submission_fingerprint,public_consent,status)
      select gen_random_uuid(), 'Pagination QA Person ' || lpad(n::text,2,'0'), 'Synthetic Address', '9800000000',
      'synthetic-search-fixture', 'page-' || n::text, 'digest-' || n::text, true, 'approved'
      from generate_series(1,25) n`);
    const first=await repo.searchShareholders('Pagination QA',0),second=await repo.searchShareholders('Pagination QA',1);
    assert.equal(first.results.length,20);assert.equal(first.hasMore,true);
    assert.equal(second.results.length,5);assert.equal(second.hasMore,false);
    assert.equal(new Set([...first.results,...second.results].map(r=>r.name)).size,25);
    assert.equal((await repo.searchShareholders('No such synthetic person',0)).results.length,0);
    for (const literal of ['%', '_', "' OR 1=1 --", String.fromCharCode(92)]) {
      assert.equal((await repo.searchShareholders(literal,0)).results.length,0,'untrusted search is literal/parameterized');
    }
    await db.query(`insert into shareholder_submissions
      (id,name,address,contact,private_details,identity_fingerprint,submission_fingerprint,public_consent,status)
      values (gen_random_uuid(),$1,'Synthetic Address','9800000000','synthetic-search-fixture','unicode','unicode',true,'approved')`,['परीक्षण शेयरधनी']);
    assert.equal((await repo.searchShareholders('परीक्षण',0)).results[0].name,'परीक्षण शेयरधनी');
    console.log('Verified: repeatable schema, encrypted storage, retry deduplication, pending exclusion, explicit public fields, consent, unpublish, concurrent review, unique approved identity, atomic audit event.');
  } finally {delete process.env.SHAREHOLDER_DATA_KEY;db.stop();}
});
