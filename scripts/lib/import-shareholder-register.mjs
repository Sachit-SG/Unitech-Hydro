import { createShareholderCrypto } from "../../src/lib/shareholder-crypto.mjs";

/** One atomic SQL statement; mismatched existing serials fail rather than overwrite. */
export async function importShareholderRegister(sql, input, options) {
  const { shareholderFingerprint, sealShareholderDetails } = createShareholderCrypto();
  if (!/^[a-z0-9-]{1,80}$/.test(options.registerKey)) throw Error("Invalid register key");
  if (!options.authorization?.trim()) throw Error("A publication/import authority note is required");
  if (!/^[a-f0-9]{64}$/.test(input.sourceSha256) || !input.records?.length) throw Error("Invalid source manifest");
  const records=[];
  const serials=new Set();
  for(const row of input.records) {
    if(!Number.isSafeInteger(row.serial)||row.serial<1||serials.has(row.serial)||!Number.isSafeInteger(row.sourceRow)||row.sourceRow<2||typeof row.name!=="string"||!row.name.trim()||row.name.length>120||!Number.isSafeInteger(row.shares)||row.shares<0||!Number.isSafeInteger(row.amount)||row.amount<0) throw Error("Invalid import row; nothing written");
    serials.add(row.serial);
    const id=crypto.randomUUID();
    records.push({id,serial:row.serial,source_row:row.sourceRow,name:row.name,
      private_details:await sealShareholderDetails(id,{shares:row.shares,amount:row.amount}),
      fingerprint:await shareholderFingerprint(`register:${options.registerKey}:${JSON.stringify(row)}`)});
  }
  const rows=await sql`with batch as (
    insert into shareholder_import_batches(register_key, source_sha256, source_rows, authorization_note)
    values (${options.registerKey},${input.sourceSha256},${records.length},${options.authorization})
    on conflict(register_key,source_sha256) do update set source_sha256=excluded.source_sha256 returning id
  ), imported as (
    insert into shareholder_register_entries as existing
      (id,register_key,source_serial,source_row,source_batch_id,name,private_details,import_fingerprint,public_name)
    select x.id,${options.registerKey},x.serial,x.source_row,batch.id,x.name,x.private_details,x.fingerprint,${options.publishNames===true}
    from jsonb_to_recordset(${JSON.stringify(records)}::jsonb) as x(id uuid,serial int,source_row int,name text,private_details text,fingerprint text) cross join batch
    on conflict(register_key,source_serial) do update set import_fingerprint = case
      when existing.import_fingerprint=excluded.import_fingerprint and existing.public_name=excluded.public_name
      then existing.import_fingerprint else null end
    returning id
  ) select count(*)::int as matched_rows from imported`;
  if(Number(rows[0]?.matched_rows)!==records.length) throw Error("Import row count mismatch");
  return {matchedRows:records.length,sourceSha256:input.sourceSha256};
}

/** Separate readback: do not certify the write from its RETURNING count alone. */
export async function verifyShareholderRegister(sql, input, registerKey, options = {}) {
  const { openShareholderDetails } = createShareholderCrypto();
  const rows=await sql`select id,source_serial,source_row,name,private_details,public_name from shareholder_register_entries where register_key=${registerKey}`;
  const bySerial=new Map(rows.map(row=>[Number(row.source_serial),row]));
  const sourceSerials=new Set(input.records.map(row=>row.serial));
  if(rows.length!==input.records.length || bySerial.size!==sourceSerials.size || sourceSerials.size!==input.records.length) {
    throw Error('Stored register serial set or row count differs from source');
  }
  let verified=0;
  for(const source of input.records) {
    const row=bySerial.get(source.serial);
    if(!row||row.name!==source.name||Number(row.source_row)!==source.sourceRow) throw Error('Stored register/name differs from source');
    if(typeof options.publishNames==='boolean' && row.public_name!==options.publishNames) throw Error('Stored name publication policy differs from requested import');
    const details=await openShareholderDetails(row.id,row.private_details);
    if(details.shares!==source.shares||details.amount!==source.amount) throw Error('Stored private quantities differ from source');
    verified++;
  }
  return {verifiedRows:verified,totalRegisterRows:rows.length};
}
