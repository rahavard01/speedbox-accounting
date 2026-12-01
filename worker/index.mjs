import {registrationPage,verifyRegistration} from './registration.mjs';
const allowedOrigins=new Set(['https://tauri.localhost','http://tauri.localhost','tauri://localhost','https://localhost','http://localhost','capacitor://localhost','http://127.0.0.1:5173','http://127.0.0.1:4173']);
const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
const hash=async s=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
const safeEqual=(a,b)=>{if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0};
const validPayload=p=>p&&p.v===1&&typeof p.iv==='string'&&/^[A-Za-z0-9+/]{16}$/.test(p.iv)&&typeof p.ct==='string'&&p.ct.length>=24&&p.ct.length<=690000&&/^[A-Za-z0-9+/]+={0,2}$/.test(p.ct);
export default {async fetch(req,env){const u=new URL(req.url);const origin=req.headers.get('Origin');const cors=origin&&(origin===u.origin||allowedOrigins.has(origin))?origin:null;
 const headers={'Cache-Control':'no-store','Content-Type':'application/json','Vary':'Origin','X-Content-Type-Options':'nosniff',...(cors?{'Access-Control-Allow-Origin':cors,'Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS','Access-Control-Allow-Headers':'Authorization,Content-Type,X-Turnstile-Token'}:{})};
 const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
 if(!u.pathname.startsWith('/api/'))return env.ASSETS.fetch(req);
 if(origin&&!cors)return json({error:'origin'},403);
 if(u.pathname==='/api/v1/registration/check'&&req.method==='GET')return registrationPage(req,env);
 const m=/^\/api\/v1\/vault\/([a-f0-9]{64})(?:\/attachments\/([a-f0-9]{32}))?$/.exec(u.pathname);if(!m)return json({error:'not found'},404);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(!['GET','POST','PUT'].includes(req.method))return json({error:'method'},405);
 const a=req.headers.get('Authorization')||'';if(!/^Bearer [a-f0-9]{64}$/.test(a))return json({error:'auth'},401);const token=await hash(a.slice(7)),id=m[1];
 try{const row=await env.DB.prepare(m[2]?'SELECT token_hash FROM vaults WHERE id=?':'SELECT token_hash,revision,payload FROM vaults WHERE id=?').bind(id).first();
 if(row&&!safeEqual(row.token_hash,token))return json({error:'auth'},401);
 if(m[2]){
  if(!row)return json({error:'not found'},404);
  if(!['GET','PUT'].includes(req.method))return json({error:'method'},405);
  const prefix='attachment:'+id+':',key=prefix+m[2],file=await env.DB.prepare('SELECT payload FROM vaults WHERE id=? AND token_hash=?').bind(key,token).first();
  if(req.method==='GET')return file?json({payload:JSON.parse(file.payload)}):json({error:'not found'},404);
  if(Number(req.headers.get('Content-Length')||0)>1350000)return json({error:'too large'},413);
  const reader=req.body?.getReader();if(!reader)return json({error:'body'},400);let size=0;const chunks=[];while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>1350000){await reader.cancel();return json({error:'too large'},413)}chunks.push(value)}
  const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length}let p;try{p=JSON.parse(new TextDecoder().decode(bytes))}catch{return json({error:'json'},400)}
  if(!p||p.v!==1||typeof p.iv!=='string'||!/^[A-Za-z0-9+/]{16}$/.test(p.iv)||typeof p.ct!=='string'||p.ct.length<24||p.ct.length>1333360||p.ct.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(p.ct))return json({error:'payload'},400);
  const payload=JSON.stringify({v:1,iv:p.iv,ct:p.ct});if(file)return file.payload===payload?json({stored:true}):json({error:'conflict'},409);
  const r=await env.DB.prepare('INSERT OR IGNORE INTO vaults(id,token_hash,revision,payload) SELECT ?,?,1,? WHERE (SELECT COALESCE(SUM(length(payload)),0) FROM vaults WHERE id>=? AND id<?)+? <= 41000000').bind(key,token,payload,prefix,prefix+'~',payload.length).run();
  if(r.meta.changes===1)return json({stored:true},201);
  const existing=await env.DB.prepare('SELECT payload FROM vaults WHERE id=? AND token_hash=?').bind(key,token).first();return existing?(existing.payload===payload?json({stored:true}):json({error:'conflict'},409)):json({error:'quota'},413)
 }
 if(req.method==='GET')return row?json({revision:row.revision,payload:JSON.parse(row.payload)}):json({error:'not found'},404);
 if(req.method==='POST'&&row)return json({error:'exists'},409);
 if(req.method==='POST'){const status=await verifyRegistration(req,env);if(status!==200)return json({error:'registration verification'},status)}
 if(req.method==='PUT'&&!row)return json({error:'not found'},404);
 const length=Number(req.headers.get('Content-Length')||0);if(length>700000)return json({error:'too large'},413);
 const reader=req.body?.getReader();if(!reader)return json({error:'body'},400);let size=0;const chunks=[];while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>700000){await reader.cancel();return json({error:'too large'},413)}chunks.push(value)}const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length}let data;try{data=JSON.parse(new TextDecoder().decode(bytes))}catch{return json({error:'json'},400)}if(!validPayload(data?.payload))return json({error:'payload'},400);
 const payload=JSON.stringify(data.payload);
 if(req.method==='POST'){const r=await env.DB.prepare('INSERT OR IGNORE INTO vaults(id,token_hash,revision,payload) VALUES(?,?,1,?)').bind(id,token,payload).run();return r.meta.changes===1?json({revision:1},201):json({error:'exists'},409)}
 if(!Number.isSafeInteger(data.revision)||data.revision!==row.revision)return json({error:'conflict'},409);
 const r=await env.DB.prepare('UPDATE vaults SET revision=revision+1,payload=? WHERE id=? AND token_hash=? AND revision=?').bind(payload,id,token,data.revision).run();return r.meta.changes===1?json({revision:data.revision+1}):json({error:'conflict'},409);
 }catch{return json({error:'storage unavailable'},503)}
 }};
