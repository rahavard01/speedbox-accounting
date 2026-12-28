import React,{useEffect,useRef,useState} from 'react';
export function RegistrationCheck({url,onToken}:{url:string,onToken:(s:string)=>void}){
 const frame=useRef<HTMLIFrameElement>(null),[status,setStatus]=useState('loading'),[retry,setRetry]=useState(0),[compact,setCompact]=useState(false);
 const container=useRef<HTMLDivElement>(null);
 let origin='';try{const u=new URL(url);if(u.protocol==='https:'&&u.pathname==='/'&&!u.username&&!u.password&&!u.search&&!u.hash)origin=u.origin}catch{}
 const parent=location.origin,root=document.documentElement;
 const theme=['light','emerald','paper','sand','sage'].includes(root.dataset.theme||'')?'light':'dark';
 const bg=getComputedStyle(root).getPropertyValue('--bg').trim();
 const src=origin?origin+'/api/v1/registration/check?'+new URLSearchParams({parent,theme,bg,size:compact?'compact':'flexible',attempt:String(retry)}):'';
 useEffect(()=>{const el=container.current;if(!el)return;const observer=new ResizeObserver(()=>setCompact(el.clientWidth<300));observer.observe(el);return()=>observer.disconnect()},[]);
 useEffect(()=>{onToken('');setStatus('loading');if(!origin)return;let timeout=window.setTimeout(()=>setStatus(s=>s==='loading'?'slow':s),45000);
 const receive=(e:MessageEvent)=>{if(e.origin!==origin||e.source!==frame.current?.contentWindow||e.data?.type!=='moneybox-registration')return;window.clearTimeout(timeout);if(e.data.state==='success'&&typeof e.data.token==='string'&&e.data.token.length>0&&e.data.token.length<=2048){onToken(e.data.token);setStatus('success')}else{onToken('');setStatus(e.data.state==='unavailable'?'unavailable':e.data.state==='expired'?'expired':'error')}};
 window.addEventListener('message',receive);return()=>{window.clearTimeout(timeout);window.removeEventListener('message',receive)}},[src,origin,onToken]);
 const failed=['error','expired','slow','unavailable'].includes(status);
 return <div ref={container} className={'registration-check '+(status==='success'?'verified ':'')+(compact?'compact':'')}>{status==='success'&&<span role="status">تأیید امنیتی انجام شد</span>}{src?<iframe ref={frame} key={src} src={src} title="تأیید امنیتی Cloudflare" sandbox="allow-scripts allow-same-origin allow-popups" referrerPolicy="no-referrer"/>:<p>آدرس فضای ابری معتبر نیست.</p>}{failed&&<div className="registration-recovery"><p role="status">{status==='unavailable'?'ثبت‌نام ابری موقتاً در دسترس نیست.':status==='slow'?'تأیید طول کشید؛ اتصال اینترنت را بررسی کنید.':'تأیید کامل نشد.'}</p><button type="button" className="text-action" onClick={()=>setRetry(n=>n+1)}>تلاش مجدد</button></div>}</div>
}
