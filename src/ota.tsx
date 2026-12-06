import React,{useEffect,useState} from 'react';
import {invoke} from '@tauri-apps/api/core';
import {Capacitor,registerPlugin} from '@capacitor/core';
import {RefreshCw} from 'lucide-react';
const build=(import.meta as any).env.VITE_MONEYBOX_UI_BUILD||'dev';
import nativeConfig from '../src-tauri/tauri.conf.json';
export const uiVersion=(import.meta as any).env.VITE_MONEYBOX_UI_VERSION||nativeConfig.version;
type Status={state:string,version?:string,build?:string,pending?:string,nativeVersion?:string,nativeBuild?:string};
const plugin=registerPlugin<{healthy(a:{build:string}):Promise<void>;check():Promise<Status>;status():Promise<Status>}>('MoneyboxOta');
const native=()=>('__TAURI_INTERNALS__' in window?'windows':Capacitor.isNativePlatform()?'android':'web');
async function call(method:'healthy'|'check'|'status'):Promise<any>{
 if(native()==='windows')return invoke('native_update_'+method);
 if(native()==='android')return method==='healthy'?plugin.healthy({build}):plugin[method]();
 return {state:'web'};
}
let booted=false;
export function startOta(){
 if(booted||native()==='web')return;booted=true;
 if(native()==='windows'){void call('healthy').catch(()=>{});return;}
 void call('healthy').then(()=>{
  let last=Date.now();const check=()=>{if(Date.now()-last<30*60*1000)return;last=Date.now();void call('check').catch(()=>{})};
  window.addEventListener('focus',check);window.addEventListener('online',check);
  setInterval(()=>{if(native()==='windows'||document.visibilityState==='visible')check()},60*1000);
  return call('check');
 }).catch(()=>{});
}
export function UpdatePanel(){
 const platform=native();
 const [s,setS]=useState<Status>({state:platform==='web'?'web':'idle'}),[busy,setBusy]=useState(false);
 const status=async()=>{if(platform==='web'){try{const registration=await navigator.serviceWorker?.getRegistration();setS(old=>({state:registration?.waiting?'web-pending':registration?.installing?'checking':old.state==='current'?'current':'web'}))}catch{setS({state:'unavailable'})}return}await call('status').then(v=>setS(v&&typeof v.state==='string'?v:{state:'unavailable'})).catch(()=>setS({state:'unavailable'}))};
 useEffect(()=>{void status();const id=setInterval(status,15000);return()=>clearInterval(id)},[]);
 const check=async()=>{setBusy(true);try{if(platform==='web'){const registration=await navigator.serviceWorker?.getRegistration();await registration?.update();setS({state:registration?.waiting?'web-pending':registration?.installing?'checking':registration?'current':'unavailable'})}else{const v=await call('check');setS(v&&typeof v.state==='string'?v:{state:'unavailable'})}}catch{setS({state:'offline'})}finally{setBusy(false)}};
 const pendingVersion=platform==='windows'?s.pending?.split('+')[0]:undefined;
 const label:Record<string,string>={idle:'به‌روزرسانی در شروع برنامه و هر ۳۰ دقیقه خودکار بررسی می‌شود.',web:'به‌روزرسانی خودکار در مرورگر','web-pending':'نسخه جدید در اجرای بعدی',checking:'در حال بررسی به‌روزرسانی…',downloading:'در حال دریافت نسخه جدید…',ready:platform==='windows'?(pendingVersion?'نسخه '+pendingVersion+' برای اجرای بعدی آماده است.':'نسخه جدید برای اجرای بعدی آماده است.'):'نسخه جدید در اجرای بعدی',current:'شما از آخرین نسخه استفاده می‌کنید.',offline:'خطا در اتصال یا دریافت به‌روزرسانی',unconfigured:'به‌روزرسانی در دسترس نیست',incompatible:'نصب نسخه جدید لازم است',unavailable:'وضعیت به‌روزرسانی در دسترس نیست',rejected:'خطا در به‌روزرسانی'};
 const checking=busy||s.state==='checking'||s.state==='downloading';
 return <section className="panel ota-panel"><h2>به‌روزرسانی برنامه</h2><div className="update-summary"><div className="update-copy"><b>نسخه نصب‌شده <bdi dir="ltr">{uiVersion}</bdi></b><p className="subtle" role="status">{busy&&s.state!=='downloading'?'در حال بررسی به‌روزرسانی…':label[s.state]||label.unavailable}</p></div><button type="button" className="icon update-refresh" data-tone="utility" aria-label="بررسی به‌روزرسانی" title="بررسی به‌روزرسانی" disabled={checking} onClick={()=>void check()}><RefreshCw size={19} className={checking?'sync-spinning':''}/></button></div></section>
}
