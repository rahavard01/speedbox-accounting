import {openAccounts} from './open-accounts';
import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {derive,unseal} from '../src/vault.mjs';
test('mobile SMS stays local until a reviewed normal transaction is posted',async({browser})=>{
 const context=await browser.newContext({userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',viewport:{width:390,height:844},acceptDownloads:true});
 try{const page=await context.newPage();await openAccounts(page,'http://127.0.0.1:4173/');await page.getByRole('button',{name:'ساخت حساب جدید',exact:true}).click();
 await page.getByLabel('نام کاربری').fill('sms-local-test');await page.getByLabel('رمز عبور',{exact:true}).fill('test-password-1234');await page.getByLabel('تکرار رمز عبور',{exact:true}).fill('test-password-1234');await page.getByRole('button',{name:'ساخت حساب',exact:true}).click();await expect(page.getByRole('heading',{name:'داشبورد',exact:true})).toBeVisible();
 const quick=page.locator('.dashboard-sms-card');await expect(quick).toBeVisible();await expect(quick.locator('.quick-sms-count')).toHaveText('۰');await quick.click();await expect(page.getByRole('link',{name:'نصب شورتکات'})).toHaveAttribute('href','https://www.icloud.com/shortcuts/fb5da3085bf44696a48a6f60c30b5d3d');await page.getByRole('button',{name:'راهنمای فعال‌سازی'}).click();await expect(page.getByText('پیامک‌های ۷ روز اخیر',{exact:false})).toBeVisible();await page.getByRole('button',{name:'بستن راهنما'}).click();await expect(page.locator('#sms-pending')).toBeVisible();await expect(page.getByText('دریافت خودکار پیامک',{exact:true})).toHaveCount(0);
 await expect(page.getByText('کد اتصال محلی',{exact:false})).toHaveCount(0);await expect(page.getByLabel('واحد پیامک بدون واحد')).toHaveCount(0);
 await expect(page.getByLabel('انتخاب فایل‌های پیامک',{exact:true})).toHaveCount(0);
 const panel=page.locator('.sms-panel').filter({has:page.getByRole('heading',{name:'ورود دستی پیامک'})});await panel.getByLabel('حساب بانکی').selectOption('bank');
 await panel.getByLabel('متن پیامک بانکی').fill('رمز پویا 777777 مبلغ خرید 1000 تومان');await panel.getByRole('button',{name:'استخراج تراکنش'}).click();await expect(panel.getByRole('alert')).toBeVisible();
 const body='واریز مبلغ 3,105,010 ریال\nمانده: 10,000,000 ریال';await panel.getByLabel('متن پیامک بانکی').fill(body);await panel.getByRole('button',{name:'استخراج تراکنش'}).click();await expect(page.locator('.sms-row')).toHaveCount(1);await expect(panel.getByLabel('متن پیامک بانکی')).toHaveValue('');await page.getByRole('button',{name:'رفتن به داشبورد'}).click();await expect(quick.locator('.quick-sms-count')).toHaveText('۱');await quick.click();await expect(page.locator('.sms-row')).toHaveCount(1);
 await panel.getByLabel('متن پیامک بانکی').fill(body);await panel.getByRole('button',{name:'استخراج تراکنش'}).click();await expect(page.locator('.sms-row')).toHaveCount(1);
 await page.getByRole('button',{name:'تنظیمات',exact:true}).click();
 const backup=async()=>{const pending=page.waitForEvent('download');if(await page.locator('#backup-area .access-link').getAttribute('aria-expanded')==='false')await page.getByRole('button',{name:'پشتیبان‌گیری و بازیابی',exact:true}).click();await page.getByRole('button',{name:'ذخیره فایل پشتیبان',exact:true}).click();await page.getByRole('button',{name:'ذخیره فایل',exact:true}).click();await page.getByRole('button',{name:'بستن',exact:true}).click();const download=await pending;const raw=await readFile((await download.path())!,'utf8'),file=JSON.parse(raw),v=await derive('sms-local-test','test-password-1234'),book=await unseal(v,file.payload);expect(Object.keys(file).sort()).toEqual(['files','format','name','payload']);expect(raw).not.toContain('moneybox-sms');expect(JSON.stringify(book)).not.toContain('واریز مبلغ');return book};
 expect((await backup()).entries).toHaveLength(0);
 await page.getByRole('button',{name:'منو',exact:true}).click();await page.getByRole('button',{name:'پیامک‌های بانکی',exact:true}).click();await expect(page.locator('.sms-row')).toHaveCount(1);
 await page.getByRole('button',{name:'بررسی و ثبت'}).click();const modal=page.getByRole('dialog',{name:'ثبت تراکنش'});await expect(modal.getByLabel('مبلغ (تومان)',{exact:true})).toHaveValue('310٬501');await modal.getByRole('button',{name:'دریافت از حساب',exact:true}).click();const picker=page.getByRole('dialog',{name:'انتخاب حساب — دریافت از حساب',exact:true});const group=picker.getByRole('button',{name:'درآمدها',exact:true});if(await group.getAttribute('aria-expanded')==='false')await group.click();await picker.getByRole('button',{name:'درآمد فروش',exact:true}).click();await modal.getByRole('button',{name:'ثبت دریافت',exact:true}).click();await expect(modal).toHaveCount(0);await expect(page.locator('.sms-row')).toHaveCount(0);
 await page.getByRole('button',{name:'رفتن به داشبورد'}).click();await expect(page.locator('.activity-row').first()).toContainText('درآمد فروش');await expect(page.locator('.activity-row').first()).not.toContainText('واریز مبلغ');await page.getByRole('button',{name:'تنظیمات',exact:true}).click();const final=await backup();expect(final.entries).toHaveLength(1);expect(final.entries[0].description).toBe('درآمد فروش');expect(final.entries[0].lines[0].debit).toBe(310501);expect(JSON.stringify(final.entries[0])).not.toContain('receivedAt');expect(JSON.stringify(final.entries[0])).not.toContain('eventId');
 }finally{await context.close()}
});

test('single iPhone import button reads clipboard only on the explicit return tap; desktop shows queue',async({browser})=>{
 const context=await browser.newContext({userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 27_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',viewport:{width:390,height:844}});
 try{
  const body=Buffer.from('واریز: 10000 ریال').toString('base64'),line='2026-01-01T10:00:00+03:30|'+body+'|'+'a'.repeat(64),line2='2026-01-01T10:01:00+03:30|'+body+'|'+'b'.repeat(64),value='MONEYBOX-SMS\n'+line+'\n'+line+'\n'+line2;
  await context.addInitScript(v=>{(window as any).clipboardReadCount=0;Object.defineProperty(navigator,'clipboard',{configurable:true,value:{readText:async()=>{(window as any).clipboardReadCount++;return v}}});sessionStorage.setItem('moneybox-sms-launch:sms-clipboard-test',String(Date.now()))},value);
  const page=await context.newPage();await openAccounts(page,'http://127.0.0.1:4173/');
  await page.getByRole('button',{name:'ساخت حساب جدید',exact:true}).click();
  await page.getByLabel('نام کاربری').fill('sms-clipboard-test');await page.getByLabel('رمز عبور',{exact:true}).fill('test-password-1234');await page.getByLabel('تکرار رمز عبور',{exact:true}).fill('test-password-1234');await page.getByRole('button',{name:'ساخت حساب',exact:true}).click();await expect(page.getByRole('heading',{name:'داشبورد',exact:true})).toBeVisible();
  await page.locator('.dashboard-sms-card').click();
  expect(await page.evaluate(()=>(window as any).clipboardReadCount)).toBe(0);
  await page.getByRole('button',{name:'ورود تراکنش‌ها',exact:true}).click();await expect(page.locator('.sms-row')).toHaveCount(2);await expect(page.locator('#sms-pending').getByRole('status')).toContainText('۱ مورد قبلاً بررسی شده');
  await expect(page.locator('.sms-row').first()).not.toContainText('انتخاب حساب لازم است');
  await expect(page.locator('.sms-date-time').first()).toHaveAttribute('dir','ltr');
  await expect(page.locator('.sms-date-time bdi').first()).toHaveText('۱۴۰۴/۱۰/۱۱');
  await page.getByRole('button',{name:'حذف همه',exact:true}).click();
  await page.getByRole('button',{name:'انصراف',exact:true}).click();await expect(page.locator('.sms-row')).toHaveCount(2);
  await page.getByRole('button',{name:'حذف همه',exact:true}).click();
  await page.getByRole('button',{name:'تأیید حذف همه',exact:true}).click();await expect(page.locator('.sms-row')).toHaveCount(0);
  await page.evaluate(()=>sessionStorage.setItem('moneybox-sms-launch:sms-clipboard-test',String(Date.now())));
  await page.getByRole('button',{name:'رفتن به داشبورد'}).click();await page.locator('.dashboard-sms-card').click();
  await page.getByRole('button',{name:'ورود تراکنش‌ها',exact:true}).click();await expect(page.locator('#sms-pending').getByRole('status')).toContainText('۳ مورد قبلاً بررسی شده');await expect(page.locator('.sms-row')).toHaveCount(0);
 }finally{await context.close()}
});
