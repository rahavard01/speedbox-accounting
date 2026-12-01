import React,{useEffect,useState} from 'react';
import {LockKeyhole,ShieldCheck} from 'lucide-react';
import {confirmSecurityPassword,beginQuickUnlock,enableQuickUnlock,disableQuickUnlock,quickUnlockRecord} from './storage.mjs';
import {deviceUnlockSupported,securityPreferences,updateSecurityPreferences} from './security.mjs';
const delayOptions=[[0,'بلافاصله'],[30,'۳۰ ثانیه'],[60,'۱ دقیقه'],[300,'۵ دقیقه'],[900,'۱۵ دقیقه']] as const;
export function SecurityPanel({name,onLock}:{name:string,onLock:()=>void}){
 const [prefs,setPrefs]=useState(()=>securityPreferences(name)),[enabled,setEnabled]=useState(false),[ready,setReady]=useState(false),[password,setPassword]=useState(''),[verified,setVerified]=useState(false),[editing,setEditing]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState(''),[pending,setPending]=useState<any>(null);
 useEffect(()=>{let mounted=true;setPrefs(securityPreferences(name));quickUnlockRecord(name).then(r=>{if(mounted){setEnabled(!!r);setReady(true)}}).catch(e=>{if(mounted)setError(e.message)});return()=>{mounted=false}},[name]);
 const [supported,setSupported]=useState(false);useEffect(()=>{let active=true;deviceUnlockSupported().then(v=>{if(active)setSupported(v)}).catch(()=>{});return()=>{active=false}},[]);
 const change=(next:{delay:number,hidePreview:boolean})=>{try{setPrefs(updateSecurityPreferences(name,next));setError('')}catch(e:any){setError(e.message||'ذخیره تنظیمات ممکن نشد')}};
 const cancel=()=>{pending?.secret?.fill(0);setPending(null);setEditing(false);setVerified(false);setPassword('');setError('')};
 const verify=async(e:React.FormEvent)=>{e.preventDefault();if(busy)return;setBusy(true);setError('');try{if(enabled){await disableQuickUnlock(password);setEnabled(false);cancel();setMessage('ورود سریع غیرفعال شد.')}else{await confirmSecurityPassword(password);setVerified(true)}}catch(e:any){setError(e.message||'رمز اصلی را بررسی کنید')}finally{setBusy(false)}};
 const activate=async()=>{if(busy)return;setBusy(true);setError('');try{const credential=pending||await beginQuickUnlock();if(!credential.secret&&!pending){setPending(credential);return}await enableQuickUnlock(password,credential);setEnabled(true);cancel();setMessage('ورود سریع امن فعال شد.')}catch(e:any){pending?.secret?.fill(0);setPending(null);setError(e.message||'تأیید هویت انجام نشد');setVerified(false);setPassword('')}finally{setBusy(false)}};
 return <section className="panel security-panel"><div className="panel-title"><h2><ShieldCheck size={19}/> امنیت و ورود</h2></div>
 <p className="subtle">نام کاربری به خاطر سپرده می‌شود؛ برای باز کردن قفل، رمز اصلی کافی است.</p>
 <div className="security-setting"><div><b>ورود سریع با تأیید هویت دستگاه</b><small>Face ID، اثر انگشت، Windows Hello یا رمز قفل دستگاه، در صورت پشتیبانی امن</small></div><button type="button" className="ghost" data-tone="utility" disabled={!ready||busy||(!enabled&&!supported)} onClick={()=>{setEditing(true);setPassword('');setVerified(false);setMessage('');setError('')}}>{enabled?'غیرفعال‌سازی':'فعال‌سازی'}</button></div>
 {!supported&&!enabled&&<p className="subtle">این محیط از ورود سریع امن پشتیبانی نمی‌کند. رمز اصلی همچنان قابل استفاده است.</p>}
 {editing&&<div className="security-confirm">{verified?<><p>رمز اصلی تأیید شد. برای ثبت کلید عبور، هویت خود را با دستگاه تأیید کنید.</p><button type="button" className="primary" disabled={busy} onClick={activate}>{pending?'تکمیل فعال‌سازی کلید عبور':'تأیید هویت دستگاه'}</button></>:<form onSubmit={verify}><label>رمز عبور اصلی<input type="password" autoComplete="current-password" aria-label="رمز عبور اصلی" value={password} onChange={e=>setPassword(e.target.value)} required disabled={busy}/></label><button className="primary" disabled={busy}>{enabled?'تأیید و غیرفعال‌سازی':'تأیید رمز اصلی'}</button></form>}<button type="button" className="ghost" disabled={busy} onClick={cancel}>انصراف</button></div>}
 {error&&<p className="message bad" role="alert">{error}</p>}{message&&<p className="message good" role="status">{message}</p>}
 <div className="security-setting"><div><b>قفل خودکار پس از خروج از برنامه</b><small>با رفتن به پس‌زمینه؛ اطلاعات ثبت‌نشده ممکن است پاک شوند.</small></div><select aria-label="زمان قفل خودکار" value={prefs.delay} onChange={e=>change({...prefs,delay:Number(e.target.value)})}>{delayOptions.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></div>
 <label className="security-preview"><input type="checkbox" checked={prefs.hidePreview} onChange={e=>change({...prefs,hidePreview:e.target.checked})}/> پوشاندن اطلاعات در پیش‌نمایش (تا حد پشتیبانی دستگاه)</label>
 <button type="button" className="ghost" data-tone="neutral" onClick={onLock}><LockKeyhole size={17}/> قفل کردن برنامه</button>
 </section>
}
