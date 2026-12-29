import {test} from 'node:test';import assert from 'node:assert/strict';import {verifyRegistration,registrationPage} from '../worker/registration.mjs';
const env={TURNSTILE_SITE_KEY:'test-site-key',TURNSTILE_SECRET_KEY:'private-secret',REGISTRATION_LIMIT:{limit:async()=>({success:true})}};
const req=(token='good')=>new Request('https://cloud.example/api/v1/vault/a',{method:'POST',headers:{'X-Turnstile-Token':token}});
const response=(v)=>async()=>new Response(JSON.stringify(v));
test('registration requires configured keys, rate limit and verified action and host',async()=>{assert.equal(await verifyRegistration(req(),{}),503);assert.equal(await verifyRegistration(req(''),env),403);assert.equal(await verifyRegistration(req(),{...env,REGISTRATION_LIMIT:{limit:async()=>({success:false})}}),429);assert.equal(await verifyRegistration(req(),env,response({success:false})),403);assert.equal(await verifyRegistration(req(),env,response({success:true,hostname:'wrong.example',action:'register'})),403);assert.equal(await verifyRegistration(req(),env,response({success:true,hostname:'cloud.example',action:'other'})),403);assert.equal(await verifyRegistration(req(),env,response({success:true,hostname:'cloud.example',action:'register'})),200)});
test('hosted check restricts parents and never returns secret',async()=>{assert.equal(registrationPage(new Request('https://cloud.example/api/v1/registration/check?parent=https://evil.example'),env).status,403);const r=registrationPage(new Request('https://cloud.example/api/v1/registration/check?parent=https://localhost'),env);assert.equal(r.status,200);const h=await r.text();assert.match(h,/test-site-key/);assert.doesNotMatch(h,/private-secret/);assert.match(r.headers.get('Content-Security-Policy'),/frame-ancestors https:\/\/localhost/)});

test('challenge uses requested theme and safe background',async()=>{const r=registrationPage(new Request('https://cloud.example/api/v1/registration/check?parent=https://localhost&theme=dark&bg=%23111318'),env);const h=await r.text();assert.match(h,/background:#111318;color-scheme:dark/);assert.match(h,/theme:"dark"/);const s=await registrationPage(new Request('https://cloud.example/api/v1/registration/check?parent=https://localhost&theme=light&bg=%3Cscript%3E&size=compact'),env).text();assert.match(s,/background:#f6f6f5;color-scheme:light/);assert.match(s,/size:"compact"/);assert.doesNotMatch(s,/<script><script>/);});

test('Siteverify uses explicit JSON, retries transient failures with the same idempotency key',async()=>{
 const calls=[];
 const status=await verifyRegistration(req(),env,async(url,init)=>{
  assert.equal(url,'https://challenges.cloudflare.com/turnstile/v0/siteverify');
  assert.equal(init.headers['Content-Type'],'application/json');
  assert.equal(init.redirect,'manual');
  const body=JSON.parse(init.body);assert.equal(body.response,'good');assert.equal(body.secret,env.TURNSTILE_SECRET_KEY);assert.match(body.idempotency_key,/^[a-f0-9-]{36}$/);
  calls.push(body);if(calls.length===1)throw new TypeError('network');return Response.json({success:true,hostname:'cloud.example',action:'register'});
 });
 assert.equal(status,200);assert.deepEqual(calls[0],calls[1]);
});
test('Siteverify distinguishes invalid token from invalid configuration and stays fail closed',async()=>{
 let reason;
 const check=(body,status)=>verifyRegistration(req(),env,async()=>Response.json(body,{status}),r=>reason=r);
 assert.equal(await check({success:false,'error-codes':['invalid-input-response']},400),403);
 assert.equal(await check({success:false,'error-codes':['invalid-input-secret']},400),503);
 assert.equal(reason,'configuration');
 assert.equal(await check({success:false,'error-codes':['internal-error']},200),503);
 assert.equal(reason,'upstream-unavailable');
 assert.equal(await check({success:true,hostname:'cloud.example',action:'register'},500),503);
 assert.equal(await check({success:true,hostname:'cloud.example',action:'register'},302),503);
 assert.equal(await check({success:false,'error-codes':['bad-request']},400),503);
 assert.equal(reason,'upstream-response');
});
