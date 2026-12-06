import React,{useEffect,useState} from 'react';
import {invoke} from '@tauri-apps/api/core';
import {Capacitor,registerPlugin} from '@capacitor/core';
const build=(import.meta as any).env.VITE_MONEYBOX_UI_BUILD||'dev';
const uiVersion=(import.meta as any).env.VITE_MONEYBOX_UI_VERSION||'0.4.0';
type Status={state:string,version?:string,build?:string,pending?:string,nativeVersion?:string,nativeBuild?:string};
const plugin=registerPlugin<{healthy(a:{build:string}):Promise<void>;check():Promise<Status>;status():Promise<Status>}>('MoneyboxOta');
const native=()=>('__TAURI_INTERNALS__' in window?'windows':Capacitor.isNativePlatform()?'android':'web');
async function call(method:'healthy'|'check'|'status'):Promise<any>{
 if(native()==='windows')return method==='healthy'?undefined:invoke('native_update_'+method);
 if(native()==='android')return method==='healthy'?plugin.healthy({build}):plugin[method]();
 return {state:'web'};
}
let booted=false;
export function startOta(){
 if(booted||native()==='web')return;booted=true;
 void call('healthy').then(()=>{
  let last=Date.now();const check=()=>{if(Date.now()-last<30*60*1000)return;last=Date.now();void call('check').catch(()=>{})};
  window.addEventListener('focus',check);window.addEventListener('online',check);
  setInterval(()=>{if(document.visibilityState==='visible')check()},60*1000);
  return call('check');
 }).catch(()=>{});
}
export function UpdatePanel(){
 const platform=native();
 const [s,setS]=useState<Status>({state:platform==='web'?'web':'checking'}),[busy,setBusy]=useState(false);
 const status=async()=>{if(platform==='web'){const registration=await navigator.serviceWorker?.getRegistration();setS({state:registration?.waiting?'web-pending':'web'});return}await call('status').then(setS).catch(()=>setS({state:'unavailable'}))};
 useEffect(()=>{void status();const id=setInterval(status,15000);return()=>clearInterval(id)},[]);
 const check=async()=>{setBusy(true);try{if(platform==='web'){const registration=await navigator.serviceWorker?.getRegistration();await registration?.update();setS({state:registration?.waiting?'web-pending':'web'})}else setS(await call('check'))}catch{setS({state:'offline'})}finally{setBusy(false)}};
 const label:Record<string,string>={web:'','web-pending':'',checking:'',downloading:'در حال دریافت نسخه جدید…',ready:platform==='windows'?'نسخه جدید پس از بستن برنامه نصب می‌شود.':'نسخه جدید در اجرای بعدی',current:'',offline:'خطا در اتصال یا دریافت به‌روزرسانی',unconfigured:'به‌روزرسانی در دسترس نیست',incompatible:'نصب نسخه جدید لازم است',unavailable:'به‌روزرسانی در دسترس نیست',rejected:'خطا در به‌روزرسانی'};
 return <section className="panel ota-panel"><h2>به‌روزرسانی برنامه</h2><div className="report-row"><span>نسخه برنامه</span><b dir="ltr">{s.nativeVersion|| (platform==='web'?'Web':'نامشخص')}</b></div>{platform!=='windows'&&<div className="report-row"><span>نسخه رابط کاربری</span><b dir="ltr">{s.version||uiVersion}</b></div>}{label[s.state]&&<p className="subtle" role="status">{label[s.state]}</p>}<button className="ghost" data-tone="utility" disabled={busy||s.state==='downloading'} onClick={()=>void check()}>{busy?'در حال بررسی…':'بررسی به‌روزرسانی'}</button></section>
}
