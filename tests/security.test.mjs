import {test} from 'node:test';
import assert from 'node:assert/strict';
import {derive,deriveMaterial,sessionFromMaterial,seal,unseal} from '../src/vault.mjs';
import {wrapMaterial,unwrapMaterial,securityPreferences} from '../src/security.mjs';
import {emptyBook} from '../src/core.mjs';
test('PRF envelope unlocks the existing vault without storing a password or raw key',async()=>{
 const password='test secure password',name='device-lock-test',url='https://vault.test',binding={credential:'abc',origin:url,salt:'def'},secret=crypto.getRandomValues(new Uint8Array(32)),material=await deriveMaterial(name,password);
 const v=await derive(name,password),payload=await seal(v,emptyBook()),record=await wrapMaterial(name,url,binding,secret,material);
 assert.ok(!JSON.stringify(record).includes(password));assert.ok(!JSON.stringify(record).includes(Buffer.from(material).toString('base64')));
 const recovered=await unwrapMaterial(record,secret),restored=await sessionFromMaterial(name,recovered);
 assert.equal(restored.token,v.token);assert.deepEqual(await unseal(restored,payload),emptyBook());
 await assert.rejects(()=>unwrapMaterial(record,crypto.getRandomValues(new Uint8Array(32))));
 await assert.rejects(()=>unwrapMaterial({...record,name:'other-user'},secret));
 await assert.rejects(()=>unwrapMaterial({...record,url:'https://other.test'},secret));
 await assert.rejects(()=>unwrapMaterial({...record,binding:{...binding,credential:'different'}},secret));
 const ct=Buffer.from(record.ct,'base64');ct[0]^=1;await assert.rejects(()=>unwrapMaterial({...record,ct:ct.toString('base64')},secret));
 material.fill(0);recovered.fill(0);secret.fill(0);
});
test('default lock is immediate and preview masking is enabled',()=>assert.deepEqual(securityPreferences('none'),{delay:0,hidePreview:true}));
