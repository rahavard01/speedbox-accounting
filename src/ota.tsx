import { Flash } from './Flash';
import React,{useEffect,useState} from 'react';
import {invoke} from '@tauri-apps/api/core';
import {Capacitor,registerPlugin} from '@capacitor/core';
import {RefreshCw,DownloadCloud} from 'lucide-react';
import {createPortal} from 'react-dom';
const build=(import.meta as any).env.VITE_MONEYBOX_UI_BUILD||'dev';
import nativeConfig from '../src-tauri/tauri.conf.json';
export const uiVersion=(import.meta as any).env.VITE_MONEYBOX_UI_VERSION||nativeConfig.version;
type Status={state:string,version?:string,build?:string,pending?:string,nativeVersion?:string,nativeBuild?:string};
const plugin=registerPlugin<{openInstaller(args:{platform:string}):Promise<void>;healthy(a:{build:string}):Promise<void>;check():Promise<Status>;status():Promise<Status>}>('MoneyboxOta');
export const openAndroidInstallerLink = (platform:string) => plugin.openInstaller({platform});
const native=()=>('__TAURI_INTERNALS__' in window?'windows':Capacitor.isNativePlatform()?'android':'web');
async function call(method:'healthy'|'check'|'status'):Promise<any>{
 if(native()==='windows')return invoke('native_update_'+method);
 if(native()==='android')return method==='healthy'?plugin.healthy({build}):plugin[method]();
 return {state:'web'};
}
type ApkStatus={state:string;version:string;progress:number;permission?:boolean};
const apkPlugin=registerPlugin<{check():Promise<ApkStatus>;status():Promise<ApkStatus>;install():Promise<ApkStatus>}>('MoneyboxApkUpdate');
const isAndroid=()=>native()==='android';
let apkSnapshot:ApkStatus={state:'idle',version:'',progress:0};
const apkListeners=new Set<(s:ApkStatus)=>void>();
let apkLast=0,apkBusy=false,apkBooted=false,apkDismissed='';
function publishApk(s:ApkStatus){if(!s||typeof s.state!=='string')return;apkSnapshot=s;for(const listener of apkListeners)listener(s)}
async function checkApk(force=false){if(!isAndroid()||apkBusy||(!force&&Date.now()-apkLast<30*60*1000))return;apkBusy=true;apkLast=Date.now();try{publishApk(await apkPlugin.check())}catch{}finally{apkBusy=false}}
function startApk(){if(!isAndroid()||apkBooted)return;apkBooted=true;void checkApk(true);const check=()=>{if(document.visibilityState==='visible')void checkApk()};window.addEventListener('online',check);window.addEventListener('focus',check);document.addEventListener('visibilitychange',check);window.setInterval(check,60000);window.setInterval(()=>{if(document.visibilityState==='visible')void apkPlugin.status().then(publishApk).catch(()=>{})},2000)}
function useApk(){const [s,setS]=useState(apkSnapshot);useEffect(()=>{if(!isAndroid())return;apkListeners.add(setS);setS(apkSnapshot);return()=>{apkListeners.delete(setS)}},[]);return s}
async function installApk(){const s=await apkPlugin.install();publishApk(s);return s}
export function AndroidUpdatePrompt({allowed}:{allowed:boolean}){
 const s=useApk(),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[dismissed,setDismissed]=useState('');
 if(!isAndroid()||!allowed||s.state!=='ready'||!s.version||apkDismissed===s.version||dismissed===s.version)return null;
 const later=()=>{apkDismissed=s.version;setDismissed(s.version)};
 return createPortal(<div className="modal-backdrop apk-update-backdrop"><section className="modal apk-update-modal" role="dialog" aria-modal="true" aria-label="به‌روزرسانی برنامه"><DownloadCloud size={36} aria-hidden="true"/><h2>به‌روزرسانی برنامه</h2><p>نسخه <bdi dir="ltr">{s.version}</bdi> آماده نصب است.</p>{message&&<Flash text={message} tone="info"/>}<div className="modal-actions"><button className="ghost" type="button" disabled={busy} onClick={later}>بعداً</button><button className="primary" type="button" disabled={busy} onClick={async()=>{setBusy(true);setMessage('');try{const r=await installApk();if(r.permission)setMessage('پس از فعال کردن اجازه نصب، دوباره نصب به‌روزرسانی را بزنید.');else later()}catch{setMessage('نصب به‌روزرسانی انجام نشد. دوباره تلاش کنید.')}finally{setBusy(false)}}}>نصب به‌روزرسانی</button></div></section></div>,document.body)
}
let booted=false;
export function startOta(){
 if(booted||native()==='web')return;booted=true;
 startApk();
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
 const apk=useApk(),[installing,setInstalling]=useState(false),[installMessage,setInstallMessage]=useState('');
 const [s,setS]=useState<Status>({state:platform==='web'?'web':'idle'}),[busy,setBusy]=useState(false);
 const status=async()=>{if(platform==='web'){try{const registration=await navigator.serviceWorker?.getRegistration();setS(old=>({state:registration?.waiting?'web-pending':registration?.installing?'checking':old.state==='current'?'current':'web'}))}catch{setS({state:'unavailable'})}return}await call('status').then(v=>setS(v&&typeof v.state==='string'?v:{state:'unavailable'})).catch(()=>setS({state:'unavailable'}))};
 useEffect(()=>{void status();const id=setInterval(status,15000);return()=>clearInterval(id)},[]);
 const check=async()=>{if(platform==='android')void checkApk(true);setBusy(true);try{if(platform==='web'){const registration=await navigator.serviceWorker?.getRegistration();await registration?.update();setS({state:registration?.waiting?'web-pending':registration?.installing?'checking':registration?'current':'unavailable'})}else{const v=await call('check');setS(v&&typeof v.state==='string'?v:{state:'unavailable'})}}catch{setS({state:'offline'})}finally{setBusy(false)}};
 const pendingVersion=platform==='windows'?s.pending?.split('+')[0]:undefined;
 const label:Record<string,string>={idle:'به‌روزرسانی در شروع برنامه و هر ۳۰ دقیقه خودکار بررسی می‌شود.',web:'به‌روزرسانی خودکار در مرورگر','web-pending':'نسخه جدید در اجرای بعدی',checking:'در حال بررسی به‌روزرسانی …',downloading:'در حال دریافت نسخه جدید …',ready:platform==='windows'?(pendingVersion?'نسخه '+pendingVersion+' برای اجرای بعدی آماده است.':'نسخه جدید برای اجرای بعدی آماده است.'):'نسخه جدید در اجرای بعدی',current:'شما از آخرین نسخه استفاده می‌کنید.',offline:'خطا در اتصال یا دریافت به‌روزرسانی',unconfigured:'به‌روزرسانی در دسترس نیست',incompatible:'نصب نسخه جدید لازم است',unavailable:'وضعیت به‌روزرسانی در دسترس نیست',rejected:'خطا در به‌روزرسانی'};
 const checking=busy||s.state==='checking'||s.state==='downloading';
 return <section className="panel ota-panel"><h2>به‌روزرسانی برنامه</h2><div className="update-summary"><div className="update-copy"><b>نسخه نصب‌شده <bdi dir="ltr">{uiVersion}</bdi></b><p className="subtle" role="status">{platform==='android'&&apk.state==='ready'?'نسخه '+apk.version+' آماده نصب است.':platform==='android'&&apk.state==='downloading'?'در حال دریافت نسخه جدید … '+apk.progress+'٪':busy&&s.state!=='downloading'?'در حال بررسی به‌روزرسانی …':label[s.state]||label.unavailable}</p></div><button type="button" className="icon update-refresh" data-tone="utility" aria-label="بررسی به‌روزرسانی" title="بررسی به‌روزرسانی" disabled={checking} onClick={()=>void check()}><RefreshCw size={19} className={checking?'sync-spinning':''}/></button></div>{platform==='android'&&apk.state==='ready'&&<button type="button" className="primary apk-install-action" disabled={installing} onClick={async()=>{setInstalling(true);setInstallMessage('');try{const r=await installApk();apkDismissed=apk.version;if(r.permission)setInstallMessage('پس از فعال کردن اجازه نصب، دوباره نصب به‌روزرسانی را بزنید.')}catch{setInstallMessage('نصب به‌روزرسانی انجام نشد. دوباره تلاش کنید.')}finally{setInstalling(false)}}}>نصب به‌روزرسانی</button>}{installMessage&&<Flash text={installMessage} tone="info"/>}</section>
}
