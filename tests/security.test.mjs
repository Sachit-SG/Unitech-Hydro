import test from 'node:test';
import assert from 'node:assert/strict';
import { sourceLoader } from './helpers/source-loader.mjs';

function services(extra = {}) {
  let calls = 0;
  const repos = new Proxy({}, { get: () => async () => { calls++; return []; } });
  return { load: sourceLoader({
    'next/headers': { cookies: async () => ({ get: () => undefined }) },
    '@/lib/repos': repos,
    '@/lib/rate-limit': { enforceRateLimit: async () => ({ allowed: true }), rejectIfAdminWriteRateLimited: async () => null },
    '@/lib/contact-email': { sendContactEmail: async () => { calls++; return { ok: true }; }, sendSubscribeNotification: async () => { calls++; return { ok: true }; } },
    ...extra,
  }), calls: () => calls };
}
const req = (url, method = 'GET', data) => new Request(`https://example.test${url}`, { method, ...(data === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) }) });

test('direct handler rejects anonymous admin reads before repository access', async () => {
  const svc = services();
  for (const path of ['posts', 'gallery', 'popup', 'shareholders']) {
    const res = await svc.load(`@/app/api/admin/${path}/route`).GET(req(`/api/admin/${path}`));
    assert.equal(res.status, 401, path);
  }
  assert.equal(svc.calls(), 0);
});

test('all protected mutation handlers reject anonymous callers without middleware', async () => {
  const svc = services();
  const cases = [['posts','POST'],['posts/[id]','PATCH'],['posts/[id]','DELETE'],['gallery','POST'],['gallery/[id]','PATCH'],['gallery/[id]','DELETE'],['popup','POST'],['popup/[id]','DELETE'],['seed','POST'],['shareholders/[id]','PATCH']];
  for (const [path, method] of cases) {
    const res = await svc.load(`@/app/api/admin/${path}/route`)[method](req(`/api/admin/${path}`,method,{}), { params: Promise.resolve({ id: '00000000-0000-4000-8000-000000000001' }) });
    assert.equal(res.status, 401, `${method} ${path}`);
  }
  assert.equal(svc.calls(),0);
});

test('malformed contact and subscription values return client errors without sending email', async () => {
  const svc = services();
  for (const [path, body] of [['contact',{name:42}],['subscribe',{email:42}],['contact',null],['subscribe',[]]]) {
    const res = await svc.load(`@/app/api/${path}/route`).POST(req(`/api/${path}`,'POST',body));
    assert.equal(res.status,400,`${path} ${JSON.stringify(body)}`);
  }
  assert.equal(svc.calls(),0);
});

test('JSON reader enforces shape, type and actual streamed size', async () => {
  const { readJsonObject } = sourceLoader()('@/lib/request-validation');
  await assert.rejects(readJsonObject(req('/','POST',{}),1), e=>e.status===413);
  await assert.rejects(readJsonObject(new Request('https://example.test',{method:'POST',body:'{}'})), e=>e.status===415);
  await assert.rejects(readJsonObject(req('/','POST',null)), e=>e.status===400);
  const response = await readJsonObject(req('/','POST',{name:'Test'}));
  assert.equal(response.name,'Test');
});

test('valid sessions are accepted; expired, tampered and non-expiring tokens are rejected', async () => {
  const { SignJWT } = await import('jose');
  process.env.SESSION_SIGNING_SECRET='synthetic-test-signing-key-that-is-long-enough';
  const session = sourceLoader()('@/lib/admin-session');
  const token = await session.createAdminSessionToken();
  assert.equal(await session.verifyAdminSessionToken(token),true);
  assert.equal(await session.verifyAdminSessionToken(token+'tampered'),false);
  const key = new TextEncoder().encode(process.env.SESSION_SIGNING_SECRET);
  for (const expiry of [undefined,'-1h']) {
    let jwt = new SignJWT({role:'admin'}).setProtectedHeader({alg:'HS256'});
    if (expiry) jwt=jwt.setExpirationTime(expiry);
    assert.equal(await session.verifyAdminSessionToken(await jwt.sign(key)),false);
  }
  delete process.env.SESSION_SIGNING_SECRET;
  assert.equal(await session.verifyAdminSessionToken(token),false);
});

