import {test} from 'node:test';
import assert from 'node:assert/strict';
import {securityPreferences,updateSecurityPreferences} from '../src/security.mjs';
test('lock default is immediate, legacy preview preference is ignored',()=>{
 const original=globalThis.localStorage;
 const values=new Map();
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)}});
 try{
 assert.deepEqual(securityPreferences('none'),{delay:0});
 values.set('moneybox-security:user',JSON.stringify({delay:60,hidePreview:true}));
 assert.deepEqual(securityPreferences('user'),{delay:60});
 assert.deepEqual(updateSecurityPreferences('user',{delay:300,hidePreview:true}),{delay:300});
 assert.equal(values.get('moneybox-security:user'),'{"delay":300}');
 assert.deepEqual(updateSecurityPreferences('user',{delay:123}),{delay:0});assert.deepEqual(updateSecurityPreferences('user',{delay:-1}),{delay:-1});
 }finally{if(original===undefined)delete globalThis.localStorage;else Object.defineProperty(globalThis,'localStorage',{configurable:true,value:original})}
});
