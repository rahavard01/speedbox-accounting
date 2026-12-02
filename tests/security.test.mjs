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

test('device session expiry respects delay, never and manual revocation',async()=>{
 const {markDeviceActivity,clearDeviceActivity,resumeAllowed}=await import('../src/security.mjs');
 const original=globalThis.localStorage,values=new Map();Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)}});
 try{updateSecurityPreferences('test',{delay:300});markDeviceActivity('test',1000);assert.equal(resumeAllowed('test',121000),true);assert.equal(resumeAllowed('test',301000),false);assert.equal(resumeAllowed('test',999),false);updateSecurityPreferences('test',{delay:-1});assert.equal(resumeAllowed('test',999999999),true);clearDeviceActivity('test');assert.equal(resumeAllowed('test',999999999),false);markDeviceActivity('test',1000);updateSecurityPreferences('test',{delay:0});assert.equal(resumeAllowed('test',1001),false)}finally{if(original===undefined)delete globalThis.localStorage;else Object.defineProperty(globalThis,'localStorage',{configurable:true,value:original})}
});
