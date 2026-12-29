import { Flash } from './Flash';
import { PasswordField } from './PasswordField';
import React,{useRef,useState} from 'react';
import {Upload} from 'lucide-react';
import {MAX_BACKUP} from './attachments.mjs';
import {restoreLocalBackupFile} from './storage.mjs';
import {PasswordRecoveryForm} from './PasswordRecoveryForm';
export function LocalBackupRestore({onDone,onCancel}:{onDone:(name:string)=>void,onCancel:()=>void}){
 const input=useRef<HTMLInputElement>(null);
 const [file,setFile]=useState<any>(null),[filename,setFilename]=useState(''),[password,setPassword]=useState(''),[recover,setRecover]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const select=async(f?:File)=>{if(!f)return;setBusy(true);setFile(null);setFilename('');setPassword('');setRecover(false);setError('');try{if(f.size>MAX_BACKUP)throw Error('حجم فایل پشتیبان بیش از سقف مجاز است');const x=JSON.parse(await f.text());if(x?.format!=='sba-encrypted-v1'||typeof x.name!=='string'||!/^[a-z0-9._-]{3,64}$/.test(x.name)||!x.payload)throw Error('فایل پشتیبان نامعتبر است');setFile(x);setFilename(f.name)}catch(e:any){setError(e.message||'فایل نامعتبر است')}finally{setBusy(false)}};
 const done=()=>{const name=file.name;setFile(null);setPassword('');onDone(name)};
 const restore=async()=>{if(busy||!file)return;setBusy(true);setError('');try{await restoreLocalBackupFile({file,password});done()}catch(e:any){setError(e.message||'بازیابی انجام نشد')}finally{setBusy(false)}};
 return <div className="signin-task-form">
 <p className="subtle">برای بازیابی اطلاعات، فایل پشتیبان را انتخاب کنید.</p>
 {!recover&&<><input ref={input} hidden style={{display:'none'}} aria-label="فایل پشتیبان" type="file" accept=".json,application/json" disabled={busy} onChange={e=>{void select(e.target.files?.[0]);e.target.value=''}}/><button type="button" className="ghost backup-file-button" disabled={busy} onClick={()=>input.current?.click()}><Upload size={19}/> انتخاب فایل پشتیبان</button>{filename&&<div className="backup-filename" dir="auto">{filename}</div>}
 {file&&<><label className="signin-field">رمز فایل پشتیبان<PasswordField type="password" dir="ltr" autoComplete="current-password" aria-label="رمز فایل پشتیبان" value={password} onChange={e=>setPassword(e.target.value)} disabled={busy}/></label>{file.credentials&&<button type="button" className="signin-mode" disabled={busy} onClick={()=>{setRecover(true);setPassword('');setError('')}}>بازیابی با کد اضطراری</button>}</>}
 <div className="signin-task-actions"><button type="button" className="primary" disabled={busy||!file||!password} onClick={restore}>{busy?'در حال بررسی …':'بازیابی'}</button><button type="button" className="ghost" disabled={busy} onClick={onCancel}>بازگشت</button></div></>}
 {recover&&file&&<PasswordRecoveryForm mode="recover" name={file.name} restoreFile={file} onDone={done} onCancel={()=>setRecover(false)}/>}
 {error&&<Flash text={error}/>}</div>
}
