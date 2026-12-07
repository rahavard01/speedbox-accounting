import React,{useEffect,useRef,useState} from 'react';
import {Capacitor,registerPlugin} from '@capacitor/core';
import {invoke} from '@tauri-apps/api/core';
import {AnchoredSelect} from './AnchoredSelect';
import {reminderNotificationItems} from './reminders.mjs';
import {formatAmount,unitLabel} from './currency.mjs';
import {encryptPush} from './web-push-crypto.mjs';
import {updateReminderPush} from './storage.mjs';
type Alarm={id:string,at:number,title:string,body:string,target:string};
type Pref={enabled:boolean,lead:'due'|'day',details:boolean};
type State={granted:boolean,exact:boolean};
const plugin=registerPlugin<{status():Promise<State>;requestPermission():Promise<State>;requestExact():Promise<State>;sync(o:{alarms:Alarm[]}):Promise<State>;consumeOpen():Promise<{open:boolean,target?:string}>;addListener(event:string,cb:()=>void):Promise<{remove:()=>Promise<void>}>}>('MoneyboxReminders');
const platform=()=>('__TAURI_INTERNALS__' in window?'windows':Capacitor.getPlatform()==='android'&&Capacitor.isNativePlatform()?'android':'web');
const prefKey='moneybox-reminder-notifications-v1',deviceKey='moneybox-push-device-v1';
const getPref=():Pref=>{try{const x=JSON.parse(localStorage.getItem(prefKey)||'{}');return {enabled:x.enabled===true,lead:x.lead==='day'?'day':'due',details:x.details===true}}catch{return {enabled:false,lead:'due',details:false}}};
const hex=(a:Uint8Array)=>Array.from(a,x=>x.toString(16).padStart(2,'0')).join('');
function device(){let id=localStorage.getItem(deviceKey)||'';if(!/^[a-f0-9]{32}$/.test(id)){id=hex(crypto.getRandomValues(new Uint8Array(16)));localStorage.setItem(deviceKey,id)}return id}
const appKey=(s:string)=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
const appleHome=()=>('PushManager' in window&&'Notification' in window&&'serviceWorker' in navigator&&((navigator as any).standalone===true||matchMedia('(display-mode: standalone)').matches)&&/iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent));
async function alarmsFor(book:any,workspace:string,pref:Pref,unit:'IRT'|'IRR'):Promise<Alarm[]>{
 return Promise.all(reminderNotificationItems(book,pref.lead).map(async({at,row:r,early}:any)=>{
  const title=pref.details?(r.source==='check'?(r.direction==='receive'?'سررسید چک دریافتی':'سررسید چک پرداختی'):r.source==='installment'?'سررسید قسط وام':r.direction==='pay'?'یادآوری پرداخت':r.direction==='receive'?'یادآوری دریافت':'یادآوری سررسید'):'یادآوری سررسید';
  const person=book.contacts.find((c:any)=>c.id===r.contact)?.name;
  const body=pref.details?[String(r.title||'').slice(0,100),person?String(person).slice(0,60):'',r.amount>0?'مبلغ: '+formatAmount(r.amount,unit)+' '+unitLabel(unit):''].filter(Boolean).join('\n'):'برای مشاهده یادآوری‌ها برنامه را باز کنید.';
  const data={at,title:early?'فردا · '+title:title,body,target:String(r.id).slice(0,200)};
  const id='mbr-'+hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(workspace+':'+JSON.stringify(data))))).slice(0,12);
  return {id,...data};
 }));
}
const packet64=(b:Uint8Array)=>btoa(String.fromCharCode(...b)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
async function webAlarms(sub:PushSubscription,alarms:Alarm[]){
 const keys=sub.toJSON().keys;if(!keys?.p256dh||!keys?.auth)throw Error('کلید اشتراک اعلان نامعتبر است');
 return Promise.all(alarms.map(async a=>({id:a.id,at:a.at,packet:packet64(await encryptPush(keys.p256dh,keys.auth,JSON.stringify({title:a.title,body:a.body,target:a.target,tag:a.id})))})));
}
async function disableWeb(){if(!('serviceWorker' in navigator))return;const reg=await navigator.serviceWorker.getRegistration();const sub=await reg?.pushManager?.getSubscription();const removed=!sub||await sub.unsubscribe();try{await updateReminderPush(device(),{enabled:false})}catch(e){if(!removed)throw e}}
export function useReminderNotifications(book:any,workspace:string,unit:'IRT'|'IRR',onOpen:(target?:string)=>void){
 const [pref,setPref]=useState(getPref),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[exact,setExact]=useState(true),[webKey,setWebKey]=useState(''),[focus,setFocus]=useState(0);
 const last=useRef(''),queue=useRef(Promise.resolve()),openRef=useRef(onOpen),enabledRef=useRef(pref.enabled),webRegistration=useRef<ServiceWorkerRegistration|null>(null),webSubscription=useRef<PushSubscription|null>(null);openRef.current=onOpen;
 const kind=platform();
 useEffect(()=>{try{localStorage.setItem(prefKey,JSON.stringify(pref))}catch{}},[pref]);
 useEffect(()=>{const refresh=()=>{if(document.visibilityState==='visible')setFocus(x=>x+1)};window.addEventListener('focus',refresh);window.addEventListener('online',refresh);document.addEventListener('visibilitychange',refresh);return()=>{window.removeEventListener('focus',refresh);window.removeEventListener('online',refresh);document.removeEventListener('visibilitychange',refresh)}},[]);
 useEffect(()=>{if(kind!=='web'||!appleHome())return;let live=true;Promise.all([fetch('/api/v1/reminder-push/key',{cache:'no-store'}),navigator.serviceWorker.getRegistration()]).then(async ([r,reg])=>{if(!r.ok||!reg)throw Error();const d=await r.json(),sub=await reg.pushManager.getSubscription();if(live){webRegistration.current=reg;webSubscription.current=sub;setWebKey(d.publicKey)}}).catch(()=>{if(live)setWebKey('')});return()=>{live=false}},[kind,focus]);
 useEffect(()=>{if(kind==='android'){let live=true;let subscription:{remove:()=>Promise<void>}|undefined;plugin.consumeOpen().then(v=>{if(live&&v.open)openRef.current(v.target)}).catch(()=>{});plugin.addListener('openReminders',()=>{void plugin.consumeOpen().then(v=>{if(v.open)openRef.current(v.target)}).catch(()=>{})}).then(s=>{if(live)subscription=s;else void s.remove()}).catch(()=>{});return()=>{live=false;void subscription?.remove()}}
 if(kind==='web'&&'serviceWorker' in navigator){const fn=(e:MessageEvent)=>{if(e.data?.type==='moneybox-open-reminders')openRef.current(typeof e.data.target==='string'?e.data.target:undefined)};navigator.serviceWorker.addEventListener('message',fn);return()=>navigator.serviceWorker.removeEventListener('message',fn)}
 },[kind]);
 useEffect(()=>{
  if(!book||!workspace||!pref.enabled)return;
  let live=true;
  const sync=async()=>{const alarms=await alarmsFor(book,workspace,pref,unit),key=JSON.stringify([workspace,kind,pref.lead,alarms]);if(!live||!enabledRef.current)return;
   if(kind==='android'){const state=await plugin.status();if(!state.granted)throw Error('مجوز اعلان اندروید فعال نیست');if(live)setExact(state.exact);if(last.current===key+state.exact)return;await plugin.sync({alarms});last.current=key+state.exact;}
   else if(kind==='windows'){if(last.current===key)return;await invoke('sync_reminder_notifications',{alarms});last.current=key;}
   else{if(!appleHome()||!webKey)throw Error('اعلان آیفون هنوز روی سرور فعال نیست');const reg=await navigator.serviceWorker.getRegistration(),sub=await reg?.pushManager?.getSubscription();if(!sub)throw Error('اعلان وب را دوباره فعال کنید');const owner=localStorage.getItem('moneybox-push-owner');if(owner&&owner!==workspace){await sub.unsubscribe();throw Error('برای دفتر جدید اعلان وب را دوباره فعال کنید')}if(last.current===key+sub.endpoint)return;await updateReminderPush(device(),{enabled:true,subscription:sub.toJSON(),alarms:await webAlarms(sub,alarms)});last.current=key+sub.endpoint;}
   if(live)setMessage('اعلان‌ها زمان‌بندی شدند');
  };
  queue.current=queue.current.catch(()=>{}).then(sync).catch(e=>{last.current='';if(live)setMessage(String(e?.message||e))});
  return()=>{live=false};
 },[book,workspace,pref.enabled,pref.lead,pref.details,unit,kind,focus,webKey]);
 async function disable(){setBusy(true);enabledRef.current=false;try{
  await queue.current.catch(()=>{});if(kind==='android')await plugin.sync({alarms:[]});else if(kind==='windows')await invoke('sync_reminder_notifications',{alarms:[]});else {await disableWeb();webSubscription.current=null;}
  last.current='';setPref(p=>({...p,enabled:false}));setMessage('');
 }catch(e:any){enabledRef.current=pref.enabled;setMessage(String(e?.message||e));throw e}finally{setBusy(false)}}
 async function enable(){setBusy(true);try{
  if(kind==='android'){const state=await plugin.requestPermission();if(!state.granted)throw Error('مجوز اعلان داده نشد');setExact(state.exact)}
  else if(kind==='web'){
   if(!appleHome())throw Error('ابتدا برنامه وب را به صفحه اصلی آیفون اضافه کنید');
   if(!webKey)throw Error('Web Push هنوز روی Cloudflare راه‌اندازی نشده است');
   const reg=webRegistration.current;if(!reg)throw Error('برنامه وب هنوز آماده دریافت اعلان نیست');
   let sub=webSubscription.current;if(sub&&localStorage.getItem('moneybox-push-owner')!==workspace){await sub.unsubscribe();webSubscription.current=null;throw Error('اشتراک قبلی حذف شد؛ یک بار دیگر اعلان را فعال کنید')}
   if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:appKey(webKey) as BufferSource});webSubscription.current=sub;
   try{await updateReminderPush(device(),{enabled:true,subscription:sub.toJSON(),alarms:await webAlarms(sub,await alarmsFor(book,workspace,pref,unit))});localStorage.setItem('moneybox-push-owner',workspace)}catch(e){await sub.unsubscribe();webSubscription.current=null;throw e}
  }else await invoke('sync_reminder_notifications',{alarms:await alarmsFor(book,workspace,pref,unit)});
  last.current='';enabledRef.current=true;setPref(p=>({...p,enabled:true}));setMessage('اعلان‌ها فعال شدند');
 }catch(e:any){setMessage(String(e?.message||e))}finally{setBusy(false)}}
 return {pref,busy,kind,exact,message,enable,disable,setLead:(lead:Pref['lead'])=>setPref(p=>({...p,lead})),setDetails:(details:boolean)=>setPref(p=>({...p,details})),requestExact:()=>plugin.requestExact().then(s=>setExact(s.exact)).catch(e=>setMessage(String(e?.message||e)))};
}
export function ReminderNotificationSettings({settings:s}:{settings:ReturnType<typeof useReminderNotifications>}){
 return <section className="panel reminder-notifications"><h2>اعلان‌ها</h2><div className="dashboard-setting-row"><span>اعلان یادآوری‌ها</span><button type="button" role="switch" aria-label="اعلان یادآوری‌ها" aria-checked={s.pref.enabled} disabled={s.busy} className="dashboard-section-switch" onClick={()=>{if(s.pref.enabled)void s.disable().catch(()=>{});else void s.enable()}}><span aria-hidden="true"/></button></div>{s.pref.enabled&&<label>زمان هشدار<AnchoredSelect aria-label="زمان هشدار" value={s.pref.lead} onChange={e=>s.setLead(e.target.value as Pref['lead'])}><option value="due">هنگام سررسید</option><option value="day">یک روز قبل و هنگام سررسید</option></AnchoredSelect></label>}{s.pref.enabled&&<><div className="dashboard-setting-row"><span>نمایش جزئیات یادآوری</span><button type="button" role="switch" aria-label="نمایش جزئیات یادآوری" aria-checked={s.pref.details} className="dashboard-section-switch" onClick={()=>s.setDetails(!s.pref.details)}><span aria-hidden="true"/></button></div><p className="subtle">در صورت فعال بودن، عنوان، شخص و مبلغ ممکن است روی صفحه قفل دیده شوند.</p></>}{s.kind==='android'&&s.pref.enabled&&!s.exact&&<><p className="subtle">بدون مجوز زمان‌بندی دقیق، اندروید ممکن است اعلان را با تأخیر نمایش دهد.</p><button className="ghost" onClick={()=>void s.requestExact()}>فعال‌سازی زمان‌بندی دقیق</button></>}{s.kind==='web'&&<p className="subtle">برای اعلان آیفون، برنامه باید روی صفحه اصلی نصب شده باشد و Web Push سرور فعال باشد.</p>}{s.message&&<p className="subtle" role="status">{s.message}</p>}</section>
}
