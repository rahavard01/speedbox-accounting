import { openAccounts } from './open-accounts';
import { test, expect } from '@playwright/test';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import worker from '../worker/index.mjs';
import type { Browser, Page } from '@playwright/test';
async function cloudPair(browser: Browser, run: (a: Page, b: Page) => Promise<void>) {
  test.setTimeout(180000);
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../worker/migrations/0001_vault.sql', import.meta.url), 'utf8'));
  db.exec(readFileSync(new URL('../worker/migrations/0002_reminder_push.sql', import.meta.url), 'utf8'));
  const env = {
    TURNSTILE_SITE_KEY: 'test-site-key',
    TURNSTILE_SECRET_KEY: 'test-secret',
    REGISTRATION_LIMIT: { limit: async () => ({ success: true }) },
    DB: {
      batch: async (items:any[]) => Promise.all(items.map(item=>item.run())),
      prepare(sql: string) {
        const stmt = db.prepare(sql);
        return {
          bind(...args: any[]) {
            return {
              all: async () => ({results:stmt.all(...args)}),
              first: async () => stmt.get(...args),
              run: async () => ({ meta: { changes: stmt.run(...args).changes } }),
            };
          },
        };
      },
    },
    ASSETS: { fetch: async () => new Response('static') },
  };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input: any, init: any) =>
    String(input) === 'https://challenges.cloudflare.com/turnstile/v0/siteverify'
      ? new Response(JSON.stringify({ success: true, hostname: 'vault.test', action: 'register' }))
      : originalFetch(input, init);
  const ca = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1100, height: 800 } }),
    cb = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1100, height: 800 } });
  try {
    for (const c of [ca, cb])
      await c.route('https://vault.test/**', async (route) => {
        const target = new URL(route.request().url());
        if (!target.pathname.startsWith('/api/')) {
          const response = await route.fetch({
            url: 'http://127.0.0.1:4173' + target.pathname + target.search,
          });
          await route.fulfill({ response });
          return;
        }
        const q = route.request(),
          method = q.method();
        if (target.pathname === '/api/v1/registration/check') {
          await route.fulfill({
            contentType: 'text/html',
            body: '<script>setTimeout(()=>parent.postMessage({type:"moneybox-registration",state:"success",token:"test-token"},"https://vault.test"),200)</script>',
          });
          return;
        }
        const request = new Request(q.url(), {
          method,
          headers: await q.allHeaders(),
          body: ['GET', 'HEAD', 'OPTIONS'].includes(method) ? undefined : (q.postDataBuffer() as any),
        });
        const r = await worker.fetch(request, env);
        await route.fulfill({
          status: r.status,
          headers: Object.fromEntries(r.headers),
          body: await r.text(),
        });
      });
    const a = await ca.newPage(),
      b = await cb.newPage();
    await run(a, b);
  } finally {
    globalThis.fetch = originalFetch;
    await ca.close();
    await cb.close();
    db.close();
  }
}

