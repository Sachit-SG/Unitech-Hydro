import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startPostgres } from './helpers/postgres.mjs';
import { sourceLoader } from './helpers/source-loader.mjs';
import { importShareholderRegister } from '../scripts/lib/import-shareholder-register.mjs';

test('admin archive, delete, retention and register visibility work under the runtime role', async () => {
  const db = await startPostgres(); process.env.SHAREHOLDER_DATA_KEY = '42'.repeat(32);
  try {
    await db.migrate();
    await db.query('create role hydro_app nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls');
    await db.query(readFileSync('db/app-role-grants.sql', 'utf8'));
    await importShareholderRegister(db.sql, { sourceSha256: 'e'.repeat(64), records: [
      { serial: 1, sourceRow: 2, name: 'Synthetic Linked Holder', shares: 10, amount: 1000 },
      { serial: 2, sourceRow: 3, name: 'Synthetic Hidden Holder', shares: 20, amount: 2000 },
    ] }, { registerKey: 'controls-test', authorization: 'Synthetic QA', publishNames: true });
    async function appSql(strings, ...params) { return (await db.query('set role hydro_app; ' + strings.reduce((out, s, i) => out + (i ? '$' + i : '') + s, ''), params)).rows; }
    const repo = sourceLoader({ '@/lib/db': { getSql: () => appSql, isDbConfigured: () => true } })('@/lib/shareholders');
    const popup = sourceLoader({ '@/lib/db': { getSql: () => appSql, isDbConfigured: () => true } })('@/lib/repos');
    const search = async (q) => (await repo.searchShareholders(q, 0)).results;
    const submission = (name, dmat) => ({ id: crypto.randomUUID(), name, address: 'Synthetic address', contact: '9800000000', citizenshipNumber: 'TEST', nidNumber: 'TEST', dmatNumber: dmat, dob: '1990-01-01', shares: null, publicConsent: true });

    // Approved + linked submission shows contact in search.
    const linked = submission('Synthetic Linked Holder', '0000000000000101');
    await repo.submitShareholder(linked);
    const detail = await repo.getShareholderSubmission(linked.id);
    await repo.reviewShareholderSubmission(linked.id, 'pending', 'approved', detail.registerCandidates[0].id);
    assert.equal((await search('Synthetic Linked'))[0].contact, linked.contact);

    // Archive hides contact from search and moves the record to the archived view.
    await repo.setShareholderSubmissionArchived(linked.id, true);
    assert.equal((await search('Synthetic Linked'))[0].contact, null, 'archived record must not publish contact');
    assert.equal((await repo.listShareholderSubmissions('approved', 0)).length, 0);
    assert.equal((await repo.listShareholderSubmissions('archived', 0)).length, 1);
    await assert.rejects(repo.reviewShareholderSubmission(linked.id, 'approved', 'rejected'), /Record changed/, 'archived records cannot be reviewed');

    // Restore brings it back; delete refuses approved records.
    await repo.setShareholderSubmissionArchived(linked.id, false);
    assert.equal((await search('Synthetic Linked'))[0].contact, linked.contact);
    await assert.rejects(repo.deleteRemovableShareholderSubmission(linked.id), /Only rejected or archived/);
    assert.equal(Number((await db.query('select count(*)::int as n from shareholder_submissions where id=$1', [linked.id])).rows[0].n), 1);

    // Archived delete removes submission + history, unlinks register row, logs without personal data.
    await repo.setShareholderSubmissionArchived(linked.id, true);
    await repo.deleteRemovableShareholderSubmission(linked.id);
    assert.equal(Number((await db.query('select count(*)::int as n from shareholder_submissions where id=$1', [linked.id])).rows[0].n), 0);
    assert.equal(Number((await db.query('select count(*)::int as n from shareholder_review_events where submission_id=$1', [linked.id])).rows[0].n), 0);
    assert.equal((await db.query("select linked_submission_id from shareholder_register_entries where source_serial=1")).rows[0].linked_submission_id, null);
    const log = (await db.query('select * from shareholder_deletion_log')).rows;
    assert.equal(log.length, 1); assert.deepEqual(Object.keys(log[0]).sort(), ['deleted_at', 'from_status', 'id', 'reason']); assert.equal(log[0].reason, 'admin_request');
    assert.equal((await search('Synthetic Linked')).length, 1, 'register name stays after its submission is deleted');

    // Retention: rejected over 90 days ago is purged; recent rejection is kept.
    const old = submission('Synthetic Old Rejection', '0000000000000102');
    const recent = submission('Synthetic Recent Rejection', '0000000000000103');
    await repo.submitShareholder(old); await repo.submitShareholder(recent);
    await repo.reviewShareholderSubmission(old.id, 'pending', 'rejected');
    await repo.reviewShareholderSubmission(recent.id, 'pending', 'rejected');
    await db.query("update shareholder_submissions set reviewed_at = now() - interval '91 days' where id=$1", [old.id]);
    assert.equal(await repo.purgeExpiredRejectedSubmissions(), 1);
    assert.deepEqual((await db.query('select id from shareholder_submissions order by id')).rows.map((r) => r.id), [recent.id]);

    // Register hide removes the name and any linked submission from search; show restores it.
    const [hidden] = await repo.searchRegisterEntries('Synthetic Hidden');
    const linkedHidden = submission('Synthetic Hidden Holder', '0000000000000104');
    await repo.submitShareholder(linkedHidden);
    await repo.reviewShareholderSubmission(linkedHidden.id, 'pending', 'approved', hidden.id);
    assert.equal((await search('Synthetic Hidden')).length, 1);
    await repo.setRegisterNameVisibility(hidden.id, false);
    assert.equal((await search('Synthetic Hidden')).length, 0, 'hidden register name must not leak through its linked submission');
    assert.equal((await repo.searchRegisterEntries('Synthetic Hidden'))[0].public_name, false, 'admin still sees hidden names');
    await repo.setRegisterNameVisibility(hidden.id, true);
    assert.equal((await search('Synthetic Hidden'))[0].contact, linkedHidden.contact);

    // Popup archive under the runtime role.
    const img = await popup.createPopupImage('data:image/png;base64,AAAA');
    assert.equal((await popup.setPopupImageActive(img.id, false)).active, false);
    assert.equal((await popup.listPopupImages({ activeOnly: true })).length, 0);
    assert.equal((await popup.setPopupImageActive(img.id, true)).active, true);

    // Runtime role still cannot read or alter imported private data or register names.
    await assert.rejects(db.query('set role hydro_app; select private_details from shareholder_register_entries'), /permission denied/i);
    await assert.rejects(db.query("set role hydro_app; update shareholder_register_entries set name='Unauthorized'"), /permission denied/i);
    await assert.rejects(db.query('set role hydro_app; delete from shareholder_register_entries'), /permission denied/i);
    await assert.rejects(db.query('set role hydro_app; delete from shareholder_deletion_log'), /permission denied/i);
    await assert.rejects(db.query('set role hydro_app; select * from shareholder_deletion_log'), /permission denied/i);
  } finally { delete process.env.SHAREHOLDER_DATA_KEY; db.stop(); }
});
