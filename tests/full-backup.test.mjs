import test from 'node:test'
import assert from 'node:assert/strict'
import {emptyBook,makeEntry,post} from '../src/core.mjs'
import {makeAttachment} from '../src/attachments.mjs'
import {derive} from '../src/vault.mjs'
import {encodeFull,decodeFull,restoredCollection} from '../src/full-backup.mjs'

const account=label=>({label,id:crypto.randomUUID(),epoch:crypto.randomUUID(),book:emptyBook()})
const list=(...accounts)=>({format:'moneybox-collection-v1',accounts})
const entry=id=>makeEntry({id,date:'2026-01-02',description:id,amount:50,debit:'bank',credit:'cash'})
test('complete merge matches IDs, protects namesakes, retains current-only accounts and is idempotent',()=>{
 const a=account('Original'),b=account('Shop'),c=account('Third')
 const old={...a,book:post(a.book,entry('old'))},now={...a,label:'Renamed',book:post(a.book,entry('new'))}
 const backup=list(old,b),current=list(now,c,account('Shop'))
 const merged=restoredCollection(current,backup,'merge')
 assert.deepEqual(merged.accounts.map(a=>a.label),['Renamed','Third','Shop','Shop (2)'])
 assert.equal(merged.accounts[0].book.entries.length,2)
 assert.deepEqual(restoredCollection(merged,backup,'merge'),merged)
 const replaced=restoredCollection(current,backup,'replace')
 assert.deepEqual(replaced.accounts.map(a=>a.id),[a.id,b.id])
 assert.notEqual(replaced.accounts[0].epoch,old.epoch)
 assert.deepEqual(replaced.accounts[0].book,old.book)
})
test('full file protects metadata, authenticates the complete set and round-trips the attachments',async()=>{
 const pass='example-test-password'
 const bytes=new TextEncoder().encode('%PDF-receipt')
 const doc=list(account('Ledger A'),account('Ledger B'),account('Ledger C'))
 for(const a of doc.accounts){
  const file=await makeAttachment('receipt.pdf',bytes)
  a.book=post(a.book,{...entry(a.label),attachments:[file]})
 }
 const key=await derive('backup-'+crypto.randomUUID(),pass)
 const file=await encodeFull({doc,bytes:()=>bytes.slice()},key)
 assert.doesNotMatch(await file.text(),/Ledger|receipt/)
 const source=await decodeFull(file,pass)
 assert.deepEqual(source.doc.accounts.map(a=>a.label),doc.accounts.map(a=>a.label))
 for(const a of source.doc.accounts)assert.deepEqual(await source.bytes(a.id,a.book.entries[0].attachments[0]),bytes)
 await assert.rejects(decodeFull(file,'incorrect'))
 const lines=(await file.text()).split('\n')
 lines.splice(2,2)
 await assert.rejects(decodeFull(new Blob([lines.join('\n')]),key))
})
