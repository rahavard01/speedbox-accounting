import {openAccounts} from './open-accounts';
import {test,expect} from '@playwright/test';import {DatabaseSync} from 'node:sqlite';import {readFileSync} from 'node:fs';import worker from '../worker/index.mjs';
test('two devices synchronize encrypted independent transactions',async({browser})=>{
 test.setTimeout(120000);
 const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('../worker/migrations/0001_vault.sql',import.meta.url),'utf8'));
 const env={TURNSTILE_SITE_KEY:'test-site-key',TURNSTILE_SECRET_KEY:'test-secret',REGISTRATION_LIMIT:{limit:async()=>({success:true})},DB:{prepare(sql:string){const stmt=db.prepare(sql);return {bind(...args:any[]){return {first:async()=>stmt.get(...args),run:async()=>({meta:{changes:stmt.run(...args).changes}})}}}}},ASSETS:{fetch:async()=>new Response('static')}};
 const originalFetch=globalThis.fetch;globalThis.fetch=async (input:any,init:any)=>String(input)==='https://challenges.cloudflare.com/turnstile/v0/siteverify'?new Response(JSON.stringify({success:true,hostname:'vault.test',action:'register'})):originalFetch(input,init);
 const ca=await browser.newContext({serviceWorkers:'block'}),cb=await browser.newContext({serviceWorkers:'block'});let blockB=false;
 try{
 for(const c of [ca,cb])await c.route('https://vault.test/**',async route=>{const target=new URL(route.request().url());if(!target.pathname.startsWith('/api/')){const response=await route.fetch({url:'http://127.0.0.1:4173'+target.pathname+target.search});await route.fulfill({response});return}if(c===cb&&blockB){await route.abort('internetdisconnected');return}const q=route.request(),method=q.method();if(new URL(q.url()).pathname==='/api/v1/registration/check'){await route.fulfill({contentType:'text/html',body:'<script>setTimeout(()=>parent.postMessage({type:"moneybox-registration",state:"success",token:"test-token"},"https://vault.test"),200)</script>'});return}const request=new Request(q.url(),{method,headers:await q.allHeaders(),body:['GET','HEAD','OPTIONS'].includes(method)?undefined:q.postDataBuffer() as any});const r=await worker.fetch(request,env);await route.fulfill({status:r.status,headers:Object.fromEntries(r.headers),body:await r.text()})});
 const a=await ca.newPage(),b=await cb.newPage();
 async function login(p:any,setup=false){await openAccounts(p,'https://vault.test/');if(setup)await p.getByRole('button',{name:'ساخت حساب جدید'}).click();if(setup)await p.getByRole('button',{name:'حساب ابری',exact:true}).click();await p.getByLabel('نام کاربری').fill('sync-office');await p.getByLabel('رمز عبور',{exact:true}).fill('strong sync test passphrase');if(setup)await p.getByLabel('تکرار رمز عبور',{exact:true}).fill('strong sync test passphrase');await p.getByRole('button',{name:setup?'ساخت حساب':'ورود',exact:true}).click();await expect(p.getByRole('heading',{name:'داشبورد',exact:true})).toBeVisible({timeout:20000})}
 async function post(p:any,description:string,amount:string){await p.getByRole('button',{name:'ثبت سند',exact:true}).click();await p.getByRole('button',{name:'دریافت',exact:true}).click();await p.getByLabel('توضیحات (اختیاری)',{exact:true}).fill(description);await p.getByLabel('مبلغ (تومان)',{exact:true}).fill(amount);if(description==='device A income'){await p.locator('.attachment-editor input[type=file][multiple]').setInputFiles({name:'evidence.png',mimeType:'image/png',buffer:Buffer.from(await p.evaluate(()=>{const c=document.createElement('canvas');c.width=16;c.height=16;const x=c.getContext('2d')!;x.fillStyle='#135';x.fillRect(0,0,16,16);return c.toDataURL('image/png').split(',')[1]}),'base64')});await expect(p.locator('.attachment-edit-row')).toContainText('evidence.png')}await p.getByRole('button',{name:'ثبت دریافت',exact:true}).click();await expect(p.getByText(description,{exact:true})).toBeVisible({timeout:20000})}
 async function sync(p:any){await expect(p.getByRole('button',{name:'همگام‌سازی دستی'})).toBeEnabled({timeout:30000});await p.getByRole('button',{name:'همگام‌سازی دستی'}).click();await expect(p.locator('.sidebar-bottom .sync-dot')).toHaveClass(/synced/,{timeout:30000});await p.getByRole('button',{name:'داشبورد',exact:true}).click()}
 await login(a,true);await login(b);await post(a,'device A income','1000');await sync(a);await sync(b);await expect(b.getByText('device A income',{exact:true})).toBeVisible();await b.getByRole('button',{name:'تراکنش‌ها',exact:true}).click();await b.getByRole('row').filter({hasText:'device A income'}).getByRole('button',{name:'۱ پیوست'}).click();await expect(b.locator('.attachment-preview')).toBeVisible();await expect(b.locator('.attachment-preview')).toHaveAttribute('src',/^blob:/);await expect.poll(()=>b.locator('.attachment-preview').evaluate((img:HTMLImageElement)=>img.complete&&img.naturalWidth>0)).toBe(true);await b.getByRole('button',{name:'بستن پیوست‌های تراکنش'}).click();await b.getByRole('button',{name:'داشبورد',exact:true}).click();
 blockB=true;await post(b,'device B offline income','2000');await post(a,'device A second income','3000');await sync(a);await expect(b.getByRole('button',{name:'همگام‌سازی دستی'})).toBeEnabled();await b.getByRole('button',{name:'همگام‌سازی دستی'}).click();await expect(b.locator('.sidebar-bottom .sync-dot')).toHaveClass(/error/);await expect(b.locator('.sync-error-banner')).toHaveCount(0);blockB=false;await b.getByRole('button',{name:'همگام‌سازی دستی'}).click();await expect(b.locator('.sidebar-bottom .sync-dot')).toHaveClass(/synced/,{timeout:30000});await sync(a);await expect(a.getByText('device B offline income',{exact:true})).toBeVisible();await expect(b.getByText('device A second income',{exact:true})).toBeVisible();
 // A stale device must not resurrect SMS dismissed while the cloud is unreachable.
 const openSms=async(p:any)=>{await p.getByRole('button',{name:'داشبورد',exact:true}).click();await p.locator('.dashboard-sms-card').click()};
 const manualSms=async(p:any,amount:number)=>{const panel=p.locator('.sms-panel').filter({has:p.getByRole('heading',{name:'ورود دستی پیامک'})});await panel.getByLabel('حساب بانکی').selectOption('bank');await panel.getByLabel('متن پیامک بانکی').fill('واریز: '+amount+' ریال');await panel.getByRole('button',{name:'استخراج تراکنش'}).click()};
 await openSms(a);await manualSms(a,11000);await manualSms(a,22000);await manualSms(a,33000);await expect(a.locator('.sms-row')).toHaveCount(3);await sync(a);await sync(b);await openSms(b);await expect(b.locator('.sms-row')).toHaveCount(3);
 blockB=true;await b.getByRole('button',{name:'رد تراکنش پیامک'}).first().click();await expect(b.locator('.sms-row')).toHaveCount(2);
 await b.getByRole('button',{name:'حذف همه',exact:true}).click();await b.getByRole('button',{name:'تأیید حذف همه',exact:true}).click();await expect(b.locator('.sms-row')).toHaveCount(0);
 await manualSms(b,11000);await expect(b.locator('.sms-row')).toHaveCount(0);
 blockB=false;await sync(b);await sync(a);await openSms(a);await expect(a.locator('.sms-row')).toHaveCount(0);
 await a.getByRole('button',{name:'داشبورد',exact:true}).click();await expect(a.getByText('device A income',{exact:true})).toBeVisible();
 const row=db.prepare('SELECT revision,payload FROM vaults WHERE length(id)=64').get() as any;expect(row.revision).toBeGreaterThan(1);expect(row.payload).not.toContain('device A income');expect(row.payload).not.toContain('device B offline income');
 // This device can use its own unlock password without changing the other device.
 const press = (title:string)=>a.getByRole('button',{name:title,exact:true}).first().click();
 await press('تنظیمات');await press('قفل برنامه');await a.getByRole('switch',{name:'قفل برنامه'}).click();
 const fields=a.locator('#lock-area .mb-form input[type=password]');
 await fields.nth(0).fill('strong sync test passphrase');
 await fields.nth(1).fill('only-on-device-a');await fields.nth(2).fill('only-on-device-a');
 await press('دریافت کد بازیابی');await a.locator('dialog .mb-check input').check();await press('فعال‌سازی و قفل برنامه');
 await expect(a.locator('.signin-returning')).toBeVisible();await expect(a.getByRole('button',{name:'ورود با رمز حساب'})).toHaveCount(0);
 await a.locator('.signin-input input').fill('wrong-password');await press('ورود');
 await expect(a.locator('.signin-error')).toBeVisible();
 await a.locator('.signin-input input').fill('only-on-device-a');await press('ورود');
 await expect(a.getByText('device A income',{exact:true})).toBeVisible();
 await sync(b);
 await b.reload();await expect(b.locator('.signin-returning')).toBeVisible();
 await b.locator('.signin-input input').fill('strong sync test passphrase');
 await b.getByRole('button',{name:'ورود',exact:true}).click();
 await expect(b.getByText('device A income',{exact:true})).toBeVisible();
 }finally{globalThis.fetch=originalFetch;await ca.close();await cb.close();db.close()}
});
