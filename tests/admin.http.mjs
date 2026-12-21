/** Run against tests/helpers/preview-server.mjs only; synthetic records, loopback only. */
import assert from 'node:assert/strict';
const base=process.env.HYDRO_HTTP_QA_BASE??'http://127.0.0.1:3127';
if(!['127.0.0.1','localhost'].includes(new URL(base).hostname))throw Error('HTTP QA is restricted to a local synthetic preview');
let cookie='';let checks=0;
async function call(path,method='GET',data,auth=true){
 const headers={origin:base,...(auth&&cookie?{cookie}:{}),...(data!==undefined?{'content-type':'application/json'}:{})};
 const response=await fetch(base+path,{method,headers,body:data===undefined?undefined:JSON.stringify(data),redirect:'manual'});
 const text=await response.text();let body;try{body=JSON.parse(text);}catch{body=text;}
 return{response,body};
}
function status(result,expected,label){assert.equal(result.response.status,expected,label);checks++;}
for(const path of ['/api/admin/posts','/api/admin/gallery','/api/admin/popup','/api/admin/shareholders','/api/admin/shareholders/export'])status(await call(path,'GET',undefined,false),401,'anonymous '+path);
status(await call('/api/admin/login','POST',{password:'incorrect-synthetic-password'},false),401,'incorrect password');
const login=await call('/api/admin/login','POST',{password:'local-synthetic-admin'},false);status(login,200,'synthetic staff login');
const setCookie=login.response.headers.get('set-cookie');assert(setCookie.includes('HttpOnly')&&setCookie.includes('Secure')&&setCookie.includes('SameSite=strict'));cookie=setCookie.split(';')[0];
status(await call('/api/contact','POST',{name:42}),400,'malformed contact');
status(await call('/api/subscribe','POST',{email:42}),400,'malformed subscription');
let result=await call('/api/admin/posts','POST',{title:'Synthetic QA Draft',body:'Synthetic QA content with more than ten characters.',category:'Blog',status:'draft',cover_url:'/gallery/iwa-1.jpeg'});status(result,201,'create draft');const post=result.body.post;
assert(!(await call('/api/news')).body.posts.some(p=>p.id===post.id));checks++;
result=await call('/api/admin/posts/'+post.id,'PATCH',{...post,title:'Synthetic QA Published Article',status:'published'});status(result,200,'publish article');
assert((await call('/api/news')).body.posts.some(p=>p.id===post.id));checks++;
status(await call('/blog/'+post.slug),200,'published article page');
status(await call('/api/admin/posts','POST',{title:'Bad news URL',category:'News',status:'published',external_url:'javascript:alert(1)'}),400,'reject unsafe news URL');
result=await call('/api/admin/posts','POST',{title:'Synthetic QA News Link',category:'News',status:'published',external_url:'https://example.invalid/notice',cover_url:'/gallery/iwa-1.jpeg'});status(result,201,'create news link');
const news=result.body.post;assert((await call('/api/news')).body.posts.some(p=>p.id===news.id&&p.href==='https://example.invalid/notice'));checks++;
result=await call('/api/admin/gallery','POST',{project_id:'middle-iwa-khola',src:'/gallery/iwa-1.jpeg',alt:'Synthetic QA photo',category:'Other'});status(result,201,'create gallery image');const image=result.body.image;
status(await call('/api/admin/gallery/'+image.id,'PATCH',{alt:'Synthetic QA edited alt',category:'Landscape'}),200,'edit gallery metadata');
assert((await call('/api/gallery/middle-iwa-khola')).body.images.some(i=>i.src===image.src&&i.alt==='Synthetic QA edited alt'));checks++;
status(await call('/api/admin/gallery/'+image.id,'DELETE'),200,'remove built-in gallery photo');
assert(!(await call('/api/gallery/middle-iwa-khola')).body.images.some(i=>i.src===image.src));checks++;
const imageData='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jJXkAAAAASUVORK5CYII=';
result=await call('/api/admin/popup','POST',{src:imageData});status(result,201,'upload popup');const popup=result.body.image;
assert((await call('/api/popup')).body.images.includes(imageData));checks++;
status(await call('/api/admin/popup/'+popup.id,'DELETE'),200,'remove popup');
assert(!(await call('/api/popup')).body.images.includes(imageData));checks++;
const searchKey='Synthetic Search QA '+crypto.randomUUID().slice(0,8);
const submission={requestId:crypto.randomUUID(),name:searchKey+' Shareholder',address:'Synthetic QA Address',contact:'9800000000',citizenshipNumber:'SYNTHETIC-CITIZEN',nidNumber:'SYNTHETIC-NID',dmatNumber:'0000000000000456',dob:'1990-01-01',processingConsent:true,publicConsent:true};
result=await call('/api/shareholders','POST',submission,false);status(result,202,'submit without share count');const id=result.body.reference;
status(await call('/api/shareholders','POST',{...submission,requestId:crypto.randomUUID()},false),409,'second live submission for the same DMAT');
assert.equal((await call('/api/shareholders?q='+encodeURIComponent(searchKey))).body.results.length,0);checks++;
result=await call('/api/admin/shareholders/'+id);status(result,200,'private review details');assert.equal(result.body.submission.details.shares,null);checks++;
status(await call('/api/admin/shareholders/'+id,'PATCH',{from:'pending',status:'approved'}),200,'approve shareholder');
result=await call('/api/shareholders?q='+encodeURIComponent(searchKey));status(result,200,'public search');assert.deepEqual(Object.keys(result.body.results[0]).sort(),['address','contact','name']);assert(!JSON.stringify(result.body).includes('SYNTHETIC-CITIZEN'));checks++;
status(await call('/api/admin/shareholders/'+id,'PATCH',{from:'approved',status:'rejected'}),200,'unpublish shareholder');
assert.equal((await call('/api/shareholders?q='+encodeURIComponent(searchKey))).body.results.length,0);checks++;
// Imported names remain searchable before a verified completion and after its rejection.
result=await call('/api/shareholders?q=Synthetic%20Register');status(result,200,'name-only register search');
assert.deepEqual(result.body.results,[{name:'Synthetic Register Shareholder',address:null,contact:null}]);checks++;
result=await call('/api/shareholders?q=Synthetic%20Duplicate');status(result,200,'duplicate-name register search');
assert.equal(result.body.results.length,2);checks++;
for(const row of result.body.results){assert.deepEqual(Object.keys(row).sort(),['address','contact','name']);assert.equal(row.address,null);assert.equal(row.contact,null);}checks++;
const completion={...submission,requestId:crypto.randomUUID(),name:'Synthetic Register Shareholder',dmatNumber:'0000000000000499'};
result=await call('/api/shareholders','POST',completion,false);status(result,202,'submit imported-name completion');const completionId=result.body.reference;
result=await call('/api/admin/shareholders/'+completionId);status(result,200,'staff receives register matching candidates');
assert.equal(result.body.submission.registerCandidates.length,1);checks++;
const registerId=result.body.submission.registerCandidates[0].id;
status(await call('/api/admin/shareholders/'+completionId,'PATCH',{from:'pending',status:'approved'}),409,'name alone cannot link a completion');
status(await call('/api/admin/shareholders/'+completionId,'PATCH',{from:'pending',status:'approved',registerId}),200,'staff explicitly links verified completion');
result=await call('/api/shareholders?q=Synthetic%20Register');status(result,200,'linked register search');
assert.deepEqual(result.body.results,[{name:completion.name,address:completion.address,contact:completion.contact}]);checks++;
result=await call('/api/admin/shareholders?status=approved');status(result,200,'approved sheet with counts');
assert(result.body.counts.approved>=1&&result.body.submissions.some(r=>r.id===completionId&&Number(r.register_serial)===1));checks++;
result=await call('/api/admin/shareholders/export');status(result,200,'admin CSV export');
assert.match(result.response.headers.get('content-type'),/^text\/csv/);assert.equal(result.response.headers.get('cache-control'),'private, no-store');
assert.match(result.response.headers.get('content-disposition'),/^attachment; filename="approved-shareholders-/);
assert(result.body.includes('"Synthetic Register Shareholder"')&&!/SYNTHETIC-CITIZEN|SYNTHETIC-NID|0000000000000499|1990-01-01/.test(result.body));checks++;
assert.equal(result.body.split('\r\n')[0],'"Name","Address","Phone","Register serial","Show in public search","Approved on"');checks++;
assert.deepEqual([...new Uint8Array(await (await fetch(base+'/api/admin/shareholders/export',{headers:{cookie,origin:base}})).arrayBuffer()).slice(0,3)],[0xEF,0xBB,0xBF],'UTF-8 BOM for Excel');checks++;
status(await call('/api/admin/shareholders/'+completionId,'PATCH',{from:'approved',status:'rejected'}),200,'reject imported-name completion');
result=await call('/api/shareholders?q=Synthetic%20Register');status(result,200,'source name remains after completion rejection');
assert.deepEqual(result.body.results,[{name:completion.name,address:null,contact:null}]);checks++;
// Rejected records can be removed in one step; pending ones cannot.
const pendingOne=(await call('/api/shareholders','POST',{...submission,requestId:crypto.randomUUID(),name:'Synthetic Pending Keep',dmatNumber:'0000000000000321'},false)).body.reference;
status(await call('/api/admin/shareholders/'+pendingOne,'DELETE'),409,'pending record cannot be deleted');
status(await call('/api/admin/shareholders/'+completionId,'DELETE'),200,'remove rejected record');
status(await call('/api/admin/shareholders/'+completionId),404,'removed record is gone');
// Leave one pending record for browser review acceptance, and useful CMS content.
await call('/api/shareholders','POST',{...submission,requestId:crypto.randomUUID(),name:'Synthetic Browser Shareholder',dmatNumber:'0000000000000789'},false);
status(await call('/api/admin/logout','POST',{}),200,'logout clears cookie');
assert((await call('/api/admin/logout','POST',{})).response.headers.get('set-cookie').includes('Max-Age=0'));checks++;
cookie='';status(await call('/api/admin/posts'),401,'after logout browser has no cookie');
console.log(JSON.stringify({checks,failures:0,boundary:'local Next production server, actual handlers, Neon HTTP transport redirected to isolated PostgreSQL',coverage:['login/logout','anonymous denial','cookie flags','malformed public inputs','Blog draft/publish/public read','News URL validation/public read','Gallery metadata/delete/public read','Popup upload/delete/public read','Shareholder optional shares/private review/approve/public projection/unpublish']}));
