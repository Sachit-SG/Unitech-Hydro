import { execFileSync } from "node:child_process";
import { neon } from "@neondatabase/serverless";
import { importShareholderRegister, verifyShareholderRegister } from "./lib/import-shareholder-register.mjs";
const args=process.argv.slice(2);
function option(key) { const index=args.indexOf(key);return index<0?undefined:args[index+1]; }
try {
  const source=option('--file');if(!source)throw Error("Use --file /absolute/path/to/workbook.xlsx; default is read-only inspection");
  const manifest=JSON.parse(execFileSync(process.env.PYTHON??'python3',[new URL('./extract-shareholder-register.py',import.meta.url).pathname,source],{encoding:'utf8',maxBuffer:10_000_000}));
  const summary={...manifest};delete summary.records;
  console.log(JSON.stringify({mode:args.includes('--apply')?'apply':'dry-run',...summary}));
  if(args.includes('--apply')) {
    const url=process.env.DATABASE_URL;if(!url)throw Error("DATABASE_URL is required for apply");
    const expected=option('--database-host');if(!expected||new URL(url).hostname!==expected)throw Error("Confirm the exact target with --database-host");
    // Known exposed credentials are a concrete blocker, independent of a confirmation flag.
    const old=execFileSync('git',['show','origin/main:.open-next/cloudflare/next-env.mjs'],{encoding:'utf8'});
    const oldUrls=[...old.matchAll(/postgres(?:ql)?:\/\/[^\s"'`]+/g)].map(m=>{try{return new URL(m[0]);}catch{return null;}}).filter(Boolean);
    if(old.includes(url)||oldUrls.some(u=>u.hostname===new URL(url).hostname&&u.password===new URL(url).password))throw Error("Target database credential matches the exposed Git artifact. Rotate it first.");
    const result=await importShareholderRegister(neon(url),manifest,{registerKey:option('--register-key')??'unitech-shareholders',authorization:option('--authorized-by'),publishNames:args.includes('--publish-names')});
    const verification=await verifyShareholderRegister(neon(url),manifest,option('--register-key')??'unitech-shareholders',{publishNames:args.includes('--publish-names')});
    console.log(JSON.stringify({completed:true,...result,...verification}));
  }
} catch(error) {console.error('Shareholder import stopped:',error instanceof Error?error.message:'Unknown error');process.exitCode=1;}
