import test from 'node:test'
import assert from 'node:assert/strict'
import {emptyBook} from '../src/core.mjs'
import {sessionFromMaterial} from '../src/vault.mjs'
import {checkWorkspace,pack,unpack,reconcile} from '../src/workspace.mjs'

const account=label=>({label,id:crypto.randomUUID(),epoch:crypto.randomUUID(),book:emptyBook()})
const list=(...accounts)=>({format:'moneybox-collection-v1',accounts})
test('new accounts and renamed accounts converge without duplicating a ledger',()=>{
 const a=account('Main'),b=account('Business'),c=account('Travel')
 const doc=reconcile(list({...a,label:'New'},c),list(a,b),[a])
 assert.deepEqual(doc.accounts.map(x=>x.label),['New','Business','Travel'])
 assert.equal(doc.accounts[0].id,a.id)
 assert.throws(()=>reconcile(list({...a,label:'Local'}),list({...a,label:'Cloud'}),[a]))
})
test('a remote deletion does not come back as a local addition',()=>{
 const a=account('Main'),b=account('Business')
 assert.deepEqual(reconcile(list(a,b),list(a),[a,b]).accounts.map(x=>x.id),[a.id])
 assert.throws(()=>reconcile(list(a),list(b),[a,b]))
})
test('replacement supersedes old data in either direction and rejects conflicting resets',()=>{
 const old=account('Main'),next={...old,epoch:crypto.randomUUID()}
 assert.deepEqual(reconcile(list(next),list(old),[old]),list(next))
 assert.deepEqual(reconcile(list(old),list(next),[old]),list(next))
 assert.throws(()=>reconcile(list(next),list({...next,epoch:crypto.randomUUID()}),[old]))
})
test('rejects duplicate names, identifiers and invalid books before any write',()=>{
 const a=account('Main')
 for(const b of [account('main'),{...a,label:'New'},{...account('Other'),book:null}])
  assert.throws(()=>checkWorkspace(list(a,b)))
})
test('encrypted multi-account payload round trips only with its own key and identity',async()=>{
 const v=await sessionFromMaterial('test-cloud',crypto.getRandomValues(new Uint8Array(64)))
 const doc=list(account('حساب شخصی'),account('Travel'))
 const p=await pack(v,doc)
 assert.deepEqual(await unpack(v,p),doc)
 assert.ok(!JSON.stringify(p).includes('Travel'))
 await assert.rejects(unpack({...v,id:v.id+'x'},p))
 await assert.rejects(unpack(v,{...p,ct:p.ct.slice(4)}))
})
