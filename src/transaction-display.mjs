import {operationOf} from './loan-ledger.mjs';
import {accountGroup} from './daily.mjs';

// Use the same presentation category for labels, signs and filters.
// The original operation remains authoritative when opening the editor.
export function transactionView(book,e){
 const byId=new Map(book.accounts.map(a=>[a.id,a]));
 const fromAccounts=e.lines.filter(l=>l.credit).map(l=>byId.get(l.account)||{name:l.account});
 const toAccounts=e.lines.filter(l=>l.debit).map(l=>byId.get(l.account)||{name:l.account});
 const from=fromAccounts.map(a=>a.name).join('، '),to=toAccounts.map(a=>a.name).join('، ');
 const isLiquid=a=>['bank','cash'].includes(accountGroup(a));
 const fLiquid=fromAccounts.some(isLiquid),tLiquid=toAccounts.some(isLiquid);
 const description=String(e.description||'').trim();
 const obligation=e.obligationId&&book.obligations?.find(o=>o.id===e.obligationId);
 const operation=operationOf(book,e);
 let kind=operation;
 if(!obligation&&!['income','expense','transfer'].includes(operation)){
  kind=tLiquid&&!fLiquid?'income':fLiquid&&!tLiquid?'expense':
   fromAccounts.some(a=>a.type==='revenue')?'income':toAccounts.some(a=>a.type==='expense')?'expense':
   fLiquid&&tLiquid?'transfer':undefined;
 }
 let title=kind==='income'?'دریافت':kind==='expense'?'پرداخت':kind==='transfer'?'انتقال':'تراکنش';
 if(e.reverses){title='اصلاح مانده';kind=undefined}
 else if(obligation){
  const received=obligation.direction==='receive';
  if(e.obligationEvent==='cancelled')title='لغو چک';
  else if(obligation.kind==='check'){
   if(e.obligationEvent==='issue')title=received?'دریافت چک':'صدور چک';
   else if(e.obligationEvent==='settled')title=received?'وصول چک':'پرداخت چک';
   else if(e.obligationEvent==='returned')title='برگشت چک';
  }else if(e.obligationEvent==='installment')title=received?'پرداخت قسط':'دریافت قسط';
  else title=obligation.opening?'مانده وام قبلی':received?'دریافت وام':'اعطای وام';
 }else if(/^مانده اولیه(?:\s|$)/.test(description)){title='مانده اولیه';kind=undefined}
 else if(e.settlement==='debtor'&&kind==='income'){
  const sale=fromAccounts.some(a=>{for(let i=0;a&&i<4;i++,a=byId.get(a.parent))if(a.id==='sales'||/فروش/.test(a.name))return true;return false});
  title=sale?'فروش نسیه':'درآمد نسیه';
 }else if(e.settlement==='creditor'&&kind==='expense')title='هزینه نسیه';
 const route='از '+from+' به '+to;
 const redundant=[title,from,to,route,from+' ← '+to,to+' ← '+from,'سند دستی',...fromAccounts.map(a=>a.name),...toAccounts.map(a=>a.name)];
 const note=redundant.includes(description)||title==='مانده اولیه'||e.reverses?'':description;
 return {kind,title,from,to,route,note};
}
export function transactionDisplay(book,e){
 const {kind,...display}=transactionView(book,e);
 return display;
}

// Related cash movements can be shown without implying that they changed a person's balance.
export function statementMovement(row,negativeNatural=false){
 if(row.relatedOnly){
  const sign=row.kind==='expense'||row.title==='پرداخت'?-1n:row.kind==='income'||row.title==='دریافت'?1n:0n;
  return sign*row.amount;
 }
 const delta=row.debit-row.credit;
 return negativeNatural?-delta:delta;
}
