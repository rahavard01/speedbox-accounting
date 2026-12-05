import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyBook,makeEntry,post} from '../src/core.mjs';
import {mergeBooks,derive,seal,unseal} from '../src/vault.mjs';
import {smsEntryId,dismissSmsQueue} from '../src/sms-queue.mjs';
const id='a'.repeat(64),row={id,entryId:smsEntryId(id),kind:'income',amount:150000,receivedAt:Date.UTC(2026,0,1),account:'',source:'ios'};
test('encrypted cloud queue merges and rejected/posted rows never return',async()=>{
 const a={...emptyBook(),smsQueue:[row]},b={...emptyBook(),smsQueue:[{id,done:true}]};
 assert.deepEqual(mergeBooks(a,b).smsQueue,[{id,done:true}]);assert.deepEqual(mergeBooks(b,a).smsQueue,[{id,done:true}]);
 const posted=post(a,makeEntry({id:row.entryId,date:'2026-01-01',description:'تست',amount:row.amount,debit:'bank',credit:'sales'}));
 assert.deepEqual(mergeBooks(a,posted).smsQueue,[{id,done:true}]);
 assert.equal(mergeBooks(posted,posted).entries.length,1);
 const v=await derive('sms-queue-test','test-password');assert.deepEqual((await unseal(v,await seal(v,a))).smsQueue,[row]);
 await assert.rejects(()=>seal(v,{...a,smsQueue:[{...row,raw:'private'}]}));
});

test('offline dismissal of one or all selected SMS preserves entries and prevents stale imports',async()=>{
 const id2='b'.repeat(64),id3='c'.repeat(64),row2={...row,id:id2,entryId:smsEntryId(id2)},row3={...row,id:id3,entryId:smsEntryId(id3)};
 const original={...emptyBook(),smsQueue:[row,row2,row3]};
 const posted=post(original,makeEntry({id:'manual-entry',date:'2026-01-01',description:'تست',amount:1500,debit:'bank',credit:'sales'}));
 const one=dismissSmsQueue(posted,[id]);
 assert.deepEqual(one.smsQueue,[{id,done:true},row2,row3]);assert.equal(one.entries,posted.entries);
 const all=dismissSmsQueue(one,[id,id2,id3,'d'.repeat(64)]);
 assert.deepEqual(all.smsQueue,[{id,done:true},{id:id2,done:true},{id:id3,done:true}]);assert.deepEqual(all.entries,posted.entries);
 assert.equal(dismissSmsQueue(all,[id]),all);
 assert.deepEqual(mergeBooks(posted,all).smsQueue,all.smsQueue);
 assert.deepEqual(mergeBooks(all,posted).smsQueue,all.smsQueue);
 const v=await derive('sms-dismiss-test','test-password');assert.deepEqual((await unseal(v,await seal(v,all))).smsQueue,all.smsQueue);
});
