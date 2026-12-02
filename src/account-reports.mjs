import {descendantIds} from './account-presets.mjs';
import {accountGroup,groupLabels} from './daily.mjs';
import {dashboardRange} from './calendar.mjs';
export function reportRange(period,today,start='',end=''){
 if(period==='week'){const d=new Date(today+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+1)%7));return [d.toISOString().slice(0,10),today]}
 return dashboardRange(period,today,start,end)
}
export function accountReport(book,account='',start='',end=''){
 if(start&&end&&start>end)throw Error('بازه تاریخ نامعتبر است');
 const ids=account?descendantIds(book.accounts,account):new Set(book.accounts.map(a=>a.id));
 const selected=book.accounts.filter(a=>ids.has(a.id));
 const entries=[...book.entries].sort((a,b)=>a.date.localeCompare(b.date)||(a.time||'').localeCompare(b.time||'')||a.id.localeCompare(b.id));
 const rows=new Map(selected.map(a=>[a.id,{account:a,opening:0n,debit:0n,credit:0n,closing:0n}]));
 let opening=0n,debit=0n,credit=0n,income=0n,expense=0n;const statement=[];
 for(const e of entries){if(end&&e.date>end)continue;
  let d=0n,c=0n;
  for(const l of e.lines){const row=rows.get(l.account);if(!row)continue;
   const dr=BigInt(l.debit),cr=BigInt(l.credit),delta=dr-cr;row.closing+=delta;
   if(start&&e.date<start){row.opening+=delta;opening+=delta;continue}
   row.debit+=dr;row.credit+=cr;d+=dr;c+=cr;
   if(row.account.type==='revenue')income-=delta;if(row.account.type==='expense')expense+=delta;
  }
  if(d||c){debit+=d;credit+=c;statement.push({id:e.id,date:e.date,time:e.time||'',description:e.description,debit:d,credit:c,balance:opening+debit-credit})}
 }
 const groups=Object.entries(groupLabels).map(([id,label])=>{const list=[...rows.values()].filter(r=>accountGroup(r.account)===id);return {id,label,rows:list,closing:list.reduce((sum,r)=>sum+(['revenue','liability','equity'].includes(r.account.type)?-r.closing:r.closing),0n)}}).filter(g=>g.rows.length);
 return {opening,debit,credit,closing:opening+debit-credit,income,expense,statement,groups}
}
