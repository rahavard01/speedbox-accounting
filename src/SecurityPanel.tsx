import React,{useEffect,useState} from 'react';
import {LockKeyhole,ShieldCheck,KeyRound} from 'lucide-react';
import {PasswordRecoveryForm} from './PasswordRecoveryForm';
import {recoveryStatus} from './storage.mjs';
import {securityPreferences,updateSecurityPreferences} from './security.mjs';
const delayOptions=[[0,'بلافاصله'],[30,'۳۰ ثانیه'],[60,'۱ دقیقه'],[300,'۵ دقیقه'],[900,'۱۵ دقیقه'],[-1,'هرگز']] as const;
export function SecurityPanel({name,onLock}:{name:string,onLock:()=>void}){
 const [prefs,setPrefs]=useState(()=>securityPreferences(name)),[error,setError]=useState(''),[action,setAction]=useState<'change'|'replace'|null>(null),[recovery,setRecovery]=useState(false);
 useEffect(()=>{let active=true;setPrefs(securityPreferences(name));recoveryStatus().then(v=>{if(active)setRecovery(v.enabled)}).catch(()=>{});return()=>{active=false}},[name]);
 const change=(delay:number)=>{try{setPrefs(updateSecurityPreferences(name,{delay}));setError('')}catch(e:any){setError(e.message||'ذخیره تنظیمات ممکن نشد')}};
 return <section className="panel security-panel"><div className="panel-title"><h2><ShieldCheck size={19}/> امنیت و ورود</h2></div>
 <div className="security-setting"><div><b>قفل خودکار پس از خروج از برنامه</b><small>برای باز کردن قفل، رمز عبور اصلی را وارد کنید. اطلاعات ثبت‌نشده ممکن است پاک شوند. در حالت هرگز، بستن کامل برنامه همچنان نیازمند ورود مجدد است.</small></div><select aria-label="زمان قفل خودکار" value={prefs.delay} onChange={e=>change(Number(e.target.value))}>{delayOptions.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></div>
 <div className="security-setting"><div><b>تغییر رمز عبور</b><small>رمز جدید و کد بازیابی جدید</small></div><button type="button" className="ghost" onClick={()=>setAction(action==='change'?null:'change')}><KeyRound size={16}/> تغییر</button></div>
 <div className="security-setting"><div><b>کد بازیابی اضطراری</b><small>{recovery?'فعال؛ با ساخت کد جدید، کد قبلی نامعتبر می‌شود.':'فعال نشده؛ پیش از فراموشی رمز، کد بسازید.'}</small></div><button type="button" className="ghost" onClick={()=>setAction(action==='replace'?null:'replace')}>{recovery?'جایگزینی':'ایجاد کد'}</button></div>
 {action&&<PasswordRecoveryForm key={action} mode={action} name={name} onDone={onLock} onCancel={()=>setAction(null)}/>}
 {error&&<p className="message bad" role="alert">{error}</p>}
 <button type="button" className="ghost" data-tone="neutral" onClick={onLock}><LockKeyhole size={17}/> قفل کردن برنامه</button>
 </section>
}