test('cloud recovery preserves ledger and attachment across devices and revokes old login', async ({
  browser,
}) =>
  cloudPair(browser, async (a, b) => {
    const old = 'original cloud password',
      next = 'updated cloud password',
      last = 'recovered cloud password';
    await openAccounts(a, 'https://vault.test/');
    await a.getByRole('button', { name: 'ساخت حساب جدید', exact: true }).click();
    await a.getByRole('button', { name: 'حساب ابری', exact: true }).click();
    await a.getByLabel('نام کاربری').fill('cloud-recovery');
    await a.getByLabel('رمز عبور', { exact: true }).fill(old);
    await a.getByLabel('تکرار رمز عبور', { exact: true }).fill(old);
    await a.getByRole('button', { name: 'ساخت حساب', exact: true }).click();
    expect(await a.locator('.cloud-code').evaluate(el=>el.nextElementSibling?.classList.contains('registration-check'))).toBe(true);
    expect(await a.locator('.registration-check').evaluate(el=>el.nextElementSibling?.matches('button'))).toBe(true);
    await a.locator('.cloud-code input').check();
    await a.getByRole('button', { name: 'تأیید و ساخت حساب' }).click();
    await expect(a.getByRole('heading', { name: 'داشبورد', exact: true })).toBeVisible();
    await a.getByRole('button', { name: 'تنظیمات', exact: true }).click();
    await a.getByRole('button', { name: 'داشبورد', exact: true }).click();
    await a.getByRole('button', { name: 'ثبت سند', exact: true }).click();
    await a.getByRole('button', { name: 'دریافت', exact: true }).click();
    await a.getByLabel('مبلغ (تومان)', { exact: true }).fill('5000');
    await a.getByLabel('توضیحات (اختیاری)', { exact: true }).fill('cloud recovery preserved');
    await a.locator('.attachment-editor input[type=file][multiple]').setInputFiles({
      name: 'evidence.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        await a.evaluate(() => {
          const canvas = document.createElement('canvas');
          canvas.width = 16;
          canvas.height = 16;
          canvas.getContext('2d')!.fillRect(0, 0, 16, 16);
          return canvas.toDataURL('image/png').split(',')[1];
        }),
        'base64',
      ),
    });
    await expect(a.locator('.attachment-edit-row')).toContainText('evidence.png');
    await a.getByRole('button', { name: 'ثبت دریافت', exact: true }).click();
    await expect(a.getByText('cloud recovery preserved', { exact: true })).toBeVisible();
    await expect(a.getByRole('button', { name: 'همگام‌سازی دستی' })).toBeEnabled({ timeout: 30000 });
    await a.getByRole('button', { name: 'همگام‌سازی دستی' }).click();
    await expect(a.locator('.sidebar-bottom .sync-dot')).toHaveClass(/\bsynced\b/, { timeout: 30000 });
    await a.getByRole('button', { name: 'تنظیمات', exact: true }).click();
    await a.getByRole('button', { name: 'همگام‌سازی بین دستگاه‌ها', exact: true }).click();
    await a.getByRole('button', { name: 'مدیریت حساب' }).click();
    await a.getByRole('button', { name: 'تغییر رمز عبور حساب ابری' }).click();
    await a.getByLabel('رمز عبور فعلی', { exact: true }).fill(old);
    await a.getByLabel('رمز عبور جدید', { exact: true }).fill(next);
    await a.getByLabel('تکرار رمز عبور جدید', { exact: true }).fill(next);
    await a.getByRole('button', { name: 'ادامه', exact: true }).click();
    const code = (await a.getByTestId('new-recovery-code').innerText()).trim();
    await a.getByLabel('کد جدید را در جای امن ذخیره کردم.').check();
    await a.getByRole('button', { name: 'ثبت نهایی', exact: true }).click();
    await expect(a.locator('.signin-returning')).toBeVisible();
    await openAccounts(b, 'https://vault.test/');
    await b.getByLabel('نام کاربری').fill('cloud-recovery');
    await b.getByLabel('رمز عبور', { exact: true }).fill(old);
    await b.getByRole('button', { name: 'ورود', exact: true }).click();
    await expect(b.getByRole('alert')).toBeVisible();
    await b.getByRole('button', { name: 'رمز عبور را فراموش کرده‌ام' }).click();
    await b.getByLabel('کد بازیابی حساب ابری', { exact: true }).fill(code);
    await b.getByLabel('رمز عبور جدید', { exact: true }).fill(last);
    await b.getByLabel('تکرار رمز عبور جدید', { exact: true }).fill(last);
    await b.getByRole('button', { name: 'ادامه', exact: true }).click();
    await b.getByLabel('کد جدید را در جای امن ذخیره کردم.').check();
    await b.getByRole('button', { name: 'ثبت نهایی', exact: true }).click();
    await expect(b.getByText('رمز عبور با موفقیت تغییر کرد.', { exact: true })).toBeVisible();
    await b.getByLabel('رمز عبور', { exact: true }).fill(last);
    await b.getByRole('button', { name: 'ورود', exact: true }).click();
    await expect(b.getByText('cloud recovery preserved', { exact: true })).toBeVisible();
    await b.getByRole('button', { name: 'تراکنش‌ها', exact: true }).click();
    await b
      .getByRole('row')
      .filter({ hasText: 'cloud recovery preserved' })
      .getByRole('button', { name: '۱ پیوست' })
      .click();
    await expect(b.locator('.attachment-preview')).toBeVisible();
    await expect
      .poll(() =>
        b
          .locator('.attachment-preview')
          .evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0),
      )
      .toBe(true);
    await a.getByLabel('رمز عبور', { exact: true }).fill(next);
    await a.getByRole('button', { name: 'ورود', exact: true }).click();
    await expect(a.getByRole('alert')).toBeVisible();
    await a.getByLabel('رمز عبور', { exact: true }).fill(last);
    await a.getByRole('button', { name: 'ورود', exact: true }).click();
    await expect(a.getByText('cloud recovery preserved', { exact: true })).toBeVisible();
  }));

