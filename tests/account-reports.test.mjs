import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyBook,post,makeEntry,reverse} from '../src/core.mjs';
import {accountReport,reportRange} from '../src/account-reports.mjs';
import {transactionDisplay,statementMovement} from '../src/transaction-display.mjs';
test('account report preserves opening, period movement and running balance',()=>{
 let b=emptyBook();for(const [id,date,amount,debit,credit] of [['a','2026-01-01',100,'bank','sales'],['b','2026-02-01',50,'bank','sales'],['c','2026-02-02',20,'expense','bank']])b=post(b,makeEntry({id,date,amount,debit,credit,description:id}));
 const r=accountReport(b,'bank','2026-02-01','2026-02-02');
 assert.deepEqual([r.opening,r.debit,r.credit,r.closing],[100n,50n,20n,130n]);assert.deepEqual(r.statement.map(x=>x.balance),[150n,130n]);
 const all=accountReport(b,'','2026-02-01','2026-02-02');assert.equal(all.income,50n);assert.equal(all.expense,20n);assert.equal(all.closing,0n);
 assert.deepEqual(reportRange('week','2026-12-02'),['2026-11-28','2026-12-02']);
});

test('person without posted person account appears and linked cash entry does not create debt',()=>{
 const b={...emptyBook(),contacts:[{id:'p',name:'Person',kind:'سایر',phone:''}]};
 const next=post(b,makeEntry({id:'tag',date:'2026-01-02',amount:100,debit:'bank',credit:'sales',description:'tagged',contact:'p'}));
 const report=accountReport(next,'person:p');
 assert.equal(report.statement.length,1);assert.equal(report.statement[0].amount,100n);assert.equal(report.statement[0].relatedOnly,true);assert.equal(report.closing,0n);
 assert.equal(report.groups[0].rows[0].account.name,'Person');
});

test('debtor and creditor reports include signed personal balances and hide corrected same-period pairs',()=>{
 let b={...emptyBook(),contacts:[{id:'d',name:'Debtor',kind:'سایر',phone:''},{id:'c',name:'Creditor',kind:'سایر',phone:''}]};
 b.accounts.push({id:'person:d',name:'Debtor',type:'asset',personId:'d'},{id:'person:c',name:'Creditor',type:'asset',personId:'c'});
 b=post(b,makeEntry({id:'sale',date:'2026-01-01',amount:100,debit:'person:d',credit:'sales',description:'sale'}));
 b=post(b,makeEntry({id:'buy',date:'2026-01-01',amount:40,debit:'expense',credit:'person:c',description:'buy'}));
 b=reverse(b,'sale','reverse','2026-01-01','10:00');
 b=post(b,makeEntry({id:'edit',date:'2026-01-01',amount:120,debit:'person:d',credit:'sales',description:'edited'}));
 const debtor=accountReport(b,'group:debtor'),creditor=accountReport(b,'group:creditor');
 assert.equal(debtor.groups.find(g=>g.id==='debtor').closing,120n);assert.equal(creditor.groups.find(g=>g.id==='creditor').closing,40n);
 assert.equal(accountReport(b,'receivable').closing,120n);assert.deepEqual(debtor.statement.map(r=>r.id),['edit']);
});

test('person statements label sales and receipts without changing actual debit and credit',()=>{
 let b={...emptyBook(),contacts:[{id:'p',name:'Person',kind:'سایر',phone:''}]};
 b.accounts.push({id:'person:p',name:'Person',type:'asset',personId:'p'},{id:'vpn',name:'VPN',type:'revenue',parent:'sales'});
 b=post(b,makeEntry({id:'sale',date:'2026-01-01',amount:100,debit:'person:p',credit:'vpn',description:'VPN'}));
 b=post(b,makeEntry({id:'receipt',date:'2026-01-02',amount:60,debit:'bank',credit:'person:p',description:'Person'}));
 const r=accountReport(b,'person:p');assert.deepEqual(r.statement.map(x=>[x.description,x.debit,x.credit,x.balance]),[['فروش VPN',100n,0n,100n],['دریافت',0n,60n,40n]]);
});

test('shared transaction headings and signed movements preserve source records and balances',()=>{
 let b={...emptyBook(),contacts:[{id:'p',name:'شخص نمونه',kind:'سایر',phone:''}]};
 b.accounts.push({id:'person:p',name:'شخص نمونه',type:'asset',personId:'p'},{id:'vpn',name:'VPN',type:'revenue',parent:'sales'});
 const sale=makeEntry({id:'sale',date:'2026-01-01',amount:100,debit:'person:p',credit:'vpn',description:'VPN'});
 const receipt={...makeEntry({id:'receipt',date:'2026-01-02',amount:60,debit:'bank',credit:'person:p',description:'شخص نمونه'}),operation:'income'};
 b=post(post(b,sale),receipt);
 assert.deepEqual(transactionDisplay(b,sale),{title:'دریافت',from:'VPN',to:'شخص نمونه',route:'از VPN به شخص نمونه',note:''});
 const r=accountReport(b,'person:p');assert.deepEqual(r.statement.map(x=>statementMovement(x)),[100n,-60n]);assert.equal(r.closing,40n);
 assert.equal(b.entries[0].description,'VPN');assert.equal(transactionDisplay(b,{...receipt,description:'توضیح اختصاصی'}).note,'توضیح اختصاصی');
 const bank=accountReport(b,'bank');assert.equal(statementMovement(bank.statement[0]),60n);
 const sales=accountReport(b,'vpn');assert.equal(statementMovement(sales.statement[0],true),100n);
 assert.equal(statementMovement({relatedOnly:true,title:'پرداخت',amount:20n}),-20n);
});
