import React,{useState} from 'react';
import {Copy,Download} from 'lucide-react';
import {recoveryCode,validateNewPassword,validRecoveryCode} from './credentials.mjs';
import {changePassword,recoverPassword,restoreLocalBackupFile} from './storage.mjs';
import {saveFile} from './files';
export function PasswordRecoveryForm({mode,name,url='',restoreFile,onDone,onCancel}:{mode:'change'|'replace'|'recover',name:string,url?:string,restoreFile?:any,onDone:()=>void,onCancel:()=>void}){
 const [old,setOld]=useState(''),[next,setNext]=useState(''),[confirm,setConfirm]=useState(''),[code,setCode]=useState(''),[saved,setSaved]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const prepare=()=>{setError('');setNotice('');try{if(mode==='recover'&&!validRecoveryCode(old))throw Error('کد بازیابی ۲۴ کاراکتری را وارد کنید.');if(mode!=='recover'&&!old)throw Error('رمز فعلی را وارد کنید.');const password=mode==='replace'?old:next;validateNewPassword(password);if(mode!=='replace'&&password!==confirm)throw Error('رمز جدید و تکرار آن یکسان نیستند.');setCode(recoveryCode());setSaved(false)}catch(e:any){setError(e.message)}};
 const finish=async()=>{if(busy||!saved||!code)return;setBusy(true);setError('');try{if(mode==='recover'&&restoreFile)await restoreLocalBackupFile({file:restoreFile,code:old,newPassword:next,newCode:code});else if(mode==='recover')await recoverPassword({name,url,code:old,newPassword:next,newCode:code});else await changePassword({currentPassword:old,newPassword:mode==='replace'?old:next,newCode:code});setOld('');setNext('');setConfirm('');setCode('');onDone()}catch(e:any){setError(e.message||'عملیات انجام نشد')}finally{setBusy(false)}};
 return <div className="password-recovery-form">
 <b>{mode==='recover'?'تعیین رمز جدید با کد بازیابی':mode==='replace'?'ایجاد یا جایگزینی کد بازیابی':'تغییر رمز عبور'}</b>
 {!code?<><label>{mode==='recover'?'کد بازیابی فعلی':'رمز عبور فعلی'}<input type={mode==='recover'?'text':'password'} dir="ltr" autoComplete={mode==='recover'?'off':'current-password'} autoCapitalize="none" spellCheck={false} aria-label={mode==='recover'?'کد بازیابی فعلی':'رمز عبور فعلی'} value={old} onChange={e=>setOld(e.target.value)}/></label>
 {mode!=='replace'&&<><label>رمز عبور جدید<input type="password" dir="ltr" autoComplete="new-password" aria-label="رمز عبور جدید" value={next} onChange={e=>setNext(e.target.value)}/></label><label>تکرار رمز جدید<input type="password" dir="ltr" autoComplete="new-password" aria-label="تکرار رمز جدید" value={confirm} onChange={e=>setConfirm(e.target.value)}/></label></>}
 <p className="subtle">برای فعال‌سازی بازیابی، رمز باید حداقل ۱۴ کاراکتر باشد. در صورت کوتاه بودن رمز قبلی، ابتدا رمز را تغییر دهید. برای حساب ابری، اینترنت و نسخه جدید سرویس لازم است.</p>
 <button type="button" className="primary" onClick={prepare}>ایجاد کد بازیابی جدید</button></>:<>
 <p>کد جدید را پیش از ثبت، خارج از برنامه در جای امن نگه دارید. با تأیید نهایی، کد قبلی نامعتبر می‌شود. در صورت فراموشی رمز و گم شدن کد، بازیابی تضمین‌شده نیست.</p>
 <div className="recovery-code" dir="ltr" data-testid="new-recovery-code">{code}</div>
 <div className="actions"><button type="button" className="ghost" disabled={busy} onClick={async()=>{try{await navigator.clipboard.writeText(code);setNotice('کد کپی شد.')}catch{setError('کپی خودکار ممکن نیست؛ کد را انتخاب و کپی کنید.')}}}><Copy size={16}/> کپی کد</button><button type="button" className="ghost" disabled={busy} onClick={async()=>{try{if(await saveFile('moneybox-recovery.txt',new TextEncoder().encode('MONEYBOX\nAccount: '+name+'\nRecovery code: '+code+'\nKeep this file private.\n'),'text/plain'))setNotice('خروجی کد آماده شد.')}catch(e:any){setError(e.message)}}}><Download size={16}/> ذخیره کد</button></div>
 <label className="recovery-saved"><input type="checkbox" checked={saved} disabled={busy} onChange={e=>setSaved(e.target.checked)}/> کد جدید را در جای امن ذخیره کردم.</label>
 <button type="button" className="primary" disabled={!saved||busy} onClick={finish}>{busy?'در حال ثبت امن…':'ثبت نهایی'}</button>
 </>}
 {error&&<p role="alert" className="message bad">{error}</p>}{notice&&<p role="status" className="message good">{notice}</p>}
 <button type="button" className="ghost" disabled={busy} onClick={onCancel}>انصراف</button>
 </div>
}
