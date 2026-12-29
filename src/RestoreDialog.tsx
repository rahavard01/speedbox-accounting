import React,{useState} from 'react';
import {AccessDialog} from './AccessDialog';
import {workspaceSync,restoreSnapshot} from './storage.mjs';
import {Flash} from './Flash';
export function RestoreDialog({source,account,close,id,apply,names}:{source:string;account?:string;names?:string[];id:string|number;close:()=>void;apply?:(method:string)=>Promise<void>}){
 const [busy,B]=useState(false),[error,E]=useState('')
 const execute=async()=>{
  if(busy)return
  B(true);E('')
  try{
   if(apply)await apply(method)
   else await restoreSnapshot(source==='نسخه محلی'?'local':names?'collection':'cloud',id,method)
   location.reload()
  }catch(e:any){E(e.message);B(false)}
 }
 const [method,set]=useState('merge'),[confirm,C]=useState(false)
 if(confirm)return <AccessDialog busy={busy} title="تأیید جایگزینی" close={()=>C(false)}>
 <p>{names?'همه حساب‌های مالی این دستگاه و اطلاعاتشان با نسخه پشتیبان جایگزین شوند؟':`اطلاعات حساب «${account}» با نسخه پشتیبان جایگزین شود؟`}</p>
 <div className="mb-access-actions"><button className="primary critical" disabled={busy} onClick={execute}>جایگزینی</button><button disabled={busy} onClick={()=>C(false)}>بازگشت</button></div>{error&&<Flash text={error}/>}</AccessDialog>
 const choices=names?[
  ['merge','ادغام','اطلاعات حساب‌های مشترک ادغام می‌شود. حساب‌های جدید اضافه می‌شوند و حساب‌های فعلی باقی می‌مانند.'],
  ['replace','جایگزینی','همه حساب‌های مالی و اطلاعات فعلی با اطلاعات نسخه پشتیبان جایگزین می‌شوند.']
 ]:[
  ['merge','ادغام',`اطلاعات نسخه پشتیبان به اطلاعات فعلی حساب «${account}» اضافه می‌شود.`],
  ['replace','جایگزینی',`اطلاعات فعلی حساب «${account}» به‌طور کامل با اطلاعات نسخه پشتیبان جایگزین می‌شود.`]
 ]
 const sync=workspaceSync()
 const notice=sync.active?'نتیجه با دستگاه‌های متصل همگام می‌شود.':sync.paused?'با ادامه همگام‌سازی، نتیجه در دستگاه‌های متصل هم اعمال می‌شود.':''
 return <AccessDialog busy={busy} title={'بازیابی '+source} description={names?'پیش از بازیابی، از همه حساب‌های مالی فعلی روی این دستگاه پشتیبان گرفته می‌شود.':`پیش از بازیابی، از اطلاعات فعلی حساب «${account}» روی همین دستگاه پشتیبان گرفته می‌شود.`} close={close}>
 {names&&<BackupNames names={names}/>}
 <div className="restore-set" role="radiogroup" aria-label="روش بازیابی">
  {choices.map(([k,t,d])=><button type="button" role="radio" disabled={busy} aria-checked={method===k} aria-labelledby={'restore-'+k} aria-describedby={'restore-info-'+k} className="restore-method" key={k} onClick={()=>set(k)}>
   <i/><span><b id={'restore-'+k}>{t}</b><small id={'restore-info-'+k}>{d}</small></span>
  </button>)}
 </div>
 {names&&method==='merge'&&notice&&<p className="subtle">{notice}</p>}
 {method==='replace'&&<p className="subtle restore-warning" role="status">{names?'حساب‌هایی که در این نسخه نیستند و تغییرات جدیدتر حذف می‌شوند.':'تغییرات بعد از تهیه این نسخه از دست می‌روند.'} {notice}</p>}
 <div className="mb-access-actions"><button className="primary" disabled={busy} onClick={()=>method==='replace'?C(true):void execute()}>{method==='replace'?'ادامه':'ادغام اطلاعات'}</button><button disabled={busy} onClick={close}>انصراف</button></div>
 {error&&<Flash text={error}/>}</AccessDialog>
}

export function BackupNames({names}:{names:string[]}){
 return <details className="backup-names">
  <summary>مشاهده حساب‌ها ({names.length.toLocaleString('fa-IR')})</summary>
  <ul>{names.map((name,i)=><li key={i}><bdi dir="auto">{name}</bdi></li>)}</ul>
 </details>
}
