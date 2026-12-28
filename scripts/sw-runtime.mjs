// Keep the PWA shell on the canonical root; never serve a redirected navigation response.
export function serviceWorkerMain(CACHE,ASSETS,CORE){
 const PREFIX='sba-shell-v2-', SHELL='/';
 const appPath=p=>p==='/'||p==='/index.html';
 const owned=k=>k.startsWith('sba-');
 const fresh=async r=>{const headers=new Headers(r.headers);for(const h of ['content-encoding','content-length','transfer-encoding'])headers.delete(h);return new Response(await r.arrayBuffer(),{status:r.status,statusText:r.statusText,headers})};
 self.addEventListener('install',e=>e.waitUntil((async()=>{
  const keys=await caches.keys();
  const c=await caches.open(CACHE);
  try{
   const shell=await fetch(new URL(SHELL,self.location.origin),{cache:'reload',redirect:'error'});
   if(!shell.ok||shell.redirected||!shell.headers.get('content-type')?.includes('text/html'))throw Error('Invalid app shell');
   const page=await fresh(shell);
   if(CORE.length<ASSETS.length){
    const html=await page.clone().text();
    if(!CORE.every(path=>html.includes(path)))throw Error('Mismatched release');
   }
   await c.put(SHELL,page);
   await c.addAll(CORE);
  }catch(err){await caches.delete(CACHE);throw err}
  // Rescue clients controlled by the previous broken navigation cache.
  // Normal subsequent releases wait for all windows to close.
  if(keys.some(owned)&&!keys.some(k=>k.startsWith(PREFIX)))await self.skipWaiting();
 })()));
 self.addEventListener('activate',e=>e.waitUntil((async()=>{
  const keys=(await caches.keys()).filter(k=>owned(k)&&k!==CACHE);
  // Retain one prior cache for old hashed assets during the migration.
  keys.pop();
  await Promise.all(keys.map(k=>caches.delete(k)));
  await self.clients.claim();
 })()));
 // Keep optional downloads outside both install and activation. Retry just
 // the missing files after the next launch or when connectivity returns.
 let filling;
 async function fill(){
  const c=await caches.open(CACHE);
  const cached=new Set((await c.keys()).map(req=>new URL(req.url).pathname));
  const priority=p=>p==='/moneybox-header-mark.svg'||p.endsWith('.woff2')||p.endsWith('.webmanifest')?0:1;
  const queue=ASSETS.filter(p=>!cached.has(p)).sort((a,b)=>priority(a)-priority(b));
  async function worker(){
   while(queue.length){
    const path=queue.shift();
    try{
     const r=await fetch(path,{redirect:'error',signal:AbortSignal.timeout(12000)});
     if(r.ok)await c.put(path,r);
    }catch{} // Optional assets fail independently.
   }
  }
  await Promise.all(Array.from({length:3},worker));
 }
 self.addEventListener('message',e=>{
  if(e.data?.type!=='moneybox-cache-extras'||CORE.length===ASSETS.length)return;
  filling??=fill().finally(()=>{filling=null});
  e.waitUntil(filling);
 });
 self.addEventListener('push',e=>{let item={};try{item=e.data?.json()||{}}catch{};if(!item||typeof item!=='object')item={};const target=typeof item.target==='string'?item.target.slice(0,200):'';e.waitUntil(self.registration.showNotification(typeof item.title==='string'?item.title.slice(0,100):'یادآوری سررسید',{body:typeof item.body==='string'?item.body.slice(0,400):'برای مشاهده یادآوری‌ها برنامه را باز کنید.',tag:typeof item.tag==='string'&&/^mbr-[a-f0-9]{12}$/.test(item.tag)?item.tag:'moneybox-reminders',data:{target}}))});
 self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil((async()=>{const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});const app=windows.find(c=>new URL(c.url).origin===self.location.origin);if(app){await app.focus();app.postMessage({type:'moneybox-open-reminders',target:e.notification.data?.target||''});return}await self.clients.openWindow('/?page=reminders#reminder='+encodeURIComponent(e.notification.data?.target||''))})())});
 self.addEventListener('fetch',e=>{
  const req=e.request,u=new URL(req.url);
  if(req.method!=='GET'||u.origin!==self.location.origin||u.pathname.startsWith('/api/'))return;
  if(req.mode==='navigate'){
   if(!appPath(u.pathname))return;
   e.respondWith((async()=>{
    const c=await caches.open(CACHE),shell=await c.match(SHELL);
    if(shell&&shell.ok)return fresh(shell);
    try{
     const r=await fetch(new URL(SHELL,self.location.origin),{cache:'no-store',redirect:'error'});
     if(r.ok&&!r.redirected&&r.headers.get('content-type')?.includes('text/html'))return fresh(r);
    }catch{}
    return new Response('MONEYBOX is unavailable offline.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
   })());return;
  }
  if(u.pathname.startsWith('/ocr/')){
   e.respondWith((async()=>{const c=await caches.open(CACHE),hit=await c.match(req);if(hit)return hit;const r=await fetch(req);if(r.ok)await c.put(req,r.clone());return r})());return;
  }
  if(ASSETS.includes(u.pathname)||u.pathname.startsWith('/assets/')){
   e.respondWith((async()=>{
    const c=await caches.open(CACHE),hit=await c.match(u.pathname);
    if(hit)return hit;
    // Vite hashed chunks from the immediately preceding release may still be in use.
    if(u.pathname.startsWith('/assets/')){
     const keys=(await caches.keys()).filter(k=>owned(k)&&k!==CACHE);
     for(const k of keys.reverse()){const previous=await (await caches.open(k)).match(u.pathname);if(previous)return previous}
    }
    return fetch(req);
   })());
  }
 });
}
export function renderServiceWorker(cache,assets,core=assets){return '('+serviceWorkerMain.toString()+')('+JSON.stringify(cache)+','+JSON.stringify(assets)+','+JSON.stringify(core)+');\n'}
