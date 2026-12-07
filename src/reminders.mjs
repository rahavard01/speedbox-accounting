import {obligationState,installments} from './obligations.mjs';
import {addSolarMonths} from './calendar.mjs';
const ok=(v,m)=>{if(!v)throw Error(m)};
const dateOk=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
const timeOk=t=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t||'');
export const reminderTimestamp=r=>new Date(r.date+'T'+(r.time||'00:00')+':00').getTime();
// Archived reminder records are deterministic dismissal markers. The existing encrypted
// reminders collection preserves them across sync and backups without modifying obligations.
const dismissalId=id=>'dismissed-obligation:'+id;
export function dismissCompletedObligationReminder(book,id,now=Date.now()){
 const row=reminderRows(book,now).find(r=>r.id===id);
 ok(row&&row.source!=='reminder'&&row.status==='done','فقط یادآوری انجام‌شده چک یا قسط قابل حذف است');
 const marker={id:dismissalId(id),title:'',date:row.date,done:true,archived:true};
 return {...book,reminders:[...(book.reminders||[]),marker]};
}
export function reminderRows(book,now=Date.now()){
 const rows=(book.reminders||[]).filter(r=>!r.archived).map(r=>({...r,id:'reminder:'+r.id,sourceId:r.id,source:'reminder',status:r.done?'done':reminderTimestamp(r)<=now?'due':'waiting'}));
 for(const o of book.obligations||[]){
  if(o.archived)continue;
  const state=obligationState(book,o);
  if(o.kind==='check'){
   const r={id:'check:'+o.id,sourceId:o.id,source:'check',obligationId:o.id,target:'checks',title:o.title,date:o.due,amount:o.amount,direction:o.direction,contact:o.contact,settlement:state.status};
   rows.push({...r,status:state.status!=='pending'?'done':reminderTimestamp(r)<=now?'due':'waiting'});
  }else if(state.status!=='cancelled'){
   state.rows.forEach((p,i)=>{const r={id:'installment:'+p.id,sourceId:p.id,source:'installment',obligationId:o.id,target:'loans',title:'قسط '+(i+1).toLocaleString('fa-IR')+' · '+o.title,date:p.date,amount:p.principal+p.fee,direction:o.direction==='receive'?'pay':'receive',contact:o.contact};rows.push({...r,status:p.paid?'done':reminderTimestamp(r)<=now?'due':'waiting'})});
  }else{
   installments(o).forEach((p,i)=>rows.push({id:'installment:'+p.id,sourceId:p.id,source:'installment',obligationId:o.id,target:'loans',title:'قسط '+(i+1).toLocaleString('fa-IR')+' · '+o.title,date:p.date,amount:p.principal+p.fee,direction:o.direction==='receive'?'pay':'receive',contact:o.contact,settlement:'cancelled',status:'done'}));
  }
 }
 const rank={due:0,waiting:1,done:2};
 const dismissed=new Set((book.reminders||[]).filter(r=>r.archived&&r.id.startsWith('dismissed-obligation:')).map(r=>r.id));
 return rows.filter(r=>r.source==='reminder'||r.status!=='done'||!dismissed.has(dismissalId(r.id))).sort((a,b)=>rank[a.status]-rank[b.status]||(a.status==='done'?-1:1)*(reminderTimestamp(a)-reminderTimestamp(b))||a.id.localeCompare(b.id));
}
export function createReminders(book,x){
 ok(x.title?.trim()&&dateOk(x.date)&&timeOk(x.time)&&['none','pay','receive'].includes(x.direction),'عنوان یا زمان یادآوری نامعتبر است');
 const count=x.count??1,interval=x.interval??1,repeat=x.repeat??'month',amount=x.amount??0;
 ok(Number.isSafeInteger(count)&&count>=1&&count<=120&&Number.isSafeInteger(interval)&&interval>=1&&interval<=365&&['day','week','month','year'].includes(repeat),'تکرار نامعتبر است');
 ok(Number.isSafeInteger(amount)&&amount>=0&&['each','total'].includes(x.mode??'each'),'مبلغ نامعتبر است');
 ok(!x.contact||book.contacts.some(c=>c.id===x.contact&&!c.archived),'شخص نامعتبر است');
 const date=i=>{if(repeat==='month'||repeat==='year')return addSolarMonths(x.date,i*interval*(repeat==='year'?12:1));const d=new Date(x.date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+i*interval*(repeat==='week'?7:1));return d.toISOString().slice(0,10)};
 const rows=Array.from({length:count},(_,i)=>({id:count===1?x.id:x.id+':'+i,title:x.title.trim()+(count>1?' '+(i+1)+'/'+count:''),date:date(i),time:x.time,direction:x.direction,contact:x.direction==='none'?'':x.contact||'',amount:x.direction==='none'?0:x.mode==='total'?Math.floor(amount/count)+(i<amount%count?1:0):amount,done:false,modifiedAt:x.modifiedAt}));
 ok(!rows.some(r=>book.reminders.some(q=>q.id===r.id)),'یادآوری تکراری است');return {...book,reminders:[...book.reminders,...rows]};
}

// One generic notification per distinct trigger time. Never include a title,
// account, contact, amount or raw ledger identifier in the OS/cloud schedule.
export function reminderAlarmTimes(book,lead='due',now=Date.now()){
 const result=new Set();
 for(const r of reminderRows(book,now)){
  if(r.status==='done')continue;
  const at=reminderTimestamp(r);if(at>now)result.add(at);
  if(lead==='day'){const earlier=new Date(at);earlier.setDate(earlier.getDate()-1);if(earlier.getTime()>now)result.add(earlier.getTime())}
 }
 return [...result].sort((a,b)=>a-b).filter(t=>t<=now+316224000000).slice(0,256);
}

// Individual alarms; unlike the legacy time-only API, simultaneous items stay separate.
export function reminderNotificationItems(book,lead='due',now=Date.now()){
 const out=[];
 for(const r of reminderRows(book,now)){
  if(r.status==='done')continue;
  const at=reminderTimestamp(r);
  const add=(t,early)=>{if(t>now&&t<=now+316224000000)out.push({at:t,row:r,early})};
  add(at,false);if(lead==='day'){const d=new Date(at);d.setDate(d.getDate()-1);add(d.getTime(),true)}
 }
 return out.sort((a,b)=>a.at-b.at||a.row.id.localeCompare(b.row.id)).slice(0,256);
}
