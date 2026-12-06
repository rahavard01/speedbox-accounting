import test from 'node:test';
import assert from 'node:assert/strict';
import {windowsUpdate} from '../worker/windows-update.mjs';
const base='https://speedbox-accounting.fc25.workers.dev/api/v1/windows-update/';
const env={MONEYBOX_RELEASE_READ_TOKEN:'test-secret'};
const tag='v0.4.5-build.86.1';
const release={tag_name:tag,draft:false,prerelease:false,assets:[{name:'MONEYBOX-Windows-0.4.5.exe',id:10,state:'uploaded',size:3},{name:'MONEYBOX-Windows-0.4.5.exe.sig',id:11,state:'uploaded',size:4},{name:'MONEYBOX-Android-0.4.5.apk',id:12,state:'uploaded',size:5}]};
function stub(rel=release){return async(url,options)=>{
 if(url.includes('/releases/latest')||url.includes('/releases/tags/'))return Response.json(rel);
 if(url.endsWith('/assets/11'))return new Response('YWJj');
 if(url.endsWith('/assets/10'))return new Response(null,{status:302,headers:{Location:'https://release-assets.githubusercontent.com/test'}});
 if(url==='https://release-assets.githubusercontent.com/test'){assert.equal(options.headers,undefined);return new Response(new Uint8Array([1,2,3]),{headers:{'Content-Length':'3'}});}
 throw Error('unexpected URL: '+url);
};}
test('native manifest includes signed build identity and only designated installer',async()=>{
 const r=await windowsUpdate(new Request(base+'latest.json'),env,stub());assert.equal(r.status,200);
 const m=await r.json();assert.equal(m.version,'0.4.5+build.86.1');assert.equal(m.platforms['windows-x86_64'].signature,'YWJj');
 assert.equal(m.platforms['windows-x86_64'].url,base+'download/'+tag+'/10');
});
test('native installer redirect never receives repository credential',async()=>{
 const r=await windowsUpdate(new Request(base+'download/'+tag+'/10'),env,stub());assert.equal(r.status,200);assert.deepEqual([...new Uint8Array(await r.arrayBuffer())],[1,2,3]);
});
test('private repository routes fail closed',async()=>{
 assert.equal((await windowsUpdate(new Request(base+'latest.json'),{},async(url,options)=>{assert.equal(options.headers.Authorization,undefined);return new Response(null,{status:404})})).status,503);
 assert.equal((await windowsUpdate(new Request(base+'download/'+tag+'/12'),env,stub())).status,404);
 assert.equal((await windowsUpdate(new Request(base+'latest.json'),env,stub({...release,draft:true}))).status,204);
 assert.equal((await windowsUpdate(new Request(base+'latest.json'),env,stub({...release,assets:release.assets.filter(x=>x.id!==11)}))).status,204);
});
test('unexpected asset redirect is rejected',async()=>{
 const r=await windowsUpdate(new Request(base+'download/'+tag+'/10'),env,async(url,o)=>url.includes('/tags/')?Response.json(release):new Response(null,{status:302,headers:{Location:'https://example.org/file'}}));assert.equal(r.status,503);
});

test('public distribution works without a repository credential',async()=>{
 const r=await windowsUpdate(new Request(base+'latest.json'),{},async(url,options)=>{
  assert.equal(options.headers?.Authorization,undefined);
  return stub()(url,options);
 });
 assert.equal(r.status,200);
});
