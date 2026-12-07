import {test} from 'node:test';import assert from 'node:assert/strict';import {emptyBook,validateBook} from '../src/core.mjs';import {addObligation,settleCheck,settleInstallment} from '../src/obligations.mjs';import {createReminders,reminderRows,reminderAlarmTimes,reminderNotificationItems,dismissCompletedObligationReminder} from '../src/reminders.mjs';
import {mergeBooks} from '../src/vault.mjs';
const time=(d,t='12:00')=>new Date(d+'T'+t+':00').getTime();
test('one source for due counter and lists, exact time, completed and archived rows',()=>{let b=emptyBook();b.reminders=[{id:'early',title:'early',date:'2026-12-07',time:'09:00'},{id:'late',title:'late',date:'2026-12-07',time:'21:00'},{id:'done',title:'done',date:'2026-12-06',done:true},{id:'archived',title:'archived',date:'2026-12-06',archived:true}];const rows=reminderRows(b,time('2026-12-07'));assert.deepEqual(rows.map(r=>[r.sourceId,r.status]),[['early','due'],['late','waiting'],['done','done']]);});
test('checks and installments use obligation settlement state',()=>{let b=emptyBook();const shared={title:'test',direction:'pay',amount:1200,date:'2026-12-01',time:'12:00',due:'2026-12-05',notes:'',contact:''};b=addObligation(b,{...shared,id:'check-1',kind:'check',number:'1',bank:'bank',counterpart:'expense'});b=addObligation(b,{...shared,id:'loan-1',kind:'loan',direction:'receive',counterpart:'bank',count:2,interval:1,fee:0,opening:false});let rows=reminderRows(b,time('2026-12-07'));assert.equal(rows.filter(r=>r.status==='due').length,2);assert.equal(rows.find(r=>r.source==='installment').obligationId,'loan-1');b=settleCheck(b,'check-1','settled','bank','2026-12-07','12:00');b=settleInstallment(b,'loan-1',0,'bank','2026-12-07','12:00');assert.equal(reminderRows(b,time('2026-12-07')).filter(r=>r.status==='due').length,0);});
test('repeat reminders are valid and total amount is conserved',()=>{const x={id:'series',title:'general',date:'2026-12-07',time:'12:30',direction:'pay',amount:100,mode:'total',count:3,interval:1,repeat:'week'};const b=validateBook(createReminders(emptyBook(),x));assert.deepEqual(b.reminders.map(r=>r.date),['2026-12-07','2026-12-14','2026-12-21']);assert.equal(b.reminders.reduce((n,r)=>n+r.amount,0),100);assert.equal(validateBook(createReminders(emptyBook(),{...x,direction:'none',count:1,amount:0})).reminders[0].amount,0)});

test('notification schedule groups duplicates and excludes settled, archived and past alarms',()=>{
 const b=emptyBook(),now=time('2026-12-07','12:00');
 b.reminders=[{id:'a',title:'a',date:'2026-12-08',time:'14:30'},{id:'b',title:'b',date:'2026-12-08',time:'14:30'},{id:'c',title:'c',date:'2026-12-09',time:'14:30',done:true},{id:'d',title:'d',date:'2026-12-06',time:'09:00'},{id:'e',title:'e',date:'2026-12-09',time:'14:30',archived:true}];
 assert.deepEqual(reminderAlarmTimes(b,'due',now),[time('2026-12-08','14:30')]);
 assert.deepEqual(reminderAlarmTimes(b,'day',now),[time('2026-12-07','14:30'),time('2026-12-08','14:30')]);
});
 test('individual notification items preserve simultaneous reminders',()=>{const b=emptyBook();b.reminders=[{id:'one',title:'one',date:'2026-12-08',time:'14:30'},{id:'two',title:'two',date:'2026-12-08',time:'14:30'}];const rows=reminderNotificationItems(b,'due',time('2026-12-07'));assert.equal(rows.length,2);assert.notEqual(rows[0].row.id,rows[1].row.id)});

test('dismiss completed obligation reminders without modifying financial data; sync preserves markers',()=>{
 let b=emptyBook();const shared={title:'test',direction:'pay',amount:1200,date:'2026-12-01',time:'12:00',due:'2026-12-05',notes:'',contact:''};
 b=addObligation(b,{...shared,id:'check-1',kind:'check',number:'1',bank:'bank',counterpart:'expense'});
 b=addObligation(b,{...shared,id:'loan-1',kind:'loan',direction:'receive',counterpart:'bank',count:2,interval:1,fee:0,opening:false});
 const now=time('2026-12-07');assert.throws(()=>dismissCompletedObligationReminder(b,'check:check-1',now));
 b=settleCheck(b,'check-1','returned','bank','2026-12-07','12:00');b=settleInstallment(b,'loan-1',0,'bank','2026-12-07','12:00');
 const rows=reminderRows(b,now),check=rows.find(r=>r.source==='check'),paid=rows.find(r=>r.source==='installment'&&r.status==='done'),pending=rows.find(r=>r.source==='installment'&&r.status!=='done');
 assert.throws(()=>dismissCompletedObligationReminder(b,pending.id,now));
 const x=validateBook(dismissCompletedObligationReminder(b,check.id,now)),y=validateBook(dismissCompletedObligationReminder(b,paid.id,now));
 const merged=mergeBooks(x,y);for(const key of ['accounts','entries','obligations']){const sort=arr=>[...arr].sort((a,b)=>a.id.localeCompare(b.id));assert.deepEqual(sort(merged[key]),sort(b[key]))}
 assert.deepEqual(reminderRows(merged,now).map(r=>r.id),[pending.id]);
 assert.deepEqual(mergeBooks(merged,b),merged);assert.deepEqual(mergeBooks(x,dismissCompletedObligationReminder(b,check.id,now)),mergeBooks(x,x));
 assert.deepEqual(reminderRows(validateBook(JSON.parse(JSON.stringify(merged))),now).map(r=>r.id),[pending.id]);
});
