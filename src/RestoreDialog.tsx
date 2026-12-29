import React,{useState} from 'react';
import {AccessDialog} from './AccessDialog';
import {workspaceSync,restoreSnapshot} from './storage.mjs';
import {Flash} from './Flash';
export function RestoreDialog({source,account,close,id,apply}:{source:string;account:string;id:string|number;close:()=>void;apply?:(method:string)=>Promise<void>}){
 const [busy,B]=useState(false),[error,E]=useState('')
 const execute=async()=>{
  if(busy)return
  B(true);E('')
  try{
   if(apply)await apply(method)
   else await restoreSnapshot(source==='نسخه محلی'?'local':'cloud',id,method)
   location.reload()
  }catch(e:any){E(e.message);B(false)}
 }
 const [method,set]=useState('merge'),[confirm,C]=useState(false)
 const active=workspaceSync().active
 if(confirm)return <AccessDialog busy={busy} title="تأیید جایگزینی" description={active?'تغییرات جدیدتر این حساب از دست می‌روند. نتیجه در دستگاه‌های متصل هم اعمال می‌شود. نسخه‌ای از اطلاعات فعلی روی این دستگاه می‌ماند.':'تغییرات جدیدتر این حساب از دست می‌روند. نسخه‌ای از اطلاعات فعلی روی این دستگاه می‌ماند.'} close={()=>C(false)}>
 <p>اطلاعات حساب «{account}» با اطلاعات نسخه پشتیبان جایگزین شود؟</p>
 <div className="mb-access-actions"><button className="primary critical" disabled={busy} onClick={execute}>جایگزینی</button><button disabled={busy} onClick={()=>C(false)}>بازگشت</button></div>{error&&<Flash text={error}/>}</AccessDialog>
 return <AccessDialog busy={busy} title={'بازیابی '+source} description={'پیش از بازیابی، از اطلاعات فعلی حساب «'+account+'» روی همین دستگاه پشتیبان گرفته می‌شود.'} close={close}>
 <div className="restore-set" role="radiogroup" aria-label="روش بازیابی">{[['merge','ادغام','اطلاعات نسخه پشتیبان به اطلاعات فعلی حساب اضافه می‌شود.'],['replace','جایگزینی','حساب به زمان تهیه این نسخه برمی‌گردد. تغییرات بعد از آن باقی نمی‌مانند.']].map(([k,t,d])=><button type="button" role="radio" disabled={busy} aria-checked={method===k} aria-label={t} className="restore-method" key={k} onClick={()=>set(k)}><i/><span><b>{t}</b><small>{d}</small></span></button>)}</div>
 <div className="mb-access-actions"><button className="primary" disabled={busy} onClick={()=>method==='replace'?C(true):void execute()}>{method==='replace'?'ادامه':'ادغام اطلاعات'}</button><button disabled={busy} onClick={close}>انصراف</button></div>
 {error&&<Flash text={error}/>}</AccessDialog>
}
