import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyBook,makeEntry,post} from '../src/core.mjs';
import {mergeBooks,derive,seal,unseal} from '../src/vault.mjs';
import {smsEntryId} from '../src/sms-queue.mjs';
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