test('settings signup leaves the app unlocked and its original recovery code works on another device', async ({
  browser,
}) =>
  cloudPair(browser, async (a, b) => {
    const press = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).first().click();
    const account = 'office.cloud';
    const start = async (p: Page) => {
      await p.goto('https://vault.test/');
      await press(p, 'تنظیمات');
      await p.getByRole('switch',{name:'همگام‌سازی بین دستگاه‌ها'}).click();
    };
    await start(a);
    await press(a, 'ایجاد حساب کاربری');
    await a.getByLabel('نام کاربری', { exact: true }).fill(account);
    await a.getByLabel('رمز عبور', { exact: true }).fill('test-first');
    await a.getByLabel('تکرار رمز عبور', { exact: true }).fill('test-first');
    await press(a, 'ادامه');
    const code = await a.getByTestId('cloud-recovery-code').innerText();
    await expect(a.getByRole('button', { name: 'ایجاد حساب و همگام‌سازی' })).toBeDisabled();
    expect(await a.locator('.cloud-code').evaluate(el=>el.nextElementSibling?.classList.contains('registration-check'))).toBe(true);
    expect(await a.locator('.registration-check').evaluate(el=>el.nextElementSibling?.matches('button'))).toBe(true);
    await a.locator('.cloud-code input').check();
    let rejected=false;
    await a.route('**/api/v1/vault/*/register',async route=>{
      if(rejected)return route.fallback();
      rejected=true;
      await route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'registration verification',reason:'upstream-network'})});
    });
    await press(a, 'ایجاد حساب و همگام‌سازی');
    await expect(a.getByRole('alert')).toContainText('بررسی امنیتی موقتاً در دسترس نیست');
    await expect(a.getByTestId('cloud-recovery-code')).toHaveText(code);
    await expect(a.locator('.cloud-code input')).toBeChecked();
    await expect(a.getByRole('button', { name: 'ایجاد حساب و همگام‌سازی' })).toBeEnabled();
    await press(a, 'ایجاد حساب و همگام‌سازی');
    await expect(a.locator('.sidebar-bottom .sync-dot')).toHaveClass(/synced/);
    await expect(a.locator('.sync-last')).toBeVisible();
    await expect(a.locator('.sync-last')).toHaveCSS('text-align','right');
    expect(await a.locator('.sync-last').evaluate(el=>el.previousElementSibling?.classList.contains('mb-access-actions'))).toBe(true);
    await press(a, 'حساب‌های من');
    await a.getByRole('button', { name: 'تغییر نام MONEYBOX' }).click();
    await a.getByLabel('نام حساب', { exact: true }).fill('فروشگاه');
    await press(a, 'ذخیره');
    await expect(a.locator('.profile-choice[aria-current="true"]')).toContainText('فروشگاه');
    await a.reload();
    await expect(a.locator('.workspace-name')).toContainText('فروشگاه');
    await press(a, 'تنظیمات');
    await a.locator('#lock-area [role=switch]').click();
    await a.getByLabel('رمز عبور', { exact: true }).fill('device-only');
    await a.getByLabel('تکرار رمز عبور', { exact: true }).fill('device-only');
    await press(a, 'دریافت کد بازیابی');
    const localCode = await a.locator('dialog .recovery-code').innerText();
    expect(localCode).not.toBe(code);
    await a.locator('dialog .mb-check input').check();
    await press(a, 'فعال‌سازی و قفل برنامه');
    await expect(a.locator('.device-locked')).toBeVisible();
    const unlock = async () => {
      await a.getByLabel('رمز عبور برنامه', { exact: true }).fill('device-only');
      await press(a, 'ورود');
    };
    await unlock();
    await expect(a.locator('.workspace-name')).toContainText('فروشگاه');
    await start(b);
    await press(b, 'ورود به حساب کاربری');
    await b.getByLabel('نام کاربری', { exact: true }).fill(account);
    await press(b, 'رمز عبور را فراموش کرده‌ام');
    await expect(b.getByLabel('نام کاربری', { exact: true })).toHaveValue(account);
    await b.getByLabel('کد بازیابی حساب کاربری', { exact: true }).fill(code);
    await b.getByLabel('رمز عبور جدید', { exact: true }).fill('test-second');
    await b.getByLabel('تکرار رمز عبور جدید', { exact: true }).fill('test-second');
    await press(b, 'دریافت کد جدید');
    await b.locator('.cloud-code input').check();
    await press(b, 'ذخیره');
    await expect(b.getByLabel('نام کاربری',{exact:true})).toHaveValue(account);
    await b.getByLabel('رمز عبور', { exact: true }).fill('test-second');
    await press(b, 'ورود');
    await expect(b.locator('.workspace-name')).toContainText('فروشگاه');
    await a.reload();
    await unlock();
    await expect(a.locator('.workspace-name')).toContainText('فروشگاه');
    await press(a,'تنظیمات');
    await press(a,'همگام‌سازی');
    await expect(a.locator('.mb-flash.error')).toContainText('تغییر کرده');
  }));

