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
async function limitedJson(req){if(Number(req.headers.get('Content-Length')||0)>20000)throw Error('body');const reader=req.body?.getReader();if(!reader)throw Error('body');const chunks=[];let size=0;for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>20000){await reader.cancel();throw Error('body')}chunks.push(value)}return JSON.parse(new TextDecoder().decode(join(...chunks)))}
export async function pushDeviceRoute(req,env,vault,device,json){
 if(req.method!=='PUT')return json({error:'method'},405);
 const a=req.headers.get('Authorization')||'';if(!/^Bearer [a-f0-9]{64}$/.test(a))return json({error:'auth'},401);
 const token=await hash(a.slice(7)),row=await env.DB.prepare('SELECT token_hash FROM vaults WHERE id=?').bind(vault).first();
 if(!row||!eq(row.token_hash,token))return json({error:'auth'},401);
 let body;try{body=await limitedJson(req)}catch{return json({error:'body'},400)}
 if(body?.enabled===false){await env.DB.prepare('DELETE FROM reminder_push_devices WHERE vault_id=? AND device=?').bind(vault,device).run();return json({enabled:false})}
 if(!vapidConfig(env))return json({error:'push not configured'},503);
 const sub=body?.subscription,now=Date.now();
 if(body?.enabled!==true||!sub||!validPushEndpoint(sub.endpoint)||!validKey(sub.keys?.p256dh,65)||un64(sub.keys.p256dh)[0]!==4||!validKey(sub.keys?.auth,16)||!Array.isArray(body.alarms)||body.alarms.length>256||body.alarms.some(x=>!Number.isSafeInteger(x)||x<0||x>now+316224000000))return json({error:'schedule'},400);
 const alarms=[...new Set(body.alarms.filter(t=>t>now))].sort((a,b)=>a-b);
 const current=await env.DB.prepare('SELECT vault_id,device FROM reminder_push_devices WHERE endpoint=?').bind(sub.endpoint).first();
 if(current&&(current.vault_id!==vault||current.device!==device))return json({error:'subscription already registered'},409);
 const existing=await env.DB.prepare('SELECT endpoint FROM reminder_push_devices WHERE vault_id=? AND device=?').bind(vault,device).first();
 if(!existing){if(env.REGISTRATION_LIMIT){const rate=await env.REGISTRATION_LIMIT.limit({key:'push:'+vault});if(!rate.success)return json({error:'rate limit'},429)}const n=await env.DB.prepare('SELECT count(*) AS n FROM reminder_push_devices WHERE vault_id=?').bind(vault).first();if(Number(n?.n)>=8)return json({error:'device limit'},429)}
 await env.DB.prepare('INSERT INTO reminder_push_devices(vault_id,device,token_hash,endpoint,p256dh,auth,alarms,next_at,revision) VALUES(?,?,?,?,?,?,?,?,1) ON CONFLICT(vault_id,device) DO UPDATE SET token_hash=excluded.token_hash,endpoint=excluded.endpoint,p256dh=excluded.p256dh,auth=excluded.auth,alarms=excluded.alarms,next_at=excluded.next_at,revision=revision+1').bind(vault,device,token,sub.endpoint,sub.keys.p256dh,sub.keys.auth,JSON.stringify(alarms),alarms[0]||0).run();
 return json({enabled:true,count:alarms.length});
}
const hkdf=async(ikm,salt,info,n)=>new Uint8Array(await crypto.subtle.deriveBits({name:'HKDF',hash:'SHA-256',salt,info},await crypto.subtle.importKey('raw',ikm,'HKDF',false,['deriveBits']),n*8));
export async function encryptPush(publicKey,auth,payload){
 const client=un64(publicKey),key=await crypto.subtle.importKey('raw',client,{name:'ECDH',namedCurve:'P-256'},false,[]);
 const ephemeral=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
 const pub=new Uint8Array(await crypto.subtle.exportKey('raw',ephemeral.publicKey));
 const secret=new Uint8Array(await crypto.subtle.deriveBits({name:'ECDH',public:key},ephemeral.privateKey,256));
 const salt=crypto.getRandomValues(new Uint8Array(16)),ikm=await hkdf(secret,un64(auth),join(bytes('WebPush: info\0'),client,pub),32);
 const cek=await hkdf(ikm,salt,bytes('Content-Encoding: aes128gcm\0'),16),nonce=await hkdf(ikm,salt,bytes('Content-Encoding: nonce\0'),12);
 const encrypted=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv:nonce},await crypto.subtle.importKey('raw',cek,'AES-GCM',false,['encrypt']),join(bytes(payload),new Uint8Array([2]))));
 const rs=new Uint8Array(4);new DataView(rs.buffer).setUint32(0,4096);
 return join(salt,rs,new Uint8Array([pub.length]),pub,encrypted);
}
async function send(row,v,at){
 if(!validPushEndpoint(row.endpoint))return 410;
 let stage='vapid-key';try{
 const key=await crypto.subtle.importKey('jwk',v.jwk,{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
 stage='vapid-sign';
 const token=b64(bytes(JSON.stringify({typ:'JWT',alg:'ES256'})))+'.'+b64(bytes(JSON.stringify({aud:new URL(row.endpoint).origin,exp:Math.floor(Date.now()/1000)+3600,sub:v.subject})));
 const jwt=token+'.'+b64(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,bytes(token)));
 stage='encrypt';
 const body=await encryptPush(row.p256dh,row.auth,'reminder');
 // Older Workers compatibility dates do not support redirect:'error'.
 // Manual mode never follows a redirect; any 3xx is a failed send.
 stage='fetch';
 const response=await fetch(row.endpoint,{method:'POST',redirect:'manual',signal:AbortSignal.timeout(10000),headers:{Authorization:'vapid t='+jwt+', k='+v.publicKey,'Content-Encoding':'aes128gcm','Content-Type':'application/octet-stream',TTL:'3600',Urgency:'high',Topic:'moneybox-'+at},body});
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
 const now=Date.now();const result=await env.DB.prepare('SELECT d.* FROM reminder_push_devices d JOIN vaults v ON v.id=d.vault_id AND v.token_hash=d.token_hash WHERE d.next_at>0 AND d.next_at<=? ORDER BY d.next_at LIMIT 20').bind(now).all();
 for(const row of result.results||[]){
  const old=JSON.parse(row.alarms),due=old.filter(t=>t<=now),future=old.filter(t=>t>now);if(!due.length)continue;
  // Atomic consumption before send: never blindly retry an ambiguous network
  // delivery (which could create a duplicate). The in-app badge remains authoritative.
  const claimed=await env.DB.prepare('UPDATE reminder_push_devices SET alarms=?,next_at=?,revision=revision+1 WHERE vault_id=? AND device=? AND revision=? AND token_hash=?').bind(JSON.stringify(future),future[0]||0,row.vault_id,row.device,row.revision,row.token_hash).run();
  if(claimed.meta.changes!==1||due.at(-1)<now-86400000)continue;
  try{const status=await send(row,v,due.at(-1));if(status===404||status===410)await env.DB.prepare('DELETE FROM reminder_push_devices WHERE vault_id=? AND device=? AND revision=?').bind(row.vault_id,row.device,row.revision+1).run()}catch(e){const names=new Set(['AbortError','TimeoutError','TypeError','DataError','OperationError','NotSupportedError','InvalidAccessError','SyntaxError']);console.warn('moneybox-push exception',names.has(e?.name)?e.name:'Error')}
 }
}
