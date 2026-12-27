import {PersonalSecurity,BiometricControl,RemovePersonalLock} from './AccountAccess';
import {connection} from './storage.mjs';
import {AnchoredSelect} from './AnchoredSelect';
import React,{useEffect,useState} from 'react';
import {LockKeyhole,ShieldCheck,KeyRound} from 'lucide-react';
import {PasswordRecoveryForm} from './PasswordRecoveryForm';
import {recoveryStatus,refreshDeviceSession} from './storage.mjs';
import {securityPreferences,updateSecurityPreferences} from './security.mjs';
const delayOptions=[[0,'بلافاصله'],[30,'۳۰ ثانیه'],[60,'۱ دقیقه'],[300,'۵ دقیقه'],[900,'۱۵ دقیقه'],[-1,'هرگز']] as const;
export function SecurityPanel({name,onLock}:{name:string,onLock:()=>void}){
 const [prefs,setPrefs]=useState(()=>securityPreferences(name)),[error,setError]=useState(''),[action,setAction]=useState<'change'|'replace'|null>(null),[recovery,setRecovery]=useState(false);
 useEffect(()=>{let active=true;setPrefs(securityPreferences(name));recoveryStatus().then(v=>{if(active)setRecovery(v.enabled)}).catch(()=>{});return()=>{active=false}},[name]);
 const [saving,setSaving]=useState(false);
 const change=async(delay:number)=>{setSaving(true);try{setPrefs(updateSecurityPreferences(name,{delay}));await refreshDeviceSession();setError('')}catch(e:any){setPrefs(updateSecurityPreferences(name,{delay:0}));setError(e.message||'ذخیره تنظیمات ممکن نشد')}finally{setSaving(false)}};
 if(connection().automatic)return <PersonalSecurity onLock={onLock}/>;
 return <section className="panel security-panel"><div className="panel-title"><h2><ShieldCheck size={19}/> امنیت و ورود</h2></div>
 <div className="security-setting"><div><b>قفل خودکار پس از خروج از برنامه</b></div><AnchoredSelect aria-label="زمان قفل خودکار" disabled={saving} value={prefs.delay} onChange={e=>change(Number(e.target.value))}>{delayOptions.map(([value,label])=><option key={value} value={value}>{label}</option>)}</AnchoredSelect></div>
 <RemovePersonalLock/>
 <BiometricControl name={name}/>
 {connection().paused?<p>برای تغییر رمز یا کد بازیابی ابتدا همگام‌سازی را ادامه دهید.</p>:<><div className="security-action-group"><div className="security-setting"><div><b>تغییر رمز عبور</b></div><button type="button" className="ghost" onClick={()=>setAction(action==='change'?null:'change')}><KeyRound size={16}/> تغییر</button></div>{action==='change'&&<PasswordRecoveryForm key="change" mode="change" name={name} onDone={onLock} onCancel={()=>setAction(null)}/>}</div>
 <div className="security-action-group"><div className="security-setting"><div><b>کد بازیابی اضطراری</b><small>{recovery?'فعال است؛ کد جدید جایگزین کد قبلی می‌شود.':'فعال نشده؛ پیش از فراموشی رمز، کد بسازید.'}</small></div><button type="button" className="ghost" onClick={()=>setAction(action==='replace'?null:'replace')}>{recovery?'جایگزینی':'ایجاد کد'}</button></div>
 {action==='replace'&&<PasswordRecoveryForm key="replace" mode="replace" name={name} onDone={onLock} onCancel={()=>setAction(null)}/>}</div>
 </>}{error&&<p className="message bad" role="alert">{error}</p>}
 <button type="button" className="ghost" data-tone="neutral" onClick={onLock}><LockKeyhole size={17}/> قفل کردن برنامه</button>
 </section>
}
