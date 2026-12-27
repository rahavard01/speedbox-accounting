// Resolve the principal's subaccount once, at the journal boundary. The persisted
// obligation IDs and instalment IDs must stay stable across backup, sync and undo.
// Never add a second journal line for a linked principal.
const projected = Symbol('ledger');
export function loanLedger(book) {
 if (book[projected]) return book;
 const loans = (book.obligations || []).filter(o => o.kind === 'loan');
 if (!loans.length) return book;
 const accounts = new Map(book.accounts.map(a=>[a.id,a]));
 const people = new Map((book.contacts || []).map(p=>['person:'+p.id,p]));
 const postings = new Map();
 for (const o of loans) {
  const id = o.relatedAccount ?? (o.contact ? 'person:'+o.contact : '');
  const person = people.get(id), a = accounts.get(id);
  // A bank that lent money is a counterparty, never a second cash movement.
  // Likewise, a tag on an expense/revenue must not turn principal into P&L.
  const direct = person || (a && !a.obligationId &&
   (o.direction === 'pay' ? a.group === 'debtor' || a.id === 'receivable'
                           : a.group === 'creditor' || a.id === 'payable'));
  const principal = 'obligation:'+o.id;
  if (direct) {
   if (person && !a) accounts.set(id,{id,name:person.name,type:'asset',personId:person.id,archived:!!person.archived});
   postings.set(o.id,{principal,id,contact:person?.id||''});
   accounts.delete(principal);
  } else if (a && accounts.has(principal)) {
   accounts.set(principal,{...accounts.get(principal),name:o.title+' · '+a.name});
  }
 }
 const entries = book.entries.map(e=>{
  const target = postings.get(e.obligationId);
  if (!target) return e;
  return {...e,contact:target.contact,lines:e.lines.map(l=>l.account===target.principal?{...l,account:target.id}:l)};
 });
 return Object.defineProperty({...book,accounts:[...accounts.values()],entries},projected,{value:true});
}

// Filter using the event's actual direction, including records from older books.
export function operationOf(book,entry) {
 if(!entry.obligationId) return entry.operation;
 const o=book.obligations?.find(o=>o.id===entry.obligationId);
 if(!o || entry.obligationEvent==='cancelled' || (o.opening && entry.obligationEvent==='issue'))return;
 const incoming = o.direction==='receive';
 const reversed = entry.obligationEvent==='returned'||entry.obligationEvent==='installment';
 return incoming!==reversed?'income':'expense';
}
