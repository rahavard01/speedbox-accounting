import {AnchoredSelect} from './AnchoredSelect';
import React,{useEffect,useState} from 'react';
import {Download,History,Trash2} from 'lucide-react';
import {backupPreferences,updateBackupPreferences,backupIntervals,backupRetention} from './backup-prefs.mjs';
import {backupStatus,createLocalBackup,readLocalBackup,deleteLocalBackup,importBackup} from './storage.mjs';
import {localTimestampText} from './calendar.mjs';
import {saveFile} from './files';
const intervals:Record<number,string>={1:'هر ۱ ساعت',6:'هر ۶ ساعت',12:'هر ۱۲ ساعت',24:'هر ۲۴ ساعت',168:'هر هفته'};
export function AutoBackupPanel({name}:{name:string}){
 const [prefs,setPrefs]=useState(()=>backupPreferences(name)),[status,setStatus]=useState<any>({rows:[],error:'',running:false}),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[expanded,setExpanded]=useState(false),[confirm,setConfirm]=useState<{id:string,action:'restore'|'delete'}|null>(null);
 useEffect(()=>{let active=true;const refresh=()=>backupStatus().then(v=>{if(active)setStatus(v)}).catch(()=>{});refresh();window.addEventListener('moneybox-backup',refresh);return()=>{active=false;window.removeEventListener('moneybox-backup',refresh)}},[name]);
 const update=(p:typeof prefs)=>{try{setPrefs(updateBackupPreferences(name,p));setError('')}catch(e:any){setError(e.message)}};
 const act=async(fn:()=>Promise<any>,msg:string)=>{if(busy)return;setBusy(true);setError('');setNotice('');try{const result=await fn();if(result!==false)setNotice(msg);setStatus(await backupStatus())}catch(e:any){setError(e.message||'عملیات انجام نشد')}finally{setBusy(false);setConfirm(null)}};
 const date=localTimestampText;
 return <div className="auto-backup-panel">
 <label className="security-setting backup-toggle"><b>پشتیبان‌گیری خودکار</b><input type="checkbox" checked={prefs.enabled} onChange={e=>update({...prefs,enabled:e.target.checked})}/></label>
 <div className="security-setting"><div><b>فاصله پشتیبان‌گیری</b></div><AnchoredSelect aria-label="فاصله پشتیبان‌گیری" value={prefs.interval} disabled={!prefs.enabled} onChange={e=>update({...prefs,interval:Number(e.target.value)})}>{backupIntervals.map(n=><option key={n} value={n}>{intervals[n]}</option>)}</AnchoredSelect></div>
 <div className="security-setting"><div><b>تعداد نسخه‌های قابل نگهداری</b></div><AnchoredSelect aria-label="تعداد نسخه‌های پشتیبان" value={prefs.retention} onChange={e=>update({...prefs,retention:Number(e.target.value)})}>{backupRetention.map(n=><option key={n} value={n}>{n.toLocaleString('fa-IR')} نسخه</option>)}</AnchoredSelect></div>
 <p className="subtle">نسخه‌ها رمزنگاری‌شده و فقط در حافظه برنامه روی این دستگاه ذخیره می‌شوند. هنگام باز بودن برنامه یا اولین ورود پس از موعد ساخته می‌شوند. با حذف برنامه یا داده‌های مرورگر ممکن است از بین بروند؛ خروجی مستقل را در محل امن نگه دارید.</p>
 <p className="subtle">آخرین پشتیبان‌گیری موفق: {status.rows[0]?<bdi dir="ltr" className="date-stamp">{date(status.rows[0].created)}</bdi>:'—'}</p>
 <div className="actions"><button type="button" className="ghost" disabled={busy||status.running} onClick={()=>act(()=>createLocalBackup(true),'نسخه پشتیبان ذخیره شد.')}>{status.running?'در حال پشتیبان‌گیری…':'پشتیبان‌گیری اکنون'}</button><button type="button" className="ghost" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}><History size={17}/> نسخه‌های پشتیبان</button></div>
 {expanded&&<div className="backup-list">{!status.rows.length&&<p className="subtle">هنوز نسخه‌ای ذخیره نشده است.</p>}{status.rows.map((row:any)=><div className="backup-row" key={row.id}><b><span className="date-stamp" dir="ltr">{date(row.created)}</span></b><small>{(row.size/1048576).toLocaleString('fa-IR',{maximumFractionDigits:2})} مگابایت</small><div className="actions"><button className="ghost" disabled={busy} onClick={()=>act(async()=>saveFile('moneybox-backup-'+row.created+'.json',new TextEncoder().encode(await readLocalBackup(row.id)),'application/json'),'خروجی پشتیبان آماده شد.')}><Download size={15}/> خروجی</button><button className="ghost" disabled={busy} onClick={()=>setConfirm({id:row.id,action:'restore'})}>بازیابی</button><button className="ghost" data-tone="danger" disabled={busy} aria-label={'حذف نسخه '+date(row.created)} onClick={()=>setConfirm({id:row.id,action:'delete'})}><Trash2 size={15}/></button></div></div>)}</div>}
 {confirm&&<div className="backup-confirm"><p>{confirm.action==='restore'?'اطلاعات این نسخه با دفتر فعلی ادغام می‌شود؛ جایگزینی یا حذف تراکنش‌ها انجام نمی‌شود.':'این نسخه محلی حذف شود؟'}</p><div className="actions"><button className="primary" disabled={busy} onClick={()=>act(async()=>confirm.action==='restore'?importBackup(JSON.parse(await readLocalBackup(confirm.id))):deleteLocalBackup(confirm.id),confirm.action==='restore'?'بازیابی انجام شد.':'نسخه حذف شد.')}>تأیید</button><button className="ghost" disabled={busy} onClick={()=>setConfirm(null)}>انصراف</button></div></div>}
 {(error||status.error)&&<p role="alert" className="message bad">{error||status.error}</p>}{notice&&<p role="status" className="message good">{notice}</p>}
 </div>
}
