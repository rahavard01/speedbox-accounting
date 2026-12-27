import {openAccounts} from './open-accounts';
import {test,expect} from '@playwright/test';
test('manual and background lock return to the remembered account and require the password',async({page})=>{
 await page.setViewportSize({width:1100,height:800});await openAccounts(page,'/');await page.getByRole('button',{name:'ساخت حساب جدید',exact:true}).click();
 await page.getByLabel('نام کاربری').fill('security-lock-test');await page.getByLabel('رمز عبور',{exact:true}).fill('strong lock test password');await page.getByLabel('تکرار رمز عبور',{exact:true}).fill('strong lock test password');await page.getByRole('button',{name:'ساخت حساب',exact:true}).click();
 await expect(page.getByRole('heading',{name:'داشبورد',exact:true})).toBeVisible();await page.getByRole('button',{name:'تنظیمات',exact:true}).click();await page.getByRole('button',{name:'قفل برنامه',exact:true}).click();
 await expect(page.getByText('ورود سریع با تأیید هویت دستگاه',{exact:true})).toHaveCount(0);await expect(page.locator('.security-preview')).toHaveCount(0);await expect(page.getByLabel('زمان قفل خودکار')).toHaveValue('0');await page.getByRole('button',{name:'قفل کردن برنامه'}).click();
 await expect(page.locator('.signin-returning')).toBeVisible();await expect(page.getByText('برنامه قفل است',{exact:true})).toHaveCount(0);await expect(page.getByLabel('نام کاربری')).toHaveCount(0);await expect(page.getByText('security-lock-test',{exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'باز کردن با تأیید هویت دستگاه'})).toHaveCount(0);await page.getByRole('button',{name:'رمز عبور را فراموش کرده‌ام'}).click();await expect(page.getByRole('heading',{name:'بازیابی رمز عبور',exact:true})).toBeVisible();await page.getByRole('button',{name:'انصراف',exact:true}).click();
 await page.getByLabel('رمز عبور',{exact:true}).fill('wrong password');await page.getByRole('button',{name:'ورود',exact:true}).click();await expect(page.getByRole('alert')).toBeVisible();
 await page.getByLabel('رمز عبور',{exact:true}).fill('strong lock test password');await page.getByRole('button',{name:'ورود',exact:true}).click();await expect(page.getByRole('heading',{name:'داشبورد',exact:true})).toBeVisible();
 await page.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=> 'hidden'});document.dispatchEvent(new Event('visibilitychange'));});
 await expect(page.getByRole('heading',{name:'داشبورد',exact:true})).toHaveCount(0);
 await page.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=> 'visible'});document.dispatchEvent(new Event('visibilitychange'));});
 await expect(page.locator('.signin-returning')).toBeVisible();
 await page.getByLabel('رمز عبور',{exact:true}).fill('strong lock test password');await page.getByRole('button',{name:'ورود',exact:true}).click();await expect(page.getByRole('heading',{name:'داشبورد',exact:true})).toBeVisible();
});

test('old device unlock envelope is discarded without removing the financial vault',async({page})=>{
 await openAccounts(page,'/');await page.getByRole('button',{name:'ساخت حساب جدید',exact:true}).click();
 await page.getByLabel('نام کاربری').fill('legacy-device-lock');await page.getByLabel('رمز عبور',{exact:true}).fill('strong lock test password');await page.getByLabel('تکرار رمز عبور',{exact:true}).fill('strong lock test password');await page.getByRole('button',{name:'ساخت حساب',exact:true}).click();
 await expect(page.getByRole('heading',{name:'داشبورد',exact:true})).toBeVisible();
 await page.evaluate(async()=>{const db=await new Promise<IDBDatabase>((resolve,reject)=>{const req=indexedDB.open('speedbox-accounting',1);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});await new Promise<void>((resolve,reject)=>{const tx=db.transaction('state','readwrite');tx.objectStore('state').put({v:1},'quick-unlock:legacy-device-lock');tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error)});db.close()});
 await page.reload();await expect(page.locator('.signin-returning')).toBeVisible();
 const state=await page.evaluate(async()=>{const db=await new Promise<IDBDatabase>((resolve,reject)=>{const req=indexedDB.open('speedbox-accounting',1);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});const result=await new Promise<{quick:boolean,vault:boolean}>((resolve,reject)=>{const tx=db.transaction('state'),store=tx.objectStore('state'),quick=store.get('quick-unlock:legacy-device-lock'),vault=store.get('vault:legacy-device-lock');tx.oncomplete=()=>resolve({quick:!!quick.result,vault:!!vault.result});tx.onerror=()=>reject(tx.error)});db.close();return result});expect(state).toEqual({quick:false,vault:true});
 await page.getByLabel('رمز عبور',{exact:true}).fill('strong lock test password');await page.getByRole('button',{name:'ورود',exact:true}).click();await expect(page.getByRole('heading',{name:'داشبورد',exact:true})).toBeVisible();
});

test('never survives reload but manual lock revokes device session',async({page})=>{
 await openAccounts(page,'/');await page.getByRole('button',{name:'ساخت حساب جدید',exact:true}).click();await page.getByLabel('نام کاربری').fill('resume-device');await page.getByLabel('رمز عبور',{exact:true}).fill('strong device password');await page.getByLabel('تکرار رمز عبور',{exact:true}).fill('strong device password');await page.getByRole('button',{name:'ساخت حساب',exact:true}).click();
 await page.getByRole('button',{name:'تنظیمات',exact:true}).click();await page.getByRole('button',{name:'قفل برنامه',exact:true}).click();const pref=page.getByLabel('زمان قفل خودکار');await pref.selectOption('-1');await expect(pref).toBeEnabled();await page.addInitScript(()=>{(window as any).__loginFlash=false;new MutationObserver(()=>{if(document.querySelector('.signin-form'))(window as any).__loginFlash=true}).observe(document,{childList:true,subtree:true})});await page.reload();await expect(page.getByRole('heading',{name:'داشبورد',exact:true})).toBeVisible();expect(await page.evaluate(()=>(window as any).__loginFlash)).toBe(false);
 await page.getByRole('button',{name:'تنظیمات',exact:true}).click();await page.getByRole('button',{name:'قفل برنامه',exact:true}).click();await page.getByRole('button',{name:'قفل کردن برنامه'}).click();await expect(page.locator('.signin-returning')).toBeVisible();await page.reload();await expect(page.locator('.signin-returning')).toBeVisible();
});