test('login replaces all financial accounts, keeps displaced data locally and detects remote deletion',async({browser})=>
 cloudPair(browser,async(a,b)=>{
  const press=(p:Page,n:string)=>p.getByRole('button',{name:n,exact:true}).first().click();
  const post=async(p:Page,desc:string)=>{await press(p,'داشبورد');await press(p,'ثبت سند');await press(p,'دریافت');await p.getByLabel('مبلغ (تومان)',{exact:true}).fill('1200');await p.getByLabel('توضیحات (اختیاری)',{exact:true}).fill(desc);await press(p,'ثبت دریافت');await expect(p.getByText(desc,{exact:true})).toBeVisible()};
  const picker=async(p:Page)=>{await press(p,'تنظیمات');await press(p,'حساب‌های من')};
  await a.goto('https://vault.test/');await post(a,'remote-only ledger');
  const toggle=(p:Page)=>p.getByRole('switch',{name:'همگام‌سازی بین دستگاه‌ها',exact:true}).click();
  await picker(a);
  await press(a,'افزودن حساب');
  await a.getByLabel('نام حساب',{exact:true}).fill('فروشگاه');
  await press(a,'ایجاد حساب');
  await expect(a.locator('.workspace-name')).toContainText('فروشگاه');
  await press(a,'تنظیمات');await toggle(a);await press(a,'ایجاد حساب کاربری');
  await a.getByLabel('نام کاربری',{exact:true}).fill('separate-cloud');
  await a.getByLabel('رمز عبور',{exact:true}).fill('cloud-password');
  await a.getByLabel('تکرار رمز عبور',{exact:true}).fill('cloud-password');
  await press(a,'ادامه');await a.locator('.cloud-code input').check();await press(a,'ایجاد حساب و همگام‌سازی');
  await expect(a.locator('.sync-last')).toBeVisible();
  await b.goto('https://vault.test/');await post(b,'local-only ledger');
  await press(b,'تنظیمات');await toggle(b);await press(b,'ورود به حساب کاربری');
  await b.getByLabel('نام کاربری',{exact:true}).fill('separate-cloud');await b.getByLabel('رمز عبور',{exact:true}).fill('wrong-password');await press(b,'ورود');
  await expect(b.locator('dialog .mb-flash.error')).toBeVisible();await expect(b.locator('.workspace-name')).toContainText('MONEYBOX');
  await b.getByLabel('رمز عبور',{exact:true}).fill('cloud-password');await press(b,'ورود');
  await expect(b.locator('.sync-last')).toBeVisible();
  // Account order is independent of which ledger was active on the other device.
  await press(b,'حساب‌های من')
  await expect(b.locator('.profile-choice')).toHaveCount(2)
  const personal=b.locator('.profile-choice').filter({hasText:'MONEYBOX'})
  if(await personal.isDisabled()) await press(b,'بستن پنجره')
  else await personal.click()
  await expect(b.locator('.workspace-name')).toContainText('MONEYBOX')
  await press(b,'داشبورد');await expect(b.getByText('remote-only ledger',{exact:true})).toBeVisible();
  await expect(b.getByText('local-only ledger',{exact:true})).toHaveCount(0);
  await picker(b);await expect(b.locator('.profile-choice')).toHaveCount(2);
  await expect(b.locator('.profile-choice').filter({hasText:'فروشگاه'})).toHaveCount(1);
  await press(b,'بستن پنجره');await press(b,'پشتیبان‌گیری و بازیابی');
  await b.getByText('تنظیمات و نسخه‌های قبلی',{exact:true}).click();await press(b,'نسخه‌های قبلی');
  await press(b,'مشاهده حساب‌ها');await expect(b.locator('dialog')).toContainText('MONEYBOX');
  // The old and current MONEYBOX accounts share a label, never a storage ID.
  await press(b,'حذف نسخه پشتیبان');await press(b,'انصراف');
  await expect(b.locator('dialog')).toContainText('MONEYBOX');
  await press(b,'حذف نسخه پشتیبان');await press(b,'حذف نسخه');
  await expect(b.locator('.old-collection')).toHaveCount(0);
  await b.reload();
  await press(b,'داشبورد');await expect(b.getByText('remote-only ledger',{exact:true})).toBeVisible();
  await press(b,'تنظیمات');await press(b,'پشتیبان‌گیری و بازیابی');
  await b.getByText('تنظیمات و نسخه‌های قبلی',{exact:true}).click();await press(b,'نسخه‌های قبلی');
  await expect(b.locator('.old-collection')).toHaveCount(0);
  await press(b,'پشتیبان‌گیری و بازیابی');
  await press(a,'مدیریت حساب کاربری');await press(a,'حذف حساب کاربری');
  const modal=a.locator('dialog[open]');
  await modal.getByLabel('رمز عبور حساب کاربری',{exact:true}).fill('cloud-password');
  await modal.locator('input').last().fill('حذف');await modal.getByRole('button',{name:'حذف حساب کاربری'}).click();
  await expect(modal).toBeHidden();
  await press(b,'همگام‌سازی');await press(b,'متوجه شدم');
  await press(b,'حساب‌های من');await expect(b.locator('.profile-choice')).toHaveCount(2);
 }));

