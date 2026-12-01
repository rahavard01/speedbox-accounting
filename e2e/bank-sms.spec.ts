import {test,expect} from '@playwright/test';
import {readFile,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {derive,unseal} from '../src/vault.mjs';
test('mobile SMS stays local until a reviewed normal transaction is posted',async({browser})=>{
 const context=await browser.newContext({userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',viewport:{width:390,height:844},acceptDownloads:true});
 try{const page=await context.newPage();await page.goto('http://127.0.0.1:4173/');await page.getByRole('button',{name:'ساخت حساب جدید',exact:true}).click();
 await page.getByLabel('نام کاربری').fill('sms-local-test');await page.getByLabel('رمز عبور',{exact:true}).fill('test-password-1234');await page.getByLabel('تکرار رمز عبور',{exact:true}).fill('test-password-1234');await page.getByRole('button',{name:'ساخت حساب',exact:true}).click();await expect(page.getByRole('heading',{name:'داشبورد',exact:true})).toBeVisible();
 const quick=page.locator('.quick-strip .quick-sms');await expect(quick).toBeVisible();await expect(quick.locator('.quick-sms-count')).toHaveText('۰');await quick.click();await expect(page.getByRole('link',{name:'نصب شورتکات'})).toHaveAttribute('href','https://www.icloud.com/shortcuts/73641f95c3474223b1eafeda39b89116');await page.getByRole('button',{name:'راهنمای فعال‌سازی'}).click();await expect(page.getByText('iOS 27 و جدیدتر',{exact:true})).toBeVisible();await expect(page.getByText('iOS 26 و نسخه‌های قبلی دارای Run Immediately',{exact:true})).toBeVisible();await expect(page.getByText('Confirm Before Run',{exact:false})).toBeVisible();await page.getByRole('button',{name:'بستن راهنما'}).click();await expect(page.locator('#sms-pending')).toBeVisible();await expect(page.getByText('دریافت خودکار پیامک',{exact:true})).toHaveCount(0);
 await expect(page.getByText('کد اتصال محلی',{exact:false})).toHaveCount(0);await expect(page.getByLabel('واحد پیامک بدون واحد')).toHaveCount(0);
 await page.getByLabel('انتخاب فایل‌های پیامک',{exact:true}).setInputFiles({name:'sms-test.txt',mimeType:'text/plain',buffer:Buffer.from('MONEYBOX-SMS-V1\n2026-01-01T10:00:00+03:30\nبرداشت 50000 ریال')});await expect(page.locator('.sms-row')).toHaveCount(1);await page.getByRole('button',{name:'رد تراکنش پیامک'}).click();await expect(page.locator('.sms-row')).toHaveCount(0);
 const panel=page.locator('.sms-panel').filter({has:page.getByRole('heading',{name:'ورود دستی پیامک'})});await panel.getByLabel('حساب بانکی').selectOption('bank');
 await panel.getByLabel('متن پیامک بانکی').fill('رمز پویا 777777 مبلغ خرید 1000 تومان');await panel.getByRole('button',{name:'استخراج تراکنش'}).click();await expect(panel.getByRole('alert')).toBeVisible();
 const body='واریز مبلغ 3,105,010 ریال\nمانده: 10,000,000 ریال';await panel.getByLabel('متن پیامک بانکی').fill(body);await panel.getByRole('button',{name:'استخراج تراکنش'}).click();await expect(page.locator('.sms-row')).toHaveCount(1);await expect(panel.getByLabel('متن پیامک بانکی')).toHaveValue('');await page.getByRole('button',{name:'رفتن به داشبورد'}).click();await expect(quick.locator('.quick-sms-count')).toHaveText('۱');await quick.click();await expect(page.locator('.sms-row')).toHaveCount(1);
 await panel.getByLabel('متن پیامک بانکی').fill(body);await panel.getByRole('button',{name:'استخراج تراکنش'}).click();await expect(page.locator('.sms-row')).toHaveCount(1);
 await page.getByRole('button',{name:'بیشتر',exact:true}).click();await page.getByRole('button',{name:'تنظیمات',exact:true}).click();
 const backup=async()=>{const pending=page.waitForEvent('download');await page.getByRole('button',{name:'خروجی پشتیبان',exact:true}).click();const download=await pending;const raw=await readFile((await download.path())!,'utf8'),file=JSON.parse(raw),v=await derive('sms-local-test','test-password-1234'),book=await unseal(v,file.payload);expect(Object.keys(file).sort()).toEqual(['files','format','name','payload']);expect(raw).not.toContain('moneybox-sms');expect(JSON.stringify(book)).not.toContain('واریز مبلغ');return book};
 expect((await backup()).entries).toHaveLength(0);
 await page.getByRole('button',{name:'بیشتر',exact:true}).click();await page.getByRole('button',{name:'پیامک‌های بانکی',exact:true}).click();await expect(page.locator('.sms-row')).toHaveCount(1);
 await page.getByRole('button',{name:'بررسی و ثبت'}).click();const modal=page.getByRole('dialog',{name:'ثبت تراکنش'});await expect(modal.getByLabel('مبلغ (تومان)',{exact:true})).toHaveValue('310501');await modal.getByRole('button',{name:'دریافت از حساب',exact:true}).click();const picker=page.getByRole('dialog',{name:'انتخاب حساب — دریافت از حساب',exact:true});const group=picker.getByRole('button',{name:'درآمدها',exact:true});if(await group.getAttribute('aria-expanded')==='false')await group.click();await picker.getByRole('button',{name:'درآمد فروش',exact:true}).click();await modal.getByRole('button',{name:'ثبت دریافت',exact:true}).click();await expect(modal).toHaveCount(0);await expect(page.locator('.sms-row')).toHaveCount(0);
 await page.getByRole('button',{name:'رفتن به داشبورد'}).click();await expect(page.locator('.activity-row').first()).toContainText('درآمد فروش');await expect(page.locator('.activity-row').first()).not.toContainText('واریز مبلغ');await page.getByRole('button',{name:'بیشتر',exact:true}).click();await page.getByRole('button',{name:'تنظیمات',exact:true}).click();const final=await backup();expect(final.entries).toHaveLength(1);expect(final.entries[0].description).toBe('درآمد فروش');expect(final.entries[0].lines[0].debit).toBe(310501);expect(JSON.stringify(final.entries[0])).not.toContain('receivedAt');expect(JSON.stringify(final.entries[0])).not.toContain('eventId');
 }finally{await context.close()}
});

test('iPhone folder import reads all local SMS files, skips unrelated files and remembers rejected items',async({browser})=>{
 test.setTimeout(120000);
 const dir=await mkdtemp(join(tmpdir(),'moneybox-sms-'));
 const context=await browser.newContext({userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 27_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',viewport:{width:390,height:844}});
 try{
  for(let i=0;i<105;i++)await writeFile(join(dir,'SMS-'+i+'.txt'),'MONEYBOX-SMS-V1\n'+new Date(Date.UTC(2026,0,1,0,0,i)).toISOString()+'\nواریز: 10000 ریال');
  await writeFile(join(dir,'personal.txt'),'رمز پویا 777777');await writeFile(join(dir,'SMS-invalid.txt'),'not a shortcut file');
  const page=await context.newPage();await page.goto('http://127.0.0.1:4173/');
  await page.getByRole('button',{name:'ساخت حساب جدید',exact:true}).click();
  await page.getByLabel('نام کاربری').fill('sms-folder-test');await page.getByLabel('رمز عبور',{exact:true}).fill('test-password-1234');await page.getByLabel('تکرار رمز عبور',{exact:true}).fill('test-password-1234');await page.getByRole('button',{name:'ساخت حساب',exact:true}).click();await expect(page.getByRole('heading',{name:'داشبورد',exact:true})).toBeVisible();
  await page.locator('.quick-strip .quick-sms').click();
  const picker=page.getByLabel('انتخاب پوشه پیامک',{exact:true});
  await expect(picker).toHaveAttribute('webkitdirectory','');
  await picker.setInputFiles(dir);await expect(page.locator('.sms-row')).toHaveCount(105);
  await expect(page.locator('#sms-pending').getByRole('status')).toContainText('۱۰۵ تراکنش جدید');
  await expect(page.locator('#sms-pending').getByRole('status')).toContainText('۱ فایل نامعتبر');
  await page.getByRole('button',{name:'رد تراکنش پیامک'}).first().click();await expect(page.locator('.sms-row')).toHaveCount(104);
  await picker.setInputFiles(dir);await expect(page.locator('#sms-pending').getByRole('status')).toContainText('۱۰۵ مورد قبلاً بررسی شده');await expect(page.locator('.sms-row')).toHaveCount(104);
 }finally{await context.close();await rm(dir,{recursive:true,force:true})}
});

test('iPhone clipboard diagnostic is user initiated and never creates a transaction',async({browser})=>{
 const context=await browser.newContext({userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 27_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',viewport:{width:390,height:844}});
 try{
  await context.addInitScript(()=>{(window as any).clipboardReadCount=0;(window as any).clipboardTestValue='MONEYBOX-TEST-123';Object.defineProperty(navigator,'clipboard',{configurable:true,value:{readText:async()=>{(window as any).clipboardReadCount++;return (window as any).clipboardTestValue}}})});
  const page=await context.newPage();await page.goto('http://127.0.0.1:4173/');
  await page.getByRole('button',{name:'ساخت حساب جدید',exact:true}).click();
  await page.getByLabel('نام کاربری').fill('sms-clipboard-test');await page.getByLabel('رمز عبور',{exact:true}).fill('test-password-1234');await page.getByLabel('تکرار رمز عبور',{exact:true}).fill('test-password-1234');await page.getByRole('button',{name:'ساخت حساب',exact:true}).click();await expect(page.getByRole('heading',{name:'داشبورد',exact:true})).toBeVisible();
  await page.locator('.quick-strip .quick-sms').click();
  await expect(page.getByRole('link',{name:'اجرای شورتکات Test'})).toHaveAttribute('href','shortcuts://run-shortcut?name=Test');
  expect(await page.evaluate(()=>(window as any).clipboardReadCount)).toBe(0);
  await page.getByRole('button',{name:'آزمایش خواندن Clipboard'}).click();await expect(page.getByTestId('clipboard-test-result')).toHaveText('آزمایش Clipboard موفق بود.');
  await page.evaluate(()=>{(window as any).clipboardTestValue='PRIVATE-UNRELATED-TEXT'});
  await page.getByRole('button',{name:'آزمایش خواندن Clipboard'}).click();await expect(page.getByTestId('clipboard-test-result')).toHaveText('متن آزمایشی در Clipboard پیدا نشد.');
  await expect(page.locator('.sms-row')).toHaveCount(0);await expect(page.getByText('PRIVATE-UNRELATED-TEXT',{exact:true})).toHaveCount(0);
 }finally{await context.close()}
});
