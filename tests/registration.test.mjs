import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/index.mjs';
import {readFileSync} from 'node:fs';

const base='https://vault.test/api/v1/vault/'+'a'.repeat(64);
const auth='Bearer '+'b'.repeat(64);
function fixture(limit){
  let writes=0;
  const env={
    REGISTRATION_LIMIT:limit&&{limit},
    DB:{prepare:()=>({bind:()=>({first:async()=>null,run:async()=>{writes++;return {meta:{changes:1}}}})})}
  };
  const send=(path='/register',ip='192.0.2.1',headers={},method='POST')=>worker.fetch(new Request(base+path,{
    method,headers:{Authorization:auth,Origin:'https://vault.test','CF-Connecting-IP':ip,...headers},
    body:method==='POST'?'{}':undefined
  }),env);
  return {send,writes:()=>writes};
}
test('both creation routes share the IP budget, while reading an account does not consume it',async()=>{
  const counts=new Map();
  const {send,writes}=fixture(async({key})=>{
    counts.set(key,(counts.get(key)||0)+1);
    return {success:counts.get(key)<=5};
  });
  for(let i=0;i<5;i++){
    const result=await send(i%2?'':'/register');
    assert.equal(result.status,400);
    assert.equal((await result.json()).error,'payload');
  }
  assert.equal((await send('')).status,429);
  assert.equal((await send('/register')).status,429);
  assert.equal((await send('/register','192.0.2.2')).status,400);
  assert.equal((await send('',undefined,{},'GET')).status,404);
  assert.equal(counts.get('192.0.2.1'),7);
  assert.equal(counts.get('192.0.2.2'),1);
  assert.equal(writes(),0);
});
test('unavailable, invalid and failed rate limiting fail closed',async()=>{
  for(const limit of [undefined,async()=>({}),async()=>{throw Error('unavailable')}]){
    const {send,writes}=fixture(limit);
    for(const path of ['', '/register'])assert.equal((await send(path)).status,503);
    assert.equal(writes(),0);
  }
});
test('registration checks origin and authorization before handling data',async()=>{
  const {send}=fixture();
  assert.equal((await send('/register',undefined,{Origin:'https://other.test'})).status,403);
  assert.equal((await send('/register',undefined,{Authorization:''})).status,401);
  assert.equal((await worker.fetch(new Request('https://vault.test/api/v1/registration/check'),{})).status,404);
});
test('production and example configurations both limit registrations',()=>{
  for(const file of ['wrangler.jsonc','wrangler.example.jsonc']){
    const config=JSON.parse(readFileSync(new URL('../'+file,import.meta.url),'utf8'));
    assert.deepEqual(config.ratelimits.find(b=>b.name==='REGISTRATION_LIMIT').simple,{limit:5,period:60});
  }
});
