import {encryptPush} from '../src/web-push-crypto.mjs';
export {encryptPush};
// RFC 8291 AES-128-GCM Web Push + RFC 8292 VAPID. Only generic notification
// text and opaque alarm times are processed; ledger ciphertext is untouched.
const te=new TextEncoder(),bytes=s=>te.encode(s);
const b64=x=>btoa(String.fromCharCode(...new Uint8Array(x))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const un64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
const join=(...xs)=>{const out=new Uint8Array(xs.reduce((n,x)=>n+x.length,0));let i=0;for(const x of xs){out.set(x,i);i+=x.length}return out};
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes(s))),x=>x.toString(16).padStart(2,'0')).join('');
const eq=(a,b)=>{if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0};
const validKey=(s,n)=>{try{return typeof s==='string'&&s.length<=100&&/^[A-Za-z0-9_-]+$/.test(s)&&un64(s).length===n}catch{return false}};
function vapidConfig(env){try{const jwk=JSON.parse(env.MONEYBOX_PUSH_PRIVATE_JWK||'null');if(jwk?.kty!=='EC'||jwk.crv!=='P-256'||!validKey(jwk.x,32)||!validKey(jwk.y,32)||!validKey(jwk.d,32))return null;return {jwk:{...jwk,key_ops:['sign'],ext:true},publicKey:b64(join(new Uint8Array([4]),un64(jwk.x),un64(jwk.y))),subject:env.MONEYBOX_PUSH_SUBJECT||'https://speedbox-accounting.fc25.workers.dev'}}catch{return null}}
export function pushKeyRoute(env,json){const v=vapidConfig(env);return v?json({publicKey:v.publicKey}):json({error:'push not configured'},503)}
export function validPushEndpoint(s){try{if(typeof s!=='string'||s.length>2048)return false;const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.hash&&u.hostname.endsWith('.push.apple.com')&&u.pathname.length>1}catch{return false}}
const alarmAt=a=>typeof a==='number'?a:a.at;
function validAlarm(a,now){const t=alarmAt(a??{});if(!Number.isSafeInteger(t)||t<0||t>now+316224000000)return false;if(typeof a==='number')return true;return typeof a.id==='string'&&/^mbr-[a-f0-9]{12}$/.test(a.id)&&typeof a.packet==='string'&&a.packet.length>=138&&a.packet.length<=1800&&/^[A-Za-z0-9_-]+$/.test(a.packet);}
async function limitedJson(req){if(Number(req.headers.get('Content-Length')||0)>524288)throw Error('body');const reader=req.body?.getReader();if(!reader)throw Error('body');const chunks=[];let size=0;for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>524288){await reader.cancel();throw Error('body')}chunks.push(value)}return JSON.parse(new TextDecoder().decode(join(...chunks)))}
export async function pushDeviceRoute(req,env,vault,device,json){
 if(req.method!=='PUT')return json({error:'method'},405);
 const a=req.headers.get('Authorization')||'';if(!/^Bearer [a-f0-9]{64}$/.test(a))return json({error:'auth'},401);
 const token=await hash(a.slice(7)),local=vault===null;
 if(local)vault='local-push:'+await hash('reminders:'+token+device);
 const row=local?null:await env.DB.prepare('SELECT token_hash FROM vaults WHERE id=?').bind(vault).first();
 if(!local&&(!row||!eq(row.token_hash,token)))return json({error:'auth'},401);
 let body;try{body=await limitedJson(req)}catch{return json({error:'body'},400)}
 if(body?.enabled===false){await env.DB.prepare('DELETE FROM reminder_push_devices WHERE vault_id=? AND device=?').bind(vault,device).run();return json({enabled:false})}
 if(!vapidConfig(env))return json({error:'push not configured'},503);
 const sub=body?.subscription,now=Date.now();
 if(body?.enabled!==true||!sub||!validPushEndpoint(sub.endpoint)||!validKey(sub.keys?.p256dh,65)||un64(sub.keys.p256dh)[0]!==4||!validKey(sub.keys?.auth,16)||!Array.isArray(body.alarms)||body.alarms.length>256||body.alarms.some(x=>!validAlarm(x,now)))return json({error:'schedule'},400);
 const alarms=[...new Map(body.alarms.filter(t=>alarmAt(t)>now).map(t=>[typeof t==='number'?String(t):t.id,t])).values()].sort((a,b)=>alarmAt(a)-alarmAt(b));
 const current=await env.DB.prepare('SELECT vault_id,device FROM reminder_push_devices WHERE endpoint=?').bind(sub.endpoint).first();
 if(current&&(current.vault_id!==vault||current.device!==device))return json({error:'subscription already registered'},409);
 if(local&&env.REGISTRATION_LIMIT&&!current){
  const limit=await env.REGISTRATION_LIMIT.limit({key:'web-push:'+String(req.headers.get('CF-Connecting-IP')||'unknown')});
  if(!limit.success)return json({error:'rate limit'},429)
 }
 const existing=await env.DB.prepare('SELECT endpoint FROM reminder_push_devices WHERE vault_id=? AND device=?').bind(vault,device).first();
 if(!existing){if(env.REGISTRATION_LIMIT){const rate=await env.REGISTRATION_LIMIT.limit({key:'push:'+vault});if(!rate.success)return json({error:'rate limit'},429)}const n=await env.DB.prepare('SELECT count(*) AS n FROM reminder_push_devices WHERE vault_id=?').bind(vault).first();if(Number(n?.n)>=8)return json({error:'device limit'},429)}
 await env.DB.prepare('INSERT INTO reminder_push_devices(vault_id,device,token_hash,endpoint,p256dh,auth,alarms,next_at,revision) VALUES(?,?,?,?,?,?,?,?,1) ON CONFLICT(vault_id,device) DO UPDATE SET token_hash=excluded.token_hash,endpoint=excluded.endpoint,p256dh=excluded.p256dh,auth=excluded.auth,alarms=excluded.alarms,next_at=excluded.next_at,revision=revision+1').bind(vault,device,token,sub.endpoint,sub.keys.p256dh,sub.keys.auth,JSON.stringify(alarms),alarms.length?alarmAt(alarms[0]):0).run();
 return json({enabled:true,count:alarms.length});
}
async function send(row,v,at){
 if(!validPushEndpoint(row.endpoint))return 410;
 let stage='vapid-key';try{
 const key=await crypto.subtle.importKey('jwk',v.jwk,{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
 stage='vapid-sign';
 const token=b64(bytes(JSON.stringify({typ:'JWT',alg:'ES256'})))+'.'+b64(bytes(JSON.stringify({aud:new URL(row.endpoint).origin,exp:Math.floor(Date.now()/1000)+3600,sub:v.subject})));
 const jwt=token+'.'+b64(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,bytes(token)));
 stage='encrypt';
 const body=typeof at==='number'?await encryptPush(row.p256dh,row.auth,'reminder'):un64(at.packet);
 // Older Workers compatibility dates do not support redirect:'error'.
 // Manual mode never follows a redirect; any 3xx is a failed send.
 stage='fetch';
 const response=await fetch(row.endpoint,{method:'POST',redirect:'manual',signal:AbortSignal.timeout(10000),headers:{Authorization:'vapid t='+jwt+', k='+v.publicKey,'Content-Encoding':'aes128gcm','Content-Type':'application/octet-stream',TTL:'3600',Urgency:'high',Topic:typeof at==='number'?'moneybox-'+at:at.id},body});
 stage='response';
 const status=response.status;
 // Only allow documented, non-sensitive reason codes into logs. Never log
 // the endpoint, keys, JWT, request body or arbitrary upstream error text.
 const reasons=new Set(['BadTtl','BadUrgency','BadWebPushRequest','BadWebPushTopic','VapidPkHashMismatch','IdleTimeout','BadAuthorizationHeader','BadJwtToken','BadVapidPublicKey','BadPath','MethodNotAllowed','PayloadTooLarge','TooManyRequests','InternalServerError','ServiceUnavailable','Shutdown','Unregistered']);
 let reason='';if(!response.ok){try{const data=await response.json();reason=reasons.has(data?.reason)?data.reason:'unknown'}catch{reason='unreadable'}}
 console.log('moneybox-push result',JSON.stringify({status,reason:reason||undefined}));
 return status;
 }catch(e){console.warn('moneybox-push stage',stage);throw e}
}
export async function dispatchReminderPush(env){
 const v=vapidConfig(env);if(!v)return;
 const now=Date.now();const result=await env.DB.prepare(`SELECT d.* FROM reminder_push_devices d LEFT JOIN vaults v ON v.id=d.vault_id AND v.token_hash=d.token_hash WHERE (v.id IS NOT NULL OR d.vault_id LIKE 'local-push:%') AND d.next_at>0 AND d.next_at<=? ORDER BY d.next_at LIMIT 20`).bind(now).all();
 // Bound network subrequests; leave the remainder for the next Cron.
 let budget=30;
 for(const row of result.results||[]){
  if(budget<=0)break;
  const old=JSON.parse(row.alarms),due=old.filter(t=>alarmAt(t)<=now).slice(0,budget),rest=old.slice();if(!due.length)continue;
  for(const a of due)rest.splice(rest.indexOf(a),1);
  const claimed=await env.DB.prepare('UPDATE reminder_push_devices SET alarms=?,next_at=?,revision=revision+1 WHERE vault_id=? AND device=? AND revision=? AND token_hash=?').bind(JSON.stringify(rest),rest.length?alarmAt(rest[0]):0,row.vault_id,row.device,row.revision,row.token_hash).run();
  if(claimed.meta.changes!==1)continue;
  for(const a of due){
   if(alarmAt(a)<now-86400000)continue;budget--;
   try{const status=await send(row,v,a);if(status===404||status===410){await env.DB.prepare('DELETE FROM reminder_push_devices WHERE vault_id=? AND device=? AND revision=?').bind(row.vault_id,row.device,row.revision+1).run();break}}
   catch(e){const names=new Set(['AbortError','TimeoutError','TypeError','DataError','OperationError','NotSupportedError','InvalidAccessError','SyntaxError']);console.warn('moneybox-push exception',names.has(e?.name)?e.name:'Error')}
  }
 }
}
