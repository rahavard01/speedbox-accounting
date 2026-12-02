import {post,validateEntry} from './core.mjs';
import {addSolarMonths} from './calendar.mjs';
const ok=(v,m='اطلاعات چک یا وام نامعتبر است')=>{if(!v)throw Error(m)};
const dateOk=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
const timeOk=t=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t||'');
const moneyOk=n=>Number.isSafeInteger(n)&&n>0;
const debit=(account,amount)=>({account,debit:amount,credit:0});
const credit=(account,amount)=>({account,debit:0,credit:amount});
export const obligationDefaults=b=>({...b,obligations:b.obligations??[]});
export const obligationAccount=o=>'obligation:'+o.id;
const feeAccount=o=>'obligation-fee:'+o.id;
const issueId=o=>'obligation:'+o.id+':issue';
const terminalId=o=>'obligation:'+o.id+':terminal';
const installmentId=(o,i)=>'obligation:'+o.id+':installment:'+i;
const isLiquid=a=>a&&!a.personId&&!a.obligationId&&a.type==='asset'&&!['inventory','receivable'].includes(a.id)&&(!a.group||['bank','cash'].includes(a.group));
const acc=(b,id)=>b.accounts.find(a=>a.id===id);
export function isObligationEntry(b,id){return (b.obligations||[]).some(o=>id===issueId(o)||id===terminalId(o)||(o.kind==='loan'&&Array.from({length:o.count},(_,i)=>installmentId(o,i)).includes(id)))}
function counterpart(b,id){let a=acc(b,id);if(!a&&typeof id==='string'&&id.startsWith('person:')){const c=b.contacts.find(x=>'person:'+x.id===id);if(c)a={id,name:c.name,type:'asset',personId:c.id}}return a}
function checkDefinition(b,o){ok(o&&typeof o.id==='string'&&/^[a-zA-Z0-9-]{1,100}$/.test(o.id)&&typeof o.title==='string'&&o.title.trim()&&o.title.length<=200&&['check','loan'].includes(o.kind)&&['pay','receive'].includes(o.direction)&&moneyOk(o.amount)&&dateOk(o.date)&&timeOk(o.time)&&dateOk(o.due)&&o.due>=o.date&&typeof o.notes==='string'&&o.notes.length<=500);ok(!o.contact||b.contacts.some(c=>c.id===o.contact));const a=counterpart(b,o.counterpart);ok(a&&!a.obligationId);
 if(o.kind==='check'){ok(typeof o.number==='string'&&o.number.trim()&&o.number.length<=100&&isLiquid(acc(b,o.bank))&&a.id!==o.bank);ok(o.direction==='pay'?a.type!=='revenue':a.type!=='expense')}
 else{ok(o.counterpart==='capital'&&o.opening===true||isLiquid(a)&&o.opening===false);ok(Number.isSafeInteger(o.count)&&o.count>=1&&o.count<=120&&o.amount>=o.count&&[1,2,3,6,12].includes(o.interval)&&Number.isSafeInteger(o.fee)&&o.fee>=0&&Number.isSafeInteger(o.amount+o.fee))}
}
function issueLines(o){const id=obligationAccount(o);if(o.kind==='check')return o.direction==='receive'?[debit(id,o.amount),credit(o.counterpart,o.amount)]:[debit(o.counterpart,o.amount),credit(id,o.amount)];
 return o.direction==='receive'?[debit(o.counterpart,o.amount),credit(id,o.amount)]:[debit(id,o.amount),credit(o.counterpart,o.amount)]}
function makeRecord(o,id,date,time,description,lines,event,bank){return {id,date,time,description,contact:o.contact||'',lines,obligationId:o.id,obligationEvent:event,...(bank?{settlementBank:bank}:{})}}
export function installments(o){if(o.kind!=='loan')return [];return Array.from({length:o.count},(_,i)=>({id:installmentId(o,i),date:addSolarMonths(o.due,i*o.interval),principal:Math.floor(o.amount/o.count)+(i<o.amount%o.count?1:0),fee:Math.floor(o.fee/o.count)+(i<o.fee%o.count?1:0)}))}
export function obligationState(b,o){if(o.kind==='check'){const e=b.entries.find(e=>e.id===terminalId(o));return {status:e?.obligationEvent||'pending',remaining:e?0:o.amount}}const rows=installments(o).map(r=>({...r,paid:b.entries.some(e=>e.id===r.id)}));return {status:rows.every(r=>r.paid)?'settled':'pending',remaining:rows.filter(r=>!r.paid).reduce((s,r)=>s+r.principal,0),rows}}
export function addObligation(book,input,attachments=[]){let b=obligationDefaults(book);ok(!b.accounts.some(a=>a.archived&&(a.id===input.bank||a.id===input.counterpart))&&!b.contacts.some(c=>c.archived&&(c.id===input.contact||'person:'+c.id===input.counterpart)),'حساب حذف شده است');const o={...input,contact:input.contact||'',notes:input.notes||''};if(o.kind==='check'){const a=counterpart(b,o.counterpart);if(a?.personId)o.contact=a.personId}checkDefinition(b,o);ok(!b.obligations.some(x=>x.id===o.id),'شناسه تکراری است');let accounts=[...b.accounts];const a=counterpart(b,o.counterpart);if(a.personId&&!acc(b,a.id))accounts.push(a);
 const type=o.kind==='check'?(o.direction==='receive'?'asset':'liability'):(o.direction==='receive'?'liability':'asset');
 accounts.push({id:obligationAccount(o),name:o.title,type,group:type==='asset'?'asset':'debt',obligationId:o.id});
 if(o.kind==='loan'&&o.fee>0)accounts.push({id:feeAccount(o),name:'کارمزد '+o.title,type:o.direction==='receive'?'expense':'revenue',group:o.direction==='receive'?'expense':'income',obligationId:o.id});
 b={...b,accounts,obligations:[...b.obligations,o]};return validateObligations(post(b,{...makeRecord(o,issueId(o),o.date,o.time,(o.kind==='check'?'ثبت چک: ':'ثبت وام: ')+o.title,issueLines(o),'issue'),...(o.kind==='check'&&attachments.length?{attachments}:{})}))}
