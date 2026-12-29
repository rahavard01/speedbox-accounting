import {downloadRoute} from './downloads.mjs';
import {ledgerHistory} from './ledger-history.mjs';
import {registrationPage,verifyRegistration} from './registration.mjs';
import {windowsUpdate} from './windows-update.mjs';
import {pushKeyRoute,pushDeviceRoute,dispatchReminderPush} from './reminder-push.mjs';
const allowedOrigins=new Set(['https://tauri.localhost','http://tauri.localhost','tauri://localhost','https://localhost','http://localhost','capacitor://localhost','http://127.0.0.1:5173','http://127.0.0.1:4173']);
const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
const hash=async s=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
const safeEqual=(a,b)=>{if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0};
const validPayload=p=>p&&p.v===1&&typeof p.iv==='string'&&/^[A-Za-z0-9+/]{16}$/.test(p.iv)&&typeof p.ct==='string'&&p.ct.length>=24&&p.ct.length<=690000&&/^[A-Za-z0-9+/]+={0,2}$/.test(p.ct);

const base64=(s,n)=>typeof s==='string'&&s.length===n&&/^[A-Za-z0-9+/]+={0,2}$/.test(s);
const validPart=p=>p&&base64(p.salt,24)&&base64(p.iv,16)&&(base64(p.ct,108)||base64(p.ct,152))&&typeof p.proofHash==='string'&&/^[a-f0-9]{64}$/.test(p.proofHash);
const validCredentials=c=>c?.v===1&&typeof c.generation==='string'&&/^[a-f0-9-]{36}$/.test(c.generation)&&validPart(c.password)&&validPart(c.recovery);
const dataPayload=p=>({v:p.v,iv:p.iv,ct:p.ct});
const cleanPart=p=>({salt:p.salt,iv:p.iv,ct:p.ct,proofHash:p.proofHash});
async function credentialRoute(req,env,id,json){
 const row=await env.DB.prepare('SELECT token_hash,revision,payload FROM vaults WHERE id=?').bind(id).first();
 if(!row)return json({error:'not found'},404);
 const payload=JSON.parse(row.payload),record=payload.credentials||null;
 if(record&&!validCredentials(record))return json({error:'credential data'},503);
 const auth=req.headers.get('Authorization')||'';
 if(req.method==='GET'){
  if(!auth)return json({credentials:record?{generation:record.generation,password:{salt:record.password.salt},recovery:{salt:record.recovery.salt}}:null});
  if(!record||!/^Bearer [a-f0-9]{64}$/.test(auth))return json({error:'auth'},401);
  if(env.REGISTRATION_LIMIT){const limit=await env.REGISTRATION_LIMIT.limit({key:'credentials:'+String(req.headers.get('CF-Connecting-IP')||'unknown')});if(!limit.success)return json({error:'rate limit'},429)}
  const proof=await hash(auth.slice(7));if(!safeEqual(proof,record.password.proofHash)&&!safeEqual(proof,record.recovery.proofHash))return json({error:'auth'},401);
  return json({record})
 }
 if(req.method!=='PUT')return json({error:'method'},405);
 if(!/^Bearer [a-f0-9]{64}$/.test(auth)||!safeEqual(await hash(auth.slice(7)),row.token_hash))return json({error:'auth'},401);
 const reader=req.body?.getReader();if(!reader)return json({error:'body'},400);let size=0;const chunks=[];while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>705000){await reader.cancel();return json({error:'too large'},413)}chunks.push(value)}
 const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length}let data;try{data=JSON.parse(new TextDecoder().decode(bytes))}catch{return json({error:'json'},400)}
 if(!validCredentials(data?.record)||!validPayload(data.payload)||!Number.isSafeInteger(data.expectedRevision)||typeof data.newToken!=='string'||!/^[a-f0-9]{64}$/.test(data.newToken)||data.record.generation===record?.generation)return json({error:'credentials'},400);
 if(data.expectedGeneration!==(record?.generation||null)||data.expectedRevision!==row.revision)return json({error:'conflict'},409);
 const nextHash=await hash(data.newToken);if(safeEqual(nextHash,row.token_hash))return json({error:'token reuse'},400);
 const clean={v:1,generation:data.record.generation,password:cleanPart(data.record.password),recovery:cleanPart(data.record.recovery)};
 const next=JSON.stringify({...dataPayload(data.payload),credentials:clean});
 const result=await env.DB.prepare('UPDATE vaults SET token_hash=?,revision=revision+1,payload=? WHERE id=? AND token_hash=? AND revision=?').bind(nextHash,next,id,row.token_hash,row.revision).run();
 return result.meta.changes===1?json({generation:clean.generation}):json({error:'conflict'},409)
}

