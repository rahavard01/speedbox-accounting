import React,{useState} from 'react';
import {MAX_BACKUP} from './attachments.mjs';
import {restoreLocalBackupFile} from './storage.mjs';
import {PasswordRecoveryForm} from './PasswordRecoveryForm';
export function LocalBackupRestore({onDone}:{onDone:(name:string)=>void}){
 const [open,setOpen]=useState(false),[file,setFile]=useState<any>(null),[password,setPassword]=useState(''),[recover,setRecover]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const select=async(f?:File)=>{setFile(null);setPassword('');setRecover(false);setError('');if(!f)return;try{if(f.size>MAX_BACKUP)throw Error('حجم فایل پشتیبان بیش از سقف مجاز است');const x=JSON.parse(await f.text());if(x?.format!=='sba-encrypted-v1'||typeof x.name!=='string'||!/^[a-z0-9._-]{3,64}$/.test(x.name)||!x.payload)throw Error('فایل پشتیبان نامعتبر است');setFile(x)}catch(e:any){setError(e.message||'فایل نامعتبر است')}};
 const done=()=>{const name=file.name;setOpen(false);setFile(null);setPassword('');setRecover(false);onDone(name)};
 const restore=async()=>{if(busy||!file)return;setBusy(true);setError('');try{await restoreLocalBackupFile({file,password});done()}catch(e:any){setError(e.message||'بازیابی انجام نشد')}finally{setBusy(false)}};
 return <div className="signin-backup-restore"><button type="button" className="signin-mode" aria-expanded={open} disabled={busy} onClick={()=>{setOpen(v=>!v);setFile(null);setPassword('');setError('');setRecover(false)}}>بازیابی دفتر محلی از فایل پشتیبان</button>
 {open&&<div className="signin-recovery-help"><p>برای انتقال یک دفتر به دستگاه جدید، فایل رمزنگاری‌شده را انتخاب کنید. دفتر به صورت محلی ساخته می‌شود؛ هیچ حساب موجودی جایگزین نمی‌شود. رمز یا کد مربوط به زمان تهیه همین فایل لازم است.</p><label>فایل پشتیبان<input aria-label="فایل پشتیبان دفتر محلی" type="file" accept=".json,application/json" disabled={busy||recover} onChange={e=>void select(e.target.files?.[0])}/></label>
 {file&&<><p>نام دفتر: <b dir="ltr">{file.name}</b></p>{recover?<PasswordRecoveryForm mode="recover" name={file.name} restoreFile={file} onDone={done} onCancel={()=>setRecover(false)}/>:<><label>رمز فایل پشتیبان<input type="password" dir="ltr" aria-label="رمز فایل پشتیبان" value={password} onChange={e=>setPassword(e.target.value)} disabled={busy}/></label><button type="button" className="primary" disabled={busy||!password} onClick={restore}>{busy?'در حال بازیابی…':'بازیابی دفتر محلی'}</button>{file.credentials&&<button type="button" className="signin-mode" disabled={busy} onClick={()=>{setRecover(true);setPassword('')}}>بازیابی فایل با کد اضطراری</button>}</>}</>}
 {error&&<p role="alert" className="message bad">{error}</p>}</div>}
 </div>
}
