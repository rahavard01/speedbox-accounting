import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyBook,validateBook,balances,totals} from '../src/core.mjs';
import {dailyPost,personBalance} from '../src/daily.mjs';
import {addObligation,settleInstallment,settleLoan,settleCheck,obligationState,archiveObligation,replaceObligation} from '../src/obligations.mjs';
import {loanLedger,operationOf} from '../src/loan-ledger.mjs';
import {accountReport} from '../src/account-reports.mjs';
import {reminderNotificationItems,reminderRows} from '../src/reminders.mjs';
import {mergeBooks} from '../src/vault.mjs';

const start=()=>({...emptyBook(),contacts:[{name:'علی',id:'ali',phone:'',kind:'مشتری'}]});
const date='2026-12-01',due='2027-01-01',time='12:00',when=new Date(2026,11,1).getTime();
const person='person:ali',loan={id:'loan',title:'وام',date,time,due,kind:'loan',amount:70000000,count:7,interval:1,fee:0,direction:'pay',counterpart:'bank',opening:false,relatedAccount:person};
const cheque={id:'ch',title:'چک',date,time,due,kind:'check',amount:30000000,number:'123',bank:'bank',direction:'receive',counterpart:person};
const sale=()=>dailyPost(start(),{id:'sale',date,time,amount:30000000,kind:'income',credit:'sales',debit:person,settlement:'credit'});
const pay=b=>settleInstallment(b,'loan',0,'bank',due,time);
const verify=(book,n)=>{
 validateBook(book);
 assert.equal(personBalance(book,'ali'),n);
 assert.equal(accountReport(book,person).closing,n);
 assert.equal(balances(book)[person],n);
 const t=totals(book);
 assert.equal(t.assets,t.liabilities+t.equity+t.profit);
 assert.deepEqual(loanLedger(loanLedger(book)),loanLedger(book));
};
test('ordinary receipt changes person balance but not the instalment schedule',()=>{
 const b=addObligation(sale(),loan);
 verify(b,100000000n);
 assert.equal(totals(b).assets,30000000n);
 const r=dailyPost(b,{id:'rec',date,time,amount:10000000,kind:'income',credit:person,debit:'bank'});
 verify(r,90000000n);
 assert.equal(obligationState(r,loan).remaining,70000000);
 const p=pay(r);verify(p,80000000n);
 assert.equal(obligationState(p,loan).remaining,60000000);
 assert.equal(accountReport(p,person,'','2026-12-31').closing,90000000n);
 assert.equal(totals(p).income,30000000n);
 assert.equal(balances(p).bank,-50000000n);
 assert.throws(()=>pay(p));
 verify(mergeBooks(r,p),80000000n);
 verify(settleLoan(p,'loan','bank',due,time),20000000n);
});
for(const direction of ['receive','pay'])test('principal, fees, filters and reminders: '+direction,()=>{
 const sign=direction==='pay'?1n:-1n;
 const b=addObligation(start(),{...loan,direction,fee:7000000});
 const before=JSON.stringify(b);
 verify(b,sign*70000000n);assert.equal(JSON.stringify(b),before);
 const p=pay(b);verify(p,sign*60000000n);
 assert.equal(balances(p).bank,-sign*59000000n);
 assert.equal(totals(p).profit,sign*1000000n);
 assert.equal(operationOf(b,b.entries[0]),sign===1n?'expense':'income');
 assert.equal(operationOf(p,p.entries[1]),sign===1n?'income':'expense');
 assert.equal(reminderRows(p,when).filter(r=>r.status==='done').length,1);
 assert.equal(reminderNotificationItems(p,'day',when).length,12);
 const end=settleLoan(p,'loan','bank',due,time);verify(end,0n);
 assert.equal(totals(end).profit,sign*7000000n);
 assert.equal(reminderNotificationItems(end,'due',when).length,0);
});
test('no false cash posting on bank tag, unlinked or opening loans',()=>{
 for(const relatedAccount of ['','cash','bank']){
 const b=addObligation(start(),{...loan,direction:'receive',relatedAccount});
 assert.equal(balances(b).cash,0n);assert.equal(balances(b).bank,70000000n);
 assert.equal(totals(b).liabilities,70000000n);assert.equal(personBalance(b,'ali'),0n)}
 const opening=addObligation(start(),{...loan,opening:true,counterpart:'capital'});
 verify(opening,70000000n);assert.equal(balances(opening).bank,0n);assert.equal(operationOf(opening,opening.entries[0]),undefined);
});
test('correction, archive and direct debt subaccount',()=>{
 const b=addObligation(start(),loan);
 const c=replaceObligation(b,'loan',{...loan,id:'changed',amount:35000000});
 verify(c,35000000n);verify(archiveObligation(c,'changed',date,time),0n);
 const linked=addObligation(start(),{...loan,relatedAccount:'receivable'});
 assert.equal(balances(linked).receivable,70000000n);
 assert.equal(balances(pay(linked)).receivable,60000000n);
});
test('credit sale, receipt of cheque, clearing and return',()=>{
 const b=addObligation(sale(),cheque);verify(b,0n);
 const paid=settleCheck(b,'ch','settled','bank',due,time);verify(paid,0n);
 assert.equal(balances(paid).bank,30000000n);
 const returned=settleCheck(b,'ch','returned','',due,time);verify(returned,30000000n);
 assert.equal(operationOf(paid,paid.entries.at(-1)),'income');
 assert.equal(operationOf(returned,returned.entries.at(-1)),'expense');
 assert.equal(operationOf(b,b.entries.at(-1)),'income');
 assert.equal(totals(paid).income,30000000n);
});

import {manage} from '../src/manage.mjs';
test('a zero net receivable cannot hide a pending loan or allow deletion',()=>{
 const b=addObligation(start(),loan);
 const net=dailyPost(b,{id:'receipt',date,time,kind:'income',amount:loan.amount,credit:person,debit:'bank'});
 verify(net,0n);
 assert.equal(obligationState(net,loan).remaining,loan.amount);
 assert.throws(()=>manage(net,'contacts','ali',{},true));
 const paid=pay(b);
 assert.equal(manage(paid,'obligations',loan.id,{relatedAccount:''}).obligations[0].relatedAccount,person);
 const otherBank=addObligation(start(),{...loan,relatedAccount:'cash'});
 assert.throws(()=>manage(otherBank,'accounts','cash',{},true));
});
test('old contact-only loan, report, and partial repayments survive backup round trip',()=>{
 const {relatedAccount,...legacy}=loan;
 const book=addObligation(start(),{...legacy,contact:'ali'});
 const restored=validateBook(JSON.parse(JSON.stringify(pay(book))));
 verify(restored,60000000n);
 assert.equal(accountReport(restored,person).statement.length,2);
 assert.equal(restored.entries.length,2);
 assert.equal(reminderRows(restored,when).filter(r=>r.status!=='done').length,6);
});
test('loan and cheque disbursements, return and settlement filters',()=>{
 const b=addObligation(start(),{...cheque,direction:'pay'});
 const r=settleCheck(b,'ch','returned','',due,time);
 const s=settleCheck(b,'ch','settled','bank',due,time);
 assert.equal(operationOf(b,b.entries[0]),'expense');
 assert.equal(operationOf(s,s.entries.at(-1)),'expense');
 assert.equal(operationOf(r,r.entries.at(-1)),'income');
 assert.equal(balances(r).bank,0n);
 assert.equal(personBalance(r,'ali'),0n);
 assert.equal(balances(s).bank,-30000000n);
});
