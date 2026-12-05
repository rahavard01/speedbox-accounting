import React,{useEffect,useState} from 'react';
import {invoke} from '@tauri-apps/api/core';
import {Capacitor,registerPlugin} from '@capacitor/core';
const build=(import.meta as any).env.VITE_MONEYBOX_UI_BUILD||'dev';
const uiVersion=(import.meta as any).env.VITE_MONEYBOX_UI_VERSION||'0.4.0';
type Status={state:string,version?:string,build?:string,pending?:string,nativeVersion?:string};
const plugin=registerPlugin<{healthy(a:{build:string}):Promise<void>;check():Promise<Status>;status():Promise<Status>}>('MoneyboxOta');
const native=()=>('__TAURI_INTERNALS__' in window?'windows':Capacitor.isNativePlatform()?'android':'web');
async function call(method:'healthy'|'check'|'status'):Promise<any>{if(native()==='windows')return invoke('ota_'+method,method==='healthy'?{build}:{});if(native()==='android')return method==='healthy'?plugin.healthy({build}):plugin[method]();return {state:'web'}}
let booted=false;
export function startOta(){if(booted||native()==='web')return;booted=true;void call('healthy').then(()=>{let last=Date.now();const check=()=>{if(Date.now()-last<30*60*1000)return;last=Date.now();void call('check').catch(()=>{})};window.addEventListener('focus',check);window.addEventListener('online',check);setInterval(()=>{if(document.visibilityState==='visible')check()},60*1000);return call('check')}).catch(()=>{});}
export function UpdatePanel(){
 const [s,setS]=useState<Status>({state:native()==='web'?'web':'checking'}),[busy,setBusy]=useState(false);
 const status=async()=>{if(native()==='web'){const registration=await navigator.serviceWorker?.getRegistration();setS({state:registration?.waiting?'web-pending':'web'});return}await call('status').then(setS).catch(()=>setS({state:'unavailable'}))};
 useEffect(()=>{void status();const id=setInterval(status,15000);return()=>clearInterval(id)},[]);
 const check=async()=>{setBusy(true);try{if(native()==='web'){const registration=await navigator.serviceWorker?.getRegistration();await registration?.update();setS({state:registration?.waiting?'web-pending':'web'})}else setS(await call('check'))}catch{setS({state:'offline'})}finally{setBusy(false)}};
 const label:Record<string,string>={web:'به‌روزرسانی خودکار وب فعال است','web-pending':'نسخه جدید در اجرای بعدی آماده است',checking:'در حال بررسی',ready:'نسخه جدید در اجرای بعدی فعال می‌شود',current:'نسخه فعلی آماده استفاده است',offline:'ارتباط برقرار نشد؛ نسخه فعلی محفوظ است',unconfigured:'کلید انتشار در نصب‌کننده تنظیم نشده است',incompatible:'این نسخه نیاز به نصب‌کننده جدید دارد',unavailable:'نسخه نصب‌شده از آپدیت داخلی پشتیبانی نمی‌کند',rejected:'بسته جدید تأیید نشد؛ نسخه فعلی محفوظ است'};
 return <section className="panel ota-panel"><h2>به‌روزرسانی برنامه</h2><div className="report-row"><span>نسخه برنامه</span><b dir="ltr">{s.nativeVersion|| (native()==='web'?'Web':'نامشخص')}</b></div><div className="report-row"><span>نسخه رابط کاربری</span><b dir="ltr">{s.version||uiVersion} · {build.split('-')[0].slice(0,7)}</b></div><p className="subtle" role="status">{label[s.state]||label.current}</p><button className="ghost" data-tone="utility" disabled={busy} onClick={()=>void check()}>{busy?'در حال بررسی…':'بررسی به‌روزرسانی'}</button></section>
}
