import React,{useState} from 'react';
import {RefreshCw,Cloud,LogIn} from 'lucide-react';
import {AccessDialog} from './AccessDialog';
import {PasswordField} from './PasswordField';
import {CloudCode} from './CloudCode';
import {RegistrationCheck} from './RegistrationCheck';
import {workspaceSync,connectWorkspace,workspaceAction,updateWorkspaceSecret,acknowledgeRemoval} from './storage.mjs'
import {recoveryCode} from './credentials.mjs'
import {localTimestampText} from './calendar.mjs'
import {Flash} from './Flash'
export function WorkspaceSync({url}:{url:string}){
 const [info,I]=useState(workspaceSync),[mode,M]=useState(''),[user,U]=useState(''),[pass,P]=useState(''),[repeat,R]=useState(''),[token,T]=useState(''),[saved,S]=useState(false),[code,C]=useState(''),[error,E]=useState(''),[confirmText,CT]=useState('');
 const [busy,B]=useState(false),[attempt,A]=useState(0);
 React.useEffect(()=>{
  const update=()=>{const state=workspaceSync();I(state);if(state.removed)M('removed')}
  update();window.addEventListener('mb-collection',update)
  return()=>window.removeEventListener('mb-collection',update)
 },[])
 const run=async(fn:()=>Promise<any>,dest='')=>{
  if(busy)return
  B(true);E('')
  try{await fn();choose(workspaceSync().removed?'removed':dest);if(mode==='recover')U(user)}
  catch(e:any){E(e.message);if(mode==='create'){T('');A(x=>x+1)}}
  finally{B(false)}
 }
 const choose=(x:string)=>{M(x);E('');P('');R('');T('');S(false);C('');CT('');if(x==='login'||x==='create')U('')};
 const close=()=>{if(busy)return;if(mode==='removed')void acknowledgeRemoval();choose(['create','login','recover'].includes(mode)?'choice': ['delete','change','replace','disconnect'].includes(mode)?'manage':'')};
 const create=mode==='create';
 const submit=()=>{
  if(!user.trim()||pass.length<(create?8:4))return
  if(create&&repeat!==pass){E('رمز عبور و تکرار آن یکسان نیستند.');return}
  if(create&&!code){C(recoveryCode());return}
  if(!create||saved&&token)void run(()=>connectWorkspace({name:user,password:pass,url,create,code,verification:token}))
 }
 const rotate=()=>{
  if(!code){C(recoveryCode());return}
  if(saved)void run(()=>updateWorkspaceSecret({mode,name:user,url,secret:pass,password:repeat,code}),mode==='recover'?'login':'manage')
 }
  const notes:Record<string,string>={
  choice:'روی دستگاه اصلی حساب کاربری بسازید. در دستگاه‌های دیگر با همان نام کاربری و رمز عبور وارد شوید.',
  create:'همه حساب‌های مالی این دستگاه و اطلاعاتشان به‌صورت رمزگذاری‌شده در فضای ابری ذخیره می‌شوند.',
  login:'با ورود، حساب‌های مالی و اطلاعات ذخیره‌شده در فضای ابری جایگزین اطلاعات مالی این دستگاه می‌شوند. برنامه ابتدا از اطلاعات فعلی روی همین دستگاه پشتیبان می‌گیرد.',
  change:'برای ورود در دستگاه‌های دیگر هم از رمز جدید استفاده کنید.',
  replace:'با دریافت کد جدید، کد قبلی دیگر قابل استفاده نیست.',
  recover:'کد بازیابی حساب کاربری را وارد کنید و رمز جدیدی بسازید.',
  pause:'حساب کاربری شما متصل می‌ماند. تا زمان ادامه، تغییرات فقط روی همین دستگاه ذخیره می‌شوند.',
  disconnect:'همگام‌سازی این دستگاه متوقف می‌شود. اطلاعات مالی روی دستگاه باقی می‌ماند و برای همگام‌سازی دوباره باید وارد شوید.',
  delete:'همه حساب‌های مالی، پیوست‌ها و نسخه‌های پشتیبان از فضای ابری برای همیشه حذف می‌شوند. اطلاعات ذخیره‌شده روی دستگاه‌ها باقی می‌ماند.',
  removed:'حساب کاربری در دستگاه دیگری حذف شده است. اطلاعات مالی ذخیره‌شده روی این دستگاه همچنان در دسترس است.'
 };
 const titles:Record<string,string>={removed:'حساب کاربری حذف شد',choice:'همگام‌سازی بین دستگاه‌ها',create:'ایجاد حساب کاربری',login:'ورود به حساب کاربری',manage:'مدیریت حساب کاربری',pause:'توقف همگام‌سازی',resume:'ادامه همگام‌سازی',delete:'حذف حساب کاربری',change:'تغییر رمز عبور حساب کاربری',replace:'کد بازیابی حساب کاربری',disconnect:'خروج از حساب کاربری',recover:'بازیابی رمز عبور حساب کاربری'};
 return <>
  <div className="access-link workspace-sync-row"><RefreshCw size={19}/><b>همگام‌سازی بین دستگاه‌ها</b><button type="button" className="dashboard-section-switch" role="switch" aria-label="همگام‌سازی بین دستگاه‌ها" aria-checked={info.active} disabled={busy} onClick={()=>choose(info.active?'pause':info.paused?'resume':'choice')}><span/></button></div>
  {info.username&&<div className="access-body workspace-sync-body"><section className="mb-box mb-sync">
   <div className="mb-row workspace-cloud-id"><b>نام کاربری</b><span dir="ltr">{info.username}</span></div>
   <div className="mb-access-actions">{info.active&&<button className="primary" disabled={busy} onClick={()=>run(()=>workspaceAction('sync'))}><RefreshCw size={16}/>همگام‌سازی</button>}<button onClick={()=>choose('manage')}>مدیریت حساب کاربری</button></div>
   {info.active&&info.last?<p className="subtle sync-last">آخرین همگام‌سازی <bdi dir="ltr">{localTimestampText(info.last)}</bdi></p>:<p className="subtle">{info.active?"برای تکمیل ارسال پیوست‌ها دوباره همگام کنید.":"همگام‌سازی روی این دستگاه متوقف شده است."}</p>}
  </section></div>}
  {!mode&&error&&<Flash text={error}/>}
  {mode&&<AccessDialog title={code?'ذخیره کد بازیابی':titles[mode]} description={code?'اگر رمز حساب کاربری را فراموش کنید، برای بازیابی آن به این کد نیاز دارید. کد را در جای امنی نگه دارید.':notes[mode]} key={mode} close={close} busy={busy}>
   {mode==='removed'&&<button className="primary" onClick={close}>متوجه شدم</button>}
   {mode==='choice'&&<><div className="mb-form workspace-choices"><button className="primary" onClick={()=>choose('login')}><LogIn size={18}/> ورود به حساب کاربری</button><button onClick={()=>choose('create')}><Cloud size={18}/> ایجاد حساب کاربری</button></div></>}
   {(create||mode==='login')&&<form className="mb-form" onSubmit={e=>{e.preventDefault();void submit()}}>
    <div className="credentials-fields" hidden={!!code}><label>نام کاربری<input dir="ltr" value={user} onChange={e=>U(e.target.value)} name="username" autoComplete="username" required/></label>
    <label>رمز عبور<PasswordField value={pass} onChange={e=>P(e.target.value)} name="password" autoComplete={create?'new-password':'current-password'} required/></label>
    {create&&<label>تکرار رمز عبور<PasswordField value={repeat} onChange={e=>R(e.target.value)} name="confirm-password" autoComplete="new-password" required/></label>}
    </div>
    {code&&<CloudCode code={code} saved={saved} onSaved={S}/>}
    {create&&<RegistrationCheck key={attempt} url={url} onToken={T}/>}
    <button className="primary" disabled={busy||!user.trim()||pass.length<(create?8:4)||(create&&(!token||!!code&&!saved))}>{create?(code?'ایجاد حساب و همگام‌سازی':'ادامه'):'ورود'}</button>
    <button type="button" disabled={busy} onClick={()=>{if(code){C('');S(false)}else close()}}>بازگشت</button>
    {!create&&<button type="button" className="text-action" disabled={busy} onClick={()=>choose('recover')}>رمز عبور را فراموش کرده‌ام</button>}
   </form>}
   {mode==='manage'&&<><div className="mb-row workspace-cloud-id"><b>نام کاربری</b><span dir="ltr">{info.username}</span></div><button onClick={()=>choose('change')}>تغییر رمز عبور حساب کاربری</button><button onClick={()=>choose('replace')}>کد بازیابی حساب کاربری</button><button onClick={()=>choose('disconnect')}>خروج از حساب کاربری</button><button data-tone="danger" onClick={()=>choose('delete')}>حذف حساب کاربری</button></>}
   {(mode==='pause'||mode==='resume'||mode==='disconnect')&&<><p>{mode==='pause'?'همگام‌سازی روی این دستگاه متوقف شود؟':mode==='resume'?'همگام‌سازی روی این دستگاه از سر گرفته شود؟':'از حساب کاربری «'+info.username+'» در این دستگاه خارج می‌شوید؟'}</p><div className="mb-access-actions"><button className="primary" disabled={busy} onClick={()=>run(()=>workspaceAction(mode))}>{mode==='pause'?'توقف':mode==='resume'?'ادامه':'خروج'}</button><button onClick={close}>انصراف</button></div></>}
   {mode==='delete'&&<><div className="mb-row"><b>نام کاربری</b><bdi dir="ltr">{info.username}</bdi></div><label>رمز عبور حساب کاربری<PasswordField value={pass} onChange={e=>P(e.target.value)}/></label><label>برای تأیید، عبارت «حذف» را بنویسید<input value={confirmText} onChange={e=>CT(e.target.value)}/></label><div className="mb-access-actions"><button data-tone="danger" disabled={busy||!pass||confirmText!=='حذف'} onClick={()=>run(()=>workspaceAction('delete',pass))}>حذف حساب کاربری</button><button onClick={close}>انصراف</button></div></>}
   {['change','recover','replace'].includes(mode)&&<form className="mb-form" onSubmit={e=>{e.preventDefault();rotate()}}>
    {mode==='recover'?<label>نام کاربری<input dir="ltr" name="username" autoComplete="username" readOnly={!!code} value={user} onChange={e=>U(e.target.value)} required/></label>:<input type="hidden" name="username" autoComplete="username" value={info.username}/>}
    <div className="credentials-fields" hidden={!!code}>
     <label>{mode==='recover'?'کد بازیابی حساب کاربری':mode==='replace'?'رمز عبور حساب کاربری':'رمز عبور فعلی'}<PasswordField name="current" value={pass} onChange={e=>P(e.target.value)} autoComplete={mode==='recover'?'off':'current-password'} required/></label>
     {mode!=='replace'&&<><label>رمز عبور جدید<PasswordField name="new" value={repeat} onChange={e=>R(e.target.value)} autoComplete="new-password" required/></label><label>تکرار رمز عبور جدید<PasswordField name="confirm" value={confirmText} onChange={e=>CT(e.target.value)} autoComplete="new-password" required/></label></>}
    </div>
    {code&&<CloudCode code={code} saved={saved} onSaved={S}/>}
    <button className="primary" disabled={busy||!pass||!!code&&!saved||mode!=='replace'&&(repeat.length<8||repeat!==confirmText)}>{code?'ذخیره':'دریافت کد جدید'}</button>
    <button type="button" disabled={busy} onClick={()=>{if(code){C('');S(false);E('')}else close()}}>بازگشت</button>
   </form>}
   {error&&<Flash text={error}/>}
  </AccessDialog>}
 </>
}