test('replace with an earlier encrypted cloud snapshot, then merge the local safety copy',async({browser})=>
 cloudPair(browser,async(page)=>{
  const press=(name:string)=>page.getByRole('button',{name,exact:true}).first().click()
  const backups=async()=>{
    await press('تنظیمات')
    await press('پشتیبان‌گیری و بازیابی')
    await page.getByText('تنظیمات و نسخه‌های قبلی',{exact:true}).click()
    await press('نسخه‌های قبلی')
  }
  const history=async()=>{
    await backups()
    await press('نسخه‌های ابری')
  }
  await page.goto('https://vault.test/')
  await press('تنظیمات')
  await page.getByRole('switch',{name:'همگام‌سازی بین دستگاه‌ها'}).click()
  await press('ایجاد حساب کاربری')
  await page.getByLabel('نام کاربری',{exact:true}).fill('restore-test')
  await page.getByLabel('رمز عبور',{exact:true}).fill('test-password')
  await page.getByLabel('تکرار رمز عبور',{exact:true}).fill('test-password')
  await press('ادامه')
  await page.locator('.cloud-code input').check()
  await press('ایجاد حساب و همگام‌سازی')
  await expect(page.locator('.sync-last')).toBeVisible()
  await press('داشبورد')
  await history()
  await press('ذخیره نسخه ابری')
  await expect(page.locator('.mb-row').getByRole('button',{name:'بازیابی',exact:true})).toBeVisible()
  await press('داشبورد')
  await press('ثبت سند')
  await press('دریافت')
  await page.getByLabel('مبلغ (تومان)',{exact:true}).fill('1200')
  await page.getByLabel('توضیحات (اختیاری)',{exact:true}).fill('new payment')
  await press('ثبت دریافت')
  const payment=page.getByText('new payment',{exact:true})
  await expect(payment).toBeVisible()
  await history()
  await page.locator('.mb-row').getByRole('button',{name:'بازیابی',exact:true}).click()
  const replace=page.getByRole('radio',{name:'جایگزینی'})
  await expect(replace).toHaveAccessibleDescription(/حساب‌های/)
  await expect(page.getByRole('radio',{name:'ادغام'})).toHaveAccessibleDescription(/حساب‌های/)
  await replace.click()
  await press('ادامه')
  await Promise.all([page.waitForEvent('load',{timeout:15000}),press('جایگزینی')])
  await press('داشبورد')
  await expect(payment).toHaveCount(0)
  await backups()
  await page.locator('.backup-row').first().getByRole('button',{name:'بازیابی',exact:true}).click()
  await Promise.all([page.waitForEvent('load',{timeout:15000}),press('ادغام اطلاعات')])
  await press('داشبورد')
  await expect(payment).toBeVisible()
 }))