test('authorization permits valid sessions and rejects cross-origin mutations', async () => {
  const svc = services({ '@/lib/admin-session': { ADMIN_SESSION_COOKIE:'test',verifyAdminSessionToken:async(token)=>token==='valid' }, 'next/headers':{cookies:async()=>({get:()=>({value:'valid'})})} });
  const guard=svc.load('@/lib/admin-auth');
  assert.equal(await guard.rejectIfNotAdmin(req('/api/admin/posts')),null);
  const request=new Request('https://example.test/api/admin/posts',{method:'POST',headers:{origin:'https://attacker.invalid'}});
  assert.equal((await guard.rejectIfNotAdmin(request)).status,403);
  const proxied = new Request('http://localhost:3127/api/admin/posts',{method:'POST',headers:{host:'127.0.0.1:3127',origin:'http://127.0.0.1:3127'}});
  assert.equal(guard.rejectCrossOriginWrite(proxied),null);
  const crossSite = new Request('http://localhost:3127/api/admin/posts',{method:'POST',headers:{host:'127.0.0.1:3127',origin:'http://attacker.invalid'}});
  assert.equal(guard.rejectCrossOriginWrite(crossSite).status,403);
  for (const host of ['unitechhydropower.sachitghimire2.workers.dev','a25b5776-unitechhydropower.sachitghimire2.workers.dev']) {
    const viaWorkersDev = new Request(`https://${host}/api/admin/posts`,{headers:{host}});
    assert.equal((await guard.rejectIfNotAdmin(viaWorkersDev)).status,404,`admin must be unreachable on ${host} even with a valid session`);
    assert.equal(guard.rejectAdminOnWorkersDev(new Request(`https://${host}/api/admin/login`,{method:'POST',headers:{host}})).status,404);
  }
  assert.equal(await guard.rejectIfNotAdmin(new Request('https://unitechhydropower.com.np/api/admin/posts',{headers:{host:'unitechhydropower.com.np'}})),null);
});

test('production rate limiter fails closed when shared storage is missing or fails', async () => {
  const old=process.env.NODE_ENV;process.env.NODE_ENV='production';
  try {
    for (const configured of [false,true]) {
      const load=sourceLoader({'@/lib/db':{isDbConfigured:()=>configured,getSql:()=>async()=>{throw Error('synthetic outage');}}});
      await assert.rejects(load('@/lib/rate-limit').checkRateLimit('test',5,60),e=>e.status===503);
    }
  } finally { process.env.NODE_ENV=old; }
});

test('post validation rejects unsupported status and invalid dates', () => {
  const {sanitizePostInput}=sourceLoader()('@/lib/validate-post-input');
  for(const body of [null,{title:42},{title:'Test',status:'hidden'},{title:'Test',published_at:'garbage'}]) assert.throws(()=>sanitizePostInput(body));
  assert.equal(sanitizePostInput({title:' Test ',status:'draft'}).title,'Test');
});

test('image source rejects protocol-relative paths',()=>{
  const {assertSafeImageSrc}=sourceLoader()('@/lib/safe-image-src');
  assert.throws(()=>assertSafeImageSrc('//attacker.invalid/photo.jpg'));
  assert.equal(assertSafeImageSrc('/gallery/example.jpg'),'/gallery/example.jpg');
});


test('inherited object properties are not gallery albums',()=>{
 const {getGalleryAlbumIds}=sourceLoader()('@/lib/gallery-data');
 for(const key of ['constructor','__proto__','toString'])assert.equal(getGalleryAlbumIds(key),undefined);
});

test('text validation rejects embedded null bytes before database access',()=>{
 const {textInput}=sourceLoader()('@/lib/request-validation');
 assert.throws(()=>textInput('bad'+String.fromCharCode(0)+'name','Name',120));
});


test('reduced-motion count renders the final value even before entering the viewport', async()=>{
 const React=await import('react');
 const {renderToStaticMarkup}=await import('react-dom/server');
 const load=sourceLoader({'framer-motion':{useInView:()=>false,useReducedMotion:()=>true,animate:()=>{throw Error('Animation must not start');}}});
 const {CountUp}=load('src/components/ui/count-up.tsx');
 const html=renderToStaticMarkup(React.createElement(CountUp,{value:123.45,decimals:2}));
 assert(html.includes('123.45'));assert(!html.includes('>0.00<'));
});
