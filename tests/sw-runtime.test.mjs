import test from 'node:test';import assert from 'node:assert/strict';import {runInNewContext} from 'node:vm';
import {renderServiceWorker} from '../scripts/sw-runtime.mjs';
const origin='https://example.test',name='sba-shell-v2-new';
function harness({legacy=false,fail=false,redirected=false}={}){
 const maps=new Map(),handlers={},requests=[],added=[],flags={skip:false,claim:false};
 if(legacy)maps.set('sba-old',new Map([['/assets/old.js',new Response('old')]]));
 const caches={keys:async()=>[...maps.keys()],delete:async k=>maps.delete(k),open:async k=>{
  if(!maps.has(k))maps.set(k,new Map());const m=maps.get(k);
  return {match:async p=>m.get(typeof p==='string'?p:p.url)?.clone(),put:async(p,r)=>{m.set(p,r.clone())},addAll:async paths=>{added.push(...paths);if(fail)throw Error('asset failed');for(const p of paths)m.set(p,new Response('asset'))}};
 }};
 const self={location:{origin},addEventListener:(n,fn)=>handlers[n]=fn,skipWaiting:async()=>{flags.skip=true},clients:{claim:async()=>{flags.claim=true}}};
 const fetch=async(req,opts)=>{requests.push([String(req.url||req),opts]);const r=new Response('<html>root</html>',{headers:{'content-type':'text/html'}});if(redirected)Object.defineProperty(r,'redirected',{value:true});return r};
 runInNewContext(renderServiceWorker(name,['/assets/new.js']),{self,caches,fetch,URL,Response,Headers});
 const life=async n=>{let work;handlers[n]({waitUntil:p=>{work=p}});await work};
 const request=(p,mode='navigate')=>{let result;handlers.fetch({request:{url:origin+p,method:'GET',mode},respondWith:p=>{result=p}});return result};
 return {maps,requests,added,flags,life,request};
}
test('legacy migration caches root only and removes navigation redirect history',async()=>{
 const h=harness({legacy:true});await h.life('install');assert.equal(h.requests[0][0],origin+'/');assert.equal(h.requests[0][1].redirect,'error');assert.deepEqual(h.added,['/assets/new.js']);assert.equal(h.flags.skip,true);
 await h.life('activate');assert.equal(h.flags.claim,true);
 const shell=new Response('<html>cached redirected response</html>',{headers:{'content-type':'text/html','content-encoding':'gzip','content-length':'12'}});Object.defineProperty(shell,'redirected',{value:true});Object.defineProperty(shell,'clone',{value:()=>shell});h.maps.get(name).set('/',shell);
 const r=await h.request('/index.html');assert.equal(r.redirected,false);assert.equal(r.url,'');assert.equal(r.headers.has('content-encoding'),false);assert.equal(r.headers.has('content-length'),false);assert.equal(await r.text(),'<html>cached redirected response</html>');
 assert.equal(h.request('/api/v1/registration/check'),undefined);assert.equal(h.request('/other.html'),undefined);
 assert.equal(await (await h.request('/assets/old.js','cors')).text(),'old');
});
test('failed install preserves old cache; subsequent healthy releases do not force activation',async()=>{
 const failed=harness({legacy:true,fail:true});await assert.rejects(failed.life('install'));assert.equal(failed.maps.has(name),false);assert.equal(failed.maps.has('sba-old'),true);assert.equal(failed.flags.skip,false);
 const redirect=harness({legacy:true,redirected:true});await assert.rejects(redirect.life('install'));assert.equal(redirect.maps.has('sba-old'),true);
 const normal=harness();normal.maps.set('sba-shell-v2-previous',new Map());await normal.life('install');assert.equal(normal.flags.skip,false);
});
