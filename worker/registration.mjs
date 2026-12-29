const nativeParents=new Set(['https://tauri.localhost','http://tauri.localhost','tauri://localhost','capacitor://localhost','https://localhost','http://localhost','http://127.0.0.1:4173','http://127.0.0.1:5173']);
const keyOK=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{10,100}$/.test(s);
export const registrationReady=env=>keyOK(env.TURNSTILE_SITE_KEY)&&typeof env.TURNSTILE_SECRET_KEY==='string'&&env.TURNSTILE_SECRET_KEY.length>0&&!!env.REGISTRATION_LIMIT;
export function registrationPage(req,env){const u=new URL(req.url),parent=u.searchParams.get('parent')||'';if(parent!==u.origin&&!nativeParents.has(parent))return new Response('Forbidden',{status:403});
 const theme=u.searchParams.get('theme')==='light'?'light':'dark',requestedBg=u.searchParams.get('bg')||'',bg=/^#[0-9a-f]{6}$/i.test(requestedBg)?requestedBg:theme==='light'?'#f6f6f5':'#111318',size=u.searchParams.get('size')==='compact'?'compact':'flexible';
 const ready=registrationReady(env),nonce=crypto.randomUUID().replaceAll('-',''),safeParent=JSON.stringify(parent),key=JSON.stringify(ready?env.TURNSTILE_SITE_KEY:'');
 const body='<!doctype html><html lang="fa"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style nonce="'+nonce+'">html,body{margin:0;padding:0;overflow:hidden;background:'+bg+';color-scheme:'+theme+';font:12px sans-serif;color:#888}#check{display:flex;justify-content:center;align-items:center;width:100%;min-height:'+(size==='compact'?140:65)+'px}</style><div id="check"></div><script nonce="'+nonce+'">const send=(state,token)=>parent.postMessage({type:"moneybox-registration",state,token},'+safeParent+');function start(){turnstile.render("#check",{sitekey:'+key+',action:"register",size:'+JSON.stringify(size)+',theme:'+JSON.stringify(theme)+',language:"fa","refresh-expired":"auto","refresh-timeout":"auto",retry:"auto",callback:t=>send("success",t),"expired-callback":()=>send("expired"),"error-callback":()=>send("error"),"timeout-callback":()=>send("expired")})}'+(ready?'':'document.getElementById("check").textContent="ثبت‌نام ابری هنوز فعال نیست";send("unavailable");')+'</script>'+(ready?'<script nonce="'+nonce+'" src="https://challenges.cloudflare.com/turnstile/v0/api.js?onload=start&render=explicit" async defer></script>':'')+'</html>';
 return new Response(body,{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; script-src 'nonce-"+nonce+"' https://challenges.cloudflare.com; style-src 'nonce-"+nonce+"'; frame-src https://challenges.cloudflare.com; connect-src https://challenges.cloudflare.com; frame-ancestors "+parent+"; base-uri 'none'; form-action 'none'"}});
}
// Siteverify must fail closed. Never include secrets, tokens or upstream response bodies in diagnostics.
export async function verifyRegistration(req,env,verifyFetch=(url,options)=>fetch(url,options),report=()=>{}){
 const unavailable=reason=>{report(reason);return 503};
 if(!registrationReady(env))return unavailable('configuration');
 const token=req.headers.get('X-Turnstile-Token')||'';
 if(!token||token.length>2048)return 403;
 const ip=req.headers.get('CF-Connecting-IP');
 try{const result=await env.REGISTRATION_LIMIT.limit({key:ip||'unknown'});if(!result.success)return 429}
 catch{return unavailable('rate-limit-unavailable')}
 const data=JSON.stringify({secret:env.TURNSTILE_SECRET_KEY,response:token,idempotency_key:crypto.randomUUID(),...(ip?{remoteip:ip}:{})});
 let reason='upstream-unavailable';
 for(let attempt=0;attempt<2;attempt++){
  try{
   const r=await verifyFetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',headers:{'Content-Type':'application/json'},body:data,redirect:'manual',signal:AbortSignal.timeout(5500)});
   if(r.status>=300&&r.status<400)return unavailable('upstream-response');
   const v=await r.json().catch(()=>null),errors=Array.isArray(v?.['error-codes'])?v['error-codes']:[];
   if(errors.some(x=>['missing-input-secret','invalid-input-secret'].includes(x)))return unavailable('configuration');
   if(r.ok&&v?.success===true)return v.hostname===new URL(req.url).hostname&&v.action==='register'?200:403;
   if(errors.includes('internal-error')||r.status>=500||r.status===429){reason='upstream-unavailable';continue}
   if(v?.success===false&&(r.ok||r.status===400)&&!errors.includes('bad-request'))return 403;
   reason='upstream-response';break;
  }catch{reason='upstream-network'}
 }
 return unavailable(reason);
}
