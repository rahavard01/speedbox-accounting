import {loanLedger} from './loan-ledger.mjs';
import {post,makeEntry} from './core.mjs';
export const personId=id=>'person:'+id;
export const groupTypes={bank:'asset',cash:'asset',income:'revenue',expense:'expense',asset:'asset',debt:'liability',capital:'equity',debtor:'asset',creditor:'liability',other:'asset'};
export const groupLabels={expense:'هزینه‌ها',income:'درآمدها',cash:'صندوق‌ها',bank:'بانک‌ها',person:'اشخاص',debtor:'بدهکاران',creditor:'بستانکاران',capital:'سرمایه',asset:'دارایی‌ها',debt:'بدهی‌ها',other:'سایر'};
export function accountGroup(a){return a.personId?'person':a.group||({bank:'bank',cash:'cash',receivable:'debtor',inventory:'asset',payable:'creditor',sales:'income',expense:'expense',cogs:'expense',capital:'capital'}[a.id])||({asset:'bank',revenue:'income',expense:'expense',liability:'debt',equity:'capital'}[a.type])}
export function dailyAccounts(book){return [...book.accounts.filter(a=>!a.personId&&!a.obligationId&&!a.archived),...book.contacts.filter(c=>!c.archived).map(c=>({id:personId(c.id),name:c.name,type:'asset',personId:c.id,...(c.icon?{icon:c.icon}:{}),...(c.iconImage?{iconImage:c.iconImage}:{})}))]}
export const liquid=a=>['bank','cash'].includes(accountGroup(a));
export function relatedIds(book,e){return [...new Set([...(e.relatedContacts||[]),e.contact,...e.lines.map(l=>book.accounts.find(a=>a.id===l.account)?.personId)].filter(Boolean))]}
export function personBalance(book,id){return loanLedger(book).entries.reduce((n,e)=>n+e.lines.filter(l=>l.account===personId(id)).reduce((a,l)=>a+BigInt(l.debit)-BigInt(l.credit),0n),0n)}
export function localTime(){const d=new Date();return [d.getHours(),d.getMinutes()].map(n=>String(n).padStart(2,'0')).join(':')}
export function dailyPost(book,input){
 const {kind,settlement='cash',contact='',amount,date,time,fx,id}=input;
 if(!['income','expense','transfer','manual'].includes(kind))throw Error('نوع تراکنش نامعتبر است');
 if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time||''))throw Error('زمان نامعتبر است');
 if(contact&&!book.contacts.some(c=>c.id===contact&&!c.archived))throw Error('شخص نامعتبر است');
 const choices=dailyAccounts(book),find=id=>choices.find(a=>a.id===id);
 let debit=input.debit,credit=input.credit;
 if(settlement==='credit'&&kind!=='manual'&&kind!=='transfer'){
  const chosen=kind==='expense'?credit:debit;
  const id=choices.find(a=>a.id===chosen)?.personId||contact;
  if(!id||!book.contacts.some(c=>c.id===id&&!c.archived))throw Error('حساب شخص را انتخاب کنید');
  if(kind==='expense')credit=personId(id);else debit=personId(id);
 }else if(settlement!=='cash')throw Error('وضعیت تسویه نامعتبر است');
 const d=find(debit),c=find(credit);if(!d||!c||d.id===c.id)throw Error('حساب‌های مبدأ و مقصد باید متفاوت و معتبر باشند');
 if(kind==='income'&&(!liquid(d)&&!d.personId||settlement==='cash'&&!liquid(d)||settlement==='credit'&&c.personId))throw Error('حساب دریافت نامعتبر است');
 if(kind==='expense'&&(!liquid(c)&&!c.personId||settlement==='cash'&&!liquid(c)||settlement==='credit'&&d.personId))throw Error('حساب پرداخت نامعتبر است');
 if(kind==='income'&&(c.type==='expense'||liquid(c))||kind==='expense'&&(d.type==='revenue'||liquid(d)))throw Error('برای جابه‌جایی بین بانک‌ها و صندوق‌ها از انتقال استفاده کنید');
 if(kind==='transfer'&&(![d,c].every(a=>liquid(a)||a.personId)))throw Error('انتقال فقط بین بانک‌ها، صندوق‌ها و اشخاص امکان دارد');
 const accountList=[...book.accounts];for(const a of [d,c])if(a.personId&&!accountList.some(x=>x.id===a.id))accountList.push(Object.fromEntries(Object.entries(a).filter(([k])=>k!=='icon'&&k!=='iconImage')));
 const contacts=[...new Set([d.personId,c.personId,contact].filter(Boolean))];
 const description=String(input.description||'').trim()|| (kind==='expense'?d.name:kind==='income'?c.name:kind==='transfer'?c.name+' ← '+d.name:'سند دستی');
 const rec={...makeEntry({id,date,description,amount,debit,credit,contact:contacts[0]||'',fx}),time,operation:kind,settlement:kind==='transfer'?'transfer':settlement==='credit'?(kind==='expense'?'creditor':'debtor'):'settled',relatedContacts:contacts};
 if(input.attachments?.length)rec.attachments=input.attachments;
 if(Number.isInteger(input.offsetMinutes)&&Math.abs(input.offsetMinutes)<=840)rec.offsetMinutes=input.offsetMinutes;
 return post({...book,accounts:accountList},rec);
}
export function liveEntries(entries){const reversed=new Set(entries.filter(e=>e.reverses).map(e=>e.reverses));return entries.filter(e=>!e.reverses&&!reversed.has(e.id))}
export function entryTimeLabel(e){return e.time||''}