test('full cloud backup restores all ledgers across devices including attachment and pre-restore safety copy',async({browser})=>cloudPair(browser,async(a,b)=>{
 let p=a
 const click=async(name:string)=>p.getByRole('button',{name,exact:true}).first().click()
 const field=(name:string,text:string)=>p.getByLabel(name,{exact:true}).fill(text)
 const picker=async()=>{await click('تنظیمات');await click('حساب‌های من')}
 const add=async(name:string)=>{
  await picker();await click('افزودن حساب');await field('نام حساب',name);await click('ایجاد حساب')
  await expect(p.locator('.workspace-name')).toContainText(name)
 }
 const login=async(create:boolean)=>{
  await click('تنظیمات')
  await p.getByRole('switch',{name:'همگام‌سازی بین دستگاه‌ها'}).click()
  await click(create?'ایجاد حساب کاربری':'ورود به حساب کاربری')
  await field('نام کاربری','collection-backup');await field('رمز عبور','cloud-test-pass')
  if(create){
   await field('تکرار رمز عبور','cloud-test-pass')
   await click('ادامه');await p.locator('.cloud-code input').check();await click('ایجاد حساب و همگام‌سازی')
  }else await click('ورود')
  await expect(p.locator('.sync-last')).toBeVisible()
 }
 const history=async()=>{
  await click('پشتیبان‌گیری و بازیابی')
  await p.getByText('تنظیمات و نسخه‌های قبلی',{exact:true}).click()
  await click('نسخه‌های قبلی');await click('نسخه‌های ابری')
 }
 const sync=async(count:number)=>{
  await click('تنظیمات');await click('همگام‌سازی')
  await expect(p.getByRole('button',{name:'همگام‌سازی',exact:true})).toBeEnabled()
  await click('حساب‌های من');await expect(p.locator('.profile-choice')).toHaveCount(count)
  await click('بستن پنجره')
 }
 await a.goto('https://vault.test/')
 await add('خانه');await add('پس‌انداز')
 await click('ثبت سند');await click('دریافت')
 await field('مبلغ (تومان)','7000');await field('توضیحات (اختیاری)','receipt')
 await a.locator('.attachment-editor input[type=file][multiple]').setInputFiles({
  name:'receipt.png',mimeType:'image/png',buffer:Buffer.from(await a.evaluate(()=>document.createElement('canvas').toDataURL().split(',')[1]),'base64')
 })
 await expect(a.locator('.attachment-edit-row')).toContainText('receipt.png')
 await click('ثبت دریافت')
 await expect(a.getByText('receipt',{exact:true})).toBeVisible()
 await login(true);await history();await click('ذخیره نسخه ابری')
 await expect(p.locator('.backup-meta summary')).toContainText('۳')
 const backups=p.locator('.cloud-history>.mb-row')
 await click('ذخیره نسخه ابری')
 await expect(backups).toHaveCount(2)
 const stamps=await backups.locator('.date-stamp').allTextContents()
 const dialog=p.getByRole('dialog',{name:'حذف نسخه ابری',exact:true})
 await backups.first().getByRole('button',{name:'حذف',exact:true}).click()
 await expect(dialog.locator('.date-stamp')).toHaveText(stamps[0])
 await dialog.getByRole('button',{name:'انصراف'}).click()
 await expect(backups).toHaveCount(2)
 await backups.first().getByRole('button',{name:'حذف',exact:true}).click()
 await dialog.getByRole('button',{name:'حذف نسخه',exact:true}).click()
 await expect(backups).toHaveCount(1)
 await expect(backups.locator('.date-stamp')).toHaveText(stamps[1])
 await click('داشبورد');await add('فروشگاه');await sync(4)
 p=b;await b.goto('https://vault.test/');await login(false)
 await click('حساب‌های من');await expect(b.locator('.profile-choice')).toHaveCount(4);await click('بستن پنجره')
 await history()
 await expect(p.locator('.backup-meta summary')).toContainText('۳')
 await p.locator('.mb-row').getByRole('button',{name:'بازیابی',exact:true}).click()
 await p.getByRole('radio',{name:'جایگزینی'}).click();await click('ادامه')
 await Promise.all([p.waitForEvent('load'),click('جایگزینی')])
 await sync(3)
 await click('پشتیبان‌گیری و بازیابی')
 await p.getByText('تنظیمات و نسخه‌های قبلی',{exact:true}).click()
 await click('نسخه‌های قبلی')
 await expect(p.locator('.backup-row summary').first()).toContainText('۴')
 p=a;await click('داشبورد');await sync(3)
 await click('حساب‌های من')
 const savings=a.locator('.profile-choice').filter({hasText:'پس‌انداز'})
 if(await savings.isDisabled())await click('بستن پنجره')
 else await savings.click()
 await click('تراکنش‌ها')
 await a.getByRole('row').filter({hasText:'receipt'}).getByRole('button',{name:'۱ پیوست'}).click()
 await expect.poll(()=>a.locator('.attachment-preview').evaluate((img:HTMLImageElement)=>img.naturalWidth)).toBeGreaterThan(0)
}))
