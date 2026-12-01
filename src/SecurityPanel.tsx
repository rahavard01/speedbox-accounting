import React,{useEffect,useState} from 'react';
import {LockKeyhole,ShieldCheck} from 'lucide-react';
import {securityPreferences,updateSecurityPreferences} from './security.mjs';
const delayOptions=[[0,'بلافاصله'],[30,'۳۰ ثانیه'],[60,'۱ دقیقه'],[300,'۵ دقیقه'],[900,'۱۵ دقیقه'],[-1,'هرگز']] as const;
export function SecurityPanel({name,onLock}:{name:string,onLock:()=>void}){
 const [prefs,setPrefs]=useState(()=>securityPreferences(name)),[error,setError]=useState('');
 useEffect(()=>{setPrefs(securityPreferences(name))},[name]);
 const change=(delay:number)=>{try{setPrefs(updateSecurityPreferences(name,{delay}));setError('')}catch(e:any){setError(e.message||'ذخیره تنظیمات ممکن نشد')}};
 return <section className="panel security-panel"><div className="panel-title"><h2><ShieldCheck size={19}/> امنیت و ورود</h2></div>
 <div className="security-setting"><div><b>قفل خودکار پس از خروج از برنامه</b><small>برای باز کردن قفل، رمز عبور اصلی را وارد کنید. اطلاعات ثبت‌نشده ممکن است پاک شوند. در حالت هرگز، بستن کامل برنامه همچنان نیازمند ورود مجدد است.</small></div><select aria-label="زمان قفل خودکار" value={prefs.delay} onChange={e=>change(Number(e.target.value))}>{delayOptions.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></div>
 {error&&<p className="message bad" role="alert">{error}</p>}
 <button type="button" className="ghost" data-tone="neutral" onClick={onLock}><LockKeyhole size={17}/> قفل کردن برنامه</button>
 </section>
}
