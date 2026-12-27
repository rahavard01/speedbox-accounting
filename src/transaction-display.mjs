import {operationOf} from './loan-ledger.mjs';
import {accountGroup} from './daily.mjs';

// Presentation only: never change the recorded description or journal postings.
export function transactionDisplay(book,e){
 const byId=new Map(book.accounts.map(a=>[a.id,a]));
 const fromAccounts=e.lines.filter(l=>l.credit).map(l=>byId.get(l.account)||{name:l.account});
 const toAccounts=e.lines.filter(l=>l.debit).map(l=>byId.get(l.account)||{name:l.account});
 const from=fromAccounts.map(a=>a.name).join('، '),to=toAccounts.map(a=>a.name).join('، ');
 const isLiquid=a=>['bank','cash'].includes(accountGroup(a));
 const fLiquid=fromAccounts.some(isLiquid),tLiquid=toAccounts.some(isLiquid);
 const description=String(e.description||'').trim();
 let title=e.reverses?'اصلاح مانده':/^مانده اولیه(?:\s|$)/.test(description)?'مانده اولیه':
 operationOf(book,e)==='income'?'دریافت':operationOf(book,e)==='expense'?'پرداخت':
 e.operation==='transfer'&&fLiquid===tLiquid?'انتقال':
 tLiquid&&!fLiquid?'دریافت':fLiquid&&!tLiquid?'پرداخت':
 fromAccounts.some(a=>a.type==='revenue')?'دریافت':toAccounts.some(a=>a.type==='expense')?'پرداخت':
 e.operation==='transfer'||fLiquid&&tLiquid?'انتقال':'تراکنش';
 const route='از '+from+' به '+to;
 const redundant=[title,from,to,route,from+' ← '+to,to+' ← '+from,'سند دستی',...fromAccounts.map(a=>a.name),...toAccounts.map(a=>a.name)];
 const note=redundant.includes(description)||title==='مانده اولیه'||e.reverses?'':description;
 return {title,from,to,route,note};
}

// Related cash movements can be shown without implying that they changed a person's balance.
export function statementMovement(row,negativeNatural=false){
 if(row.relatedOnly){
  const sign=row.title==='پرداخت'?-1n:row.title==='دریافت'?1n:0n;
  return sign*row.amount;
 }
 const delta=row.debit-row.credit;
 return negativeNatural?-delta:delta;
}
