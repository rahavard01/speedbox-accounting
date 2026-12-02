import {descendantIds} from './account-presets.mjs';
import {accountGroup,groupLabels,personId,relatedIds} from './daily.mjs';
import {dashboardRange} from './calendar.mjs';
export function reportRange(period,today,start='',end=''){
 if(period==='week'){const d=new Date(today+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+1)%7));return [d.toISOString().slice(0,10),today]}
 return dashboardRange(period,today,start,end)
}
export function reportAccounts(book){
 const ordinary=book.accounts.filter(a=>!a.personId),people=(book.contacts||[]).map(c=>({...book.accounts.find(a=>a.id===personId(c.id)),id:personId(c.id),name:c.name,type:'asset',personId:c.id,icon:c.icon||'',iconImage:c.iconImage||'',archived:!!c.archived}));
 return [...ordinary,...people,...book.accounts.filter(a=>a.personId&&!people.some(p=>p.id===a.id))];
}
export function reportGroupBalances(book,end=''){
 const balances=new Map();for(const e of book.entries){if(end&&e.date>end)continue;for(const l of e.lines)balances.set(l.account,(balances.get(l.account)||0n)+BigInt(l.debit)-BigInt(l.credit))}
 return balances
}
export function accountReport(book,account='',start='',end=''){
 if(start&&end&&start>end)throw Error('بازه تاریخ نامعتبر است');
 const all=reportAccounts(book),balanceAtEnd=reportGroupBalances(book,end);
 const reportGroup=a=>{if(!a.personId)return accountGroup(a);const b=balanceAtEnd.get(a.id)||0n;return b>0n?'debtor':b<0n?'creditor':'person'};
 const group=account.startsWith('group:')?account.slice(6):account==='receivable'?'debtor':account==='payable'?'creditor':'';
 const ids=group?new Set(all.filter(a=>group==='person'?!!a.personId:reportGroup(a)===group).map(a=>a.id)):account?descendantIds(all,account):new Set(all.map(a=>a.id));
 const selected=all.filter(a=>ids.has(a.id)),person=!group&&selected.length===1?selected[0].personId:undefined;
 const accountNames=new Map(all.map(a=>[a.id,a.name])),accountById=new Map(all.map(a=>[a.id,a]));
 const entries=[...book.entries].filter(e=>!end||e.date<=end).sort((a,b)=>a.date.localeCompare(b.date)||(a.time||'').localeCompare(b.time||'')||a.id.localeCompare(b.id));
 const byId=new Map(entries.map(e=>[e.id,e])),cancelled=new Set();for(const e of entries){if(!e.reverses)continue;const original=byId.get(e.reverses);if(original&&(!start||original.date>=start)&&(!start||e.date>=start)){cancelled.add(original.id);cancelled.add(e.id)}}
 const rows=new Map(selected.map(a=>[a.id,{account:a,opening:0n,debit:0n,credit:0n,closing:0n}]));
 let opening=0n,debit=0n,credit=0n,income=0n,expense=0n,relatedIncome=0n,relatedExpense=0n,relatedCount=0;const statement=[];
 for(const e of entries){if(cancelled.has(e.id))continue;
  let d=0n,c=0n;
  for(const l of e.lines){const row=rows.get(l.account);if(!row)continue;
   const dr=BigInt(l.debit),cr=BigInt(l.credit),delta=dr-cr;row.closing+=delta;
   if(start&&e.date<start){row.opening+=delta;opening+=delta;continue}
   row.debit+=dr;row.credit+=cr;d+=dr;c+=cr;
   if(row.account.type==='revenue')income-=delta;if(row.account.type==='expense')expense+=delta;
  }
  const tagged=!!person&&(!start||e.date>=start)&&relatedIds(book,e).includes(person);
  if(tagged){relatedCount++;const total=e.lines.reduce((n,l)=>n+BigInt(l.debit),0n);if(e.operation==='income')relatedIncome+=e.reverses?-total:total;if(e.operation==='expense')relatedExpense+=e.reverses?-total:total}
  if(d||c||tagged){debit+=d;credit+=c;const counterpart=e.lines.filter(l=>!ids.has(l.account)).map(l=>accountById.get(l.account)).filter(Boolean);let description=e.reverses?'اصلاح مانده':e.description;if(person&&!e.reverses){const liquid=counterpart.some(a=>['bank','cash'].includes(accountGroup(a))),revenue=counterpart.some(a=>a.type==='revenue'),expense=counterpart.some(a=>a.type==='expense');const simple=counterpart.some(a=>a.name===description)||selected.some(a=>a.name===description)||!description;const hasSale=a=>{for(let i=0;a&&i<4;i++,a=accountById.get(a.parent))if(a.id==='sales'||/فروش/.test(a.name))return true;return false};if(liquid&&c>0n&&!d&&!/^دریافت/.test(description))description=simple?'دریافت':'دریافت – '+description;else if(liquid&&d>0n&&!c&&!/^پرداخت/.test(description))description=simple?'پرداخت':'پرداخت – '+description;else if(revenue&&d>0n&&!c&&simple&&!/^(فروش|درآمد)/.test(description))description=(counterpart.some(hasSale)?'فروش ':'درآمد ')+description;else if(expense&&c>0n&&!d&&simple&&!/^(خرید|هزینه)/.test(description))description='هزینه '+description;}statement.push({id:e.id,date:e.date,time:e.time||'',description,debit:d,credit:c,balance:opening+debit-credit,amount:e.lines.reduce((n,l)=>n+BigInt(l.debit),0n),relatedOnly:tagged&&!d&&!c,from:e.lines.filter(l=>l.credit).map(l=>accountNames.get(l.account)||l.account).join('، '),to:e.lines.filter(l=>l.debit).map(l=>accountNames.get(l.account)||l.account).join('، ')})}
 }
 const groups=Object.entries(groupLabels).map(([id,label])=>{const list=[...rows.values()].filter(r=>reportGroup(r.account)===id).map(r=>({...r,displayClosing:r.account.personId&&id==='creditor'?-r.closing:['revenue','liability','equity'].includes(r.account.type)?-r.closing:r.closing}));return {id,label,rows:list,closing:list.reduce((sum,r)=>sum+r.displayClosing,0n)}}).filter(g=>g.rows.length);
 return {opening,debit,credit,closing:opening+debit-credit,income,expense,relatedIncome,relatedExpense,relatedCount,statement,groups}
}