export default {async scheduled(_event,env,ctx){ctx.waitUntil(dispatchReminderPush(env))},async fetch(req,env){const u=new URL(req.url);const origin=req.headers.get('Origin');const cors=origin&&(origin===u.origin||allowedOrigins.has(origin))?origin:null;
 const headers={'Cache-Control':'no-store','Content-Type':'application/json','Vary':'Origin','X-Content-Type-Options':'nosniff',...(cors?{'Access-Control-Allow-Origin':cors,'Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS','Access-Control-Allow-Headers':'Authorization,Content-Type,X-Turnstile-Token'}:{})};
 const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
 if(!u.pathname.startsWith('/api/'))return env.ASSETS.fetch(req);
 if(u.pathname.startsWith('/api/v1/windows-update/'))return windowsUpdate(req,env);
 if(origin&&!cors)return json({error:'origin'},403);
 if(u.pathname==='/api/v1/downloads'||u.pathname.startsWith('/api/v1/download/'))return downloadRoute(req,json);
 if(u.pathname==='/api/v1/reminder-push/key'&&req.method==='GET')return pushKeyRoute(env,json);
 const anonymous=/^\/api\/v1\/reminder-push\/local\/([a-f0-9]{32})$/.exec(u.pathname);
 if(anonymous){
  if(origin!==u.origin)return json({error:'origin'},403);
  try{return await pushDeviceRoute(req,env,null,anonymous[1],json)}catch{return json({error:'push unavailable'},503)}
 }
 const history=/^\/api\/v1\/vault\/([a-f0-9]{64})\/(history|erase)(?:\/([a-f0-9]{32}))?(?:\/(\d{13}))?$/.exec(u.pathname);
 if(history){
  if(history[2]==='history'&&history[4]&&cors)headers['Access-Control-Allow-Methods']='GET,DELETE,OPTIONS';
  if(history[2]==='erase'&&(history[3]||history[4]))return json({error:'path'},400);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  const auth=req.headers.get('Authorization')||'';
  if(!/^Bearer [a-f0-9]{64}$/.test(auth))return json({error:'auth'},401);
  try{return await ledgerHistory(req,env,history[1],history[2],history[4],await hash(auth.slice(7)),json,history[3],validPayload)}catch{return json({error:'storage unavailable'},503)}
 }
 const push=/^\/api\/v1\/vault\/([a-f0-9]{64})\/reminder-push\/([a-f0-9]{32})$/.exec(u.pathname);
 if(push){if(req.method==='OPTIONS')return new Response(null,{status:204,headers});if(origin&&origin!==u.origin)return json({error:'origin'},403);try{return await pushDeviceRoute(req,env,push[1],push[2],json)}catch{return json({error:'push unavailable'},503)}}
 if(u.pathname==='/api/v1/registration/check'&&req.method==='GET')return registrationPage(req,env);
 const credentialMatch=/^\/api\/v1\/vault\/([a-f0-9]{64})\/credentials$/.exec(u.pathname);
 if(credentialMatch){if(req.method==='OPTIONS')return new Response(null,{status:204,headers});try{return await credentialRoute(req,env,credentialMatch[1],json)}catch{return json({error:'storage unavailable'},503)}}
 // A separate create route prevents an older worker silently dropping the recovery record.
 const registration=/^\/api\/v1\/vault\/([a-f0-9]{64})\/register$/.exec(u.pathname);
 if(registration&&!['POST','OPTIONS'].includes(req.method))return json({error:'method'},405);
 const m=registration||/^\/api\/v1\/vault\/([a-f0-9]{64})(?:\/attachments\/([a-f0-9]{32}))?$/.exec(u.pathname);if(!m)return json({error:'not found'},404);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(!['GET','POST','PUT'].includes(req.method))return json({error:'method'},405);
 const a=req.headers.get('Authorization')||'';if(!/^Bearer [a-f0-9]{64}$/.test(a))return json({error:'auth'},401);const token=await hash(a.slice(7)),id=m[1];
 try{const row=await env.DB.prepare(m[2]?'SELECT token_hash FROM vaults WHERE id=?':'SELECT token_hash,revision,payload FROM vaults WHERE id=?').bind(id).first();
 if(row&&!safeEqual(row.token_hash,token))return json({error:'auth'},401);
 if(m[2]){
  if(!row)return json({error:'not found'},404);
  if(!['GET','PUT'].includes(req.method))return json({error:'method'},405);
  const prefix='attachment:'+id+':',key=prefix+m[2],file=await env.DB.prepare('SELECT payload FROM vaults WHERE id=? AND EXISTS (SELECT 1 FROM vaults WHERE id=? AND token_hash=?)').bind(key,id,token).first();
  if(req.method==='GET')return file?json({payload:JSON.parse(file.payload)}):json({error:'not found'},404);
  if(Number(req.headers.get('Content-Length')||0)>1350000)return json({error:'too large'},413);
  const reader=req.body?.getReader();if(!reader)return json({error:'body'},400);let size=0;const chunks=[];while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>1350000){await reader.cancel();return json({error:'too large'},413)}chunks.push(value)}
  const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length}let p;try{p=JSON.parse(new TextDecoder().decode(bytes))}catch{return json({error:'json'},400)}
  if(!p||p.v!==1||typeof p.iv!=='string'||!/^[A-Za-z0-9+/]{16}$/.test(p.iv)||typeof p.ct!=='string'||p.ct.length<24||p.ct.length>1333360||p.ct.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(p.ct))return json({error:'payload'},400);
  const payload=JSON.stringify({v:1,iv:p.iv,ct:p.ct});if(file)return file.payload===payload?json({stored:true}):json({error:'conflict'},409);
  const r=await env.DB.prepare('INSERT OR IGNORE INTO vaults(id,token_hash,revision,payload) SELECT ?,?,1,? WHERE EXISTS (SELECT 1 FROM vaults WHERE id=? AND token_hash=?) AND (SELECT COALESCE(SUM(length(payload)),0) FROM vaults WHERE id>=? AND id<?)+? <= 41000000').bind(key,token,payload,id,token,prefix,prefix+'~',payload.length).run();
  if(r.meta.changes===1)return json({stored:true},201);
  const existing=await env.DB.prepare('SELECT payload FROM vaults WHERE id=? AND EXISTS (SELECT 1 FROM vaults WHERE id=? AND token_hash=?)').bind(key,id,token).first();return existing?(existing.payload===payload?json({stored:true}):json({error:'conflict'},409)):json({error:'quota'},413)
 }
 if(req.method==='GET')return row?json({revision:row.revision,payload:dataPayload(JSON.parse(row.payload))}):json({error:'vault missing'},404);
 if(req.method==='POST'&&row)return json({error:'exists'},409);
 if(req.method==='POST'){let reason;const status=await verifyRegistration(req,env,undefined,value=>{reason=value});if(status!==200)return json({error:'registration verification',...(reason?{reason}:{})},status)}
 if(req.method==='PUT'&&!row)return json({error:'not found'},404);
 const length=Number(req.headers.get('Content-Length')||0);if(length>700000)return json({error:'too large'},413);
 const reader=req.body?.getReader();if(!reader)return json({error:'body'},400);let size=0;const chunks=[];while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>700000){await reader.cancel();return json({error:'too large'},413)}chunks.push(value)}const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length}let data;try{data=JSON.parse(new TextDecoder().decode(bytes))}catch{return json({error:'json'},400)}if(!validPayload(data?.payload))return json({error:'payload'},400);
 if(registration&&!validCredentials(data.record))return json({error:'credentials'},400);
 const saved=registration?{v:1,generation:data.record.generation,password:cleanPart(data.record.password),recovery:cleanPart(data.record.recovery)}:row?JSON.parse(row.payload).credentials:null;const payload=JSON.stringify({...dataPayload(data.payload),...(saved?{credentials:saved}:{})});
 if(req.method==='POST'){const r=await env.DB.prepare('INSERT OR IGNORE INTO vaults(id,token_hash,revision,payload) VALUES(?,?,1,?)').bind(id,token,payload).run();return r.meta.changes===1?json({revision:1},201):json({error:'exists'},409)}
 if(!Number.isSafeInteger(data.revision)||data.revision!==row.revision)return json({error:'conflict'},409);
 const r=await env.DB.prepare('UPDATE vaults SET revision=revision+1,payload=? WHERE id=? AND token_hash=? AND revision=?').bind(payload,id,token,data.revision).run();return r.meta.changes===1?json({revision:data.revision+1}):json({error:'conflict'},409);
 }catch{return json({error:'storage unavailable'},503)}
 }};