function checkLines(o,event,bank){if(event==='settled')return o.direction==='receive'?[debit(bank,o.amount),credit(obligationAccount(o),o.amount)]:[debit(obligationAccount(o),o.amount),credit(bank,o.amount)];return issueLines(o).map(l=>({account:l.account,debit:l.credit,credit:l.debit}))}
function loanLines(o,r,bank){const p=r.principal,f=r.fee,id=obligationAccount(o);return o.direction==='receive'?[debit(id,p),...(f?[debit(feeAccount(o),f)]:[]),credit(bank,p+f)]:[debit(bank,p+f),credit(id,p),...(f?[credit(feeAccount(o),f)]:[])]}
export function settleCheck(b,id,event,bank,date,time){const o=b.obligations?.find(x=>x.id===id&&x.kind==='check');ok(o&&['settled','returned','cancelled'].includes(event)&&obligationState(b,o).status==='pending','چک قابل تغییر نیست');ok(dateOk(date)&&date>=o.date&&timeOk(time));if(event==='settled')ok(isLiquid(acc(b,bank))&&!acc(b,bank).archived,'حساب بانکی یا صندوق معتبر نیست');return validateObligations(post(b,makeRecord(o,terminalId(o),date,time,({settled:'وصول',returned:'برگشت',cancelled:'لغو'}[event])+': '+o.title,checkLines(o,event,bank),event,event==='settled'?bank:undefined)))}
export function settleInstallment(b,id,index,bank,date,time){const o=b.obligations?.find(x=>x.id===id&&x.kind==='loan');ok(o&&Number.isInteger(index)&&isLiquid(acc(b,bank))&&!acc(b,bank).archived&&dateOk(date)&&date>=o.date&&timeOk(time));const r=installments(o)[index];ok(r&&!b.entries.some(e=>e.id===r.id),'قسط قبلاً پرداخت شده است');return validateObligations(post(b,makeRecord(o,r.id,date,time,'قسط '+(index+1)+' '+o.title,loanLines(o,r,bank),'installment',bank)))}
export function validateObligations(b){b=obligationDefaults(b);ok(Array.isArray(b.obligations));const allowed=new Set(),ids=new Set();const same=(e,lines)=>e.lines.length===lines.length&&e.lines.every((l,i)=>l.account===lines[i].account&&l.debit===lines[i].debit&&l.credit===lines[i].credit);
 for(const o of b.obligations){checkDefinition(b,o);ok(!ids.has(o.id));ids.add(o.id);const a=acc(b,obligationAccount(o));const type=o.kind==='check'?(o.direction==='receive'?'asset':'liability'):(o.direction==='receive'?'liability':'asset');ok(a&&a.obligationId===o.id&&a.type===type);if(o.kind==='loan'&&o.fee>0){const f=acc(b,feeAccount(o));ok(f&&f.obligationId===o.id&&f.type===(o.direction==='receive'?'expense':'revenue'))}
 const verify=(e,event,lines)=>{ok(e&&e.obligationId===o.id&&e.obligationEvent===event&&!e.reverses&&e.date>=o.date&&timeOk(e.time)&&same(e,lines));allowed.add(e.id)};
 const issue=b.entries.find(e=>e.id===issueId(o));verify(issue,'issue',issueLines(o));ok(issue.date===o.date&&issue.time===o.time);
 if(o.kind==='check'){const e=b.entries.find(e=>e.id===terminalId(o));if(e){ok(['settled','returned','cancelled'].includes(e.obligationEvent));if(e.obligationEvent==='settled')ok(isLiquid(acc(b,e.settlementBank)));verify(e,e.obligationEvent,checkLines(o,e.obligationEvent,e.settlementBank))}}
 else for(const r of installments(o)){const e=b.entries.find(e=>e.id===r.id);if(e){ok(isLiquid(acc(b,e.settlementBank)));verify(e,'installment',loanLines(o,r,e.settlementBank))}}
 }
 for(const a of b.accounts)if(a.obligationId){const o=b.obligations.find(o=>o.id===a.obligationId);ok(o&&(a.id===obligationAccount(o)||(o.kind==='loan'&&o.fee>0&&a.id===feeAccount(o))))}
 for(const e of b.entries)if(e.obligationId||e.lines.some(l=>acc(b,l.account)?.obligationId)||e.reverses&&allowed.has(e.reverses))ok(allowed.has(e.id),'سند چک یا وام باید از بخش خودش ثبت شود');return b}

export function settleLoan(b,id,bank,date,time){const o=b.obligations?.find(x=>x.id===id&&x.kind==='loan');ok(o,'وام پیدا نشد');const rows=installments(o);ok(rows.some(r=>!b.entries.some(e=>e.id===r.id)),'وام تسویه شده است');for(let i=0;i<rows.length;i++)if(!b.entries.some(e=>e.id===rows[i].id))b=settleInstallment(b,id,i,bank,date,time);return b}
