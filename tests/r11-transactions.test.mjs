import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyBook,balances,totals,validateBook} from '../src/core.mjs';
import {dailyPost,personBalance} from '../src/daily.mjs';
import {addObligation,settleCheck,settleInstallment} from '../src/obligations.mjs';
import {transactionView} from '../src/transaction-display.mjs';
import {accountReport} from '../src/account-reports.mjs';

const book=()=>({...emptyBook(),contacts:[{id:'ali',name:'علی',kind:'مشتری',phone:''}]});
const base={date:'2026-12-05',time:'10:00',amount:70000000};
const person='person:ali',due='2027-01-05';
const views=b=>b.entries.map(e=>{const {kind,title}=transactionView(b,e);return [kind,title]});

test('only a posted transfer stays under transfer, manual cash movements follow the visible direction',()=>{
 let b=book();
 for(const [id,kind,credit,debit] of [['a','transfer',person,'bank'],['b','manual',person,'bank'],['c','manual','bank',person],['d','income',person,'bank']]){
  b=dailyPost(b,{...base,id,kind,credit,debit});
 }
 assert.deepEqual(views(b),[['transfer','انتقال'],['income','دریافت'],['expense','پرداخت'],['income','دریافت']]);
 assert.deepEqual(accountReport(b,'bank').statement.map(r=>r.kind),['transfer','income','expense','income']);
});
test('credit sale, cheque and collection remain distinct and recognise revenue only once',()=>{
 const sale=dailyPost(book(),{...base,id:'sale',kind:'income',settlement:'credit',credit:'sales',debit:person});
 const cheque=addObligation(sale,{...base,time:'11:00',id:'cheque',title:'چک فروش گوشی',kind:'check',due,bank:'bank',counterpart:person,direction:'receive',number:'100001'});
 const paid=settleCheck(cheque,'cheque','settled','bank',due,'12:00');
 const original=structuredClone(paid);
 assert.deepEqual(views(paid),[['income','فروش نسیه'],['income','دریافت چک'],['income','وصول چک']]);
 assert.equal(personBalance(sale,'ali'),70000000n);
 assert.equal(personBalance(cheque,'ali'),0n);
 assert.equal(personBalance(paid,'ali'),0n);
 assert.equal(balances(validateBook(paid)).bank,70000000n);
 assert.equal(totals(paid).income,70000000n);
 assert.deepEqual(paid,original);
 const returned=settleCheck(cheque,'cheque','returned','',due,'12:00');
 assert.deepEqual(views(returned).at(-1),['expense','برگشت چک']);
 assert.equal(personBalance(returned,'ali'),70000000n);
});
test('loan instalments have explicit direction without recording principal as income',()=>{
 for(const direction of ['receive','pay']){
  const loan=addObligation(book(),{...base,direction,id:'loan',title:'وام',kind:'loan',due,count:7,fee:0,interval:1,counterpart:'bank',relatedAccount:person,opening:false});
  const b=settleInstallment(loan,'loan',0,'bank',due,'11:00');
  assert.deepEqual(views(b),direction==='pay'?[['expense','اعطای وام'],['income','دریافت قسط']]:[['income','دریافت وام'],['expense','پرداخت قسط']]);
  assert.equal(personBalance(b,'ali'),direction==='pay'?60000000n:-60000000n);
  assert.equal(totals(b).profit,0n);
 }
});
