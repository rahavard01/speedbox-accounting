import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyBook,post,makeEntry} from '../src/core.mjs';
import {accountReport,reportRange} from '../src/account-reports.mjs';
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
