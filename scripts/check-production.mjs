import {randomBytes,generateKeyPairSync} from 'node:crypto';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {setTimeout as sleep} from 'node:timers/promises';
const origin='https://web.money-box.workers.dev';
const version=JSON.parse(readFileSync('package.json','utf8')).version;
async function get(path,options={}) {
  const response=await fetch(origin+path,{redirect:'error',signal:AbortSignal.timeout(15000),...options});
  if (!response.ok) throw Error('Unexpected HTTP '+response.status);
  return response;
}
let ready=false;
for(let i=0;i<12;i++){
  try {
    const meta=await (await get('/ui-build.json')).json();
    if(meta.version===version && meta.build.startsWith(process.env.GITHUB_SHA+'-')){ ready=true;break; }
  }catch{}
  await sleep(5000);
}
assert(ready,'New UI is not live on the expected origin');
assert.match(await (await get('/')).text(),/MONEYBOX/);
assert.match(await (await get('/sw.js')).text(),/showNotification/);
const key=await (await get('/api/v1/reminder-push/key')).json();
assert.deepEqual(Object.keys(key),['publicKey']);
assert.match(key.publicKey,/^B[\w-]{86}$/);
console.log('Build, service worker, and public VAPID endpoint verified.');
const challenge=await (await get('/api/v1/registration/check?parent='+encodeURIComponent(origin))).text();
assert(challenge.includes('challenges.cloudflare.com/turnstile/') && challenge.includes('0x4AAAAAAHFI8agBvregNuzf'));
const empty=await fetch(origin+'/api/v1/vault/'+randomBytes(32).toString('hex')+'/credentials',{redirect:'error',signal:AbortSignal.timeout(15000)});
assert(empty.status===404 && (await empty.json()).error==='not found');
// Exercise Siteverify with a deliberately invalid token; the empty payload can never create an account.
const testId=randomBytes(32).toString('hex');
const rejected=await fetch(origin+'/api/v1/vault/'+testId+'/register',{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),headers:{Origin:origin,Authorization:'Bearer '+randomBytes(32).toString('hex'),'Content-Type':'application/json','X-Turnstile-Token':'invalid-production-smoke-test'},body:'{}'});
const failure=await rejected.json();
assert(rejected.status===403&&failure.error==='registration verification','Turnstile Siteverify expected HTTP 403, received '+rejected.status+(failure.reason?' ('+failure.reason+')':''));
const absent=await fetch(origin+'/api/v1/vault/'+testId+'/credentials',{redirect:'error',signal:AbortSignal.timeout(15000)});
assert(absent.status===404,'Invalid registration must not create a ledger');
console.log('Turnstile widget, server-side token rejection and D1 ledger lookup verified.');
// Register a disposable local device with no alarms; never attempt push delivery.
const id=randomBytes(16).toString('hex'),auth=randomBytes(32).toString('hex');
const publicKey=generateKeyPairSync('ec',{namedCurve:'prime256v1'}).publicKey.export({format:'jwk'});
const p256dh=Buffer.concat([Buffer.from([4]),Buffer.from(publicKey.x,'base64url'),Buffer.from(publicKey.y,'base64url')]).toString('base64url');
const subscription={endpoint:'https://web.push.apple.com/smoke-'+id,keys:{p256dh,auth:randomBytes(16).toString('base64url')}};
const update=async body=>(await get('/api/v1/reminder-push/local/'+id,{method:'PUT',headers:{Origin:origin,Authorization:'Bearer '+auth,'Content-Type':'application/json'},body:JSON.stringify(body)})).json();
try {
  const result=await update({enabled:true,subscription,alarms:[]});
  assert(result.enabled===true && result.count===0);
} finally {
  assert((await update({enabled:false})).enabled===false);
}
console.log('Empty test subscription saved and removed. No push sent.');
const downloads=await (await get('/api/v1/downloads')).json();
for(const os of ['android','windows']){
  assert(downloads[os]?.size>0);
  const link=await fetch(origin+'/api/v1/download/'+os,{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(15000)});
  assert(link.status===302 && link.headers.get('location').startsWith('https://github.com/rahavard01/speedbox-accounting/releases/download/'));
  console.log('Live installer route:',os,downloads[os].version);
}
