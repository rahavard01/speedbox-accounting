import {test,expect} from '@playwright/test';test('dashboard headings and icons remain readable without mobile overflow',async({page})=>{await page.setViewportSize({width:390,height:844});await page.goto('/');await page.getByRole('button',{name:'ساخت حساب جدید'}).click();await page.getByLabel('نام کاربری').fill('dashboard-size');await page.getByLabel('رمز عبور',{exact:true}).fill('1234');await page.getByLabel('تکرار رمز عبور',{exact:true}).fill('1234');await page.getByRole('button',{name:'ساخت حساب',exact:true}).click();await expect(page.locator('.ledger-metric-label')).toHaveCount(4);for(const width of [320,390,768,1280]){await page.setViewportSize({width,height:844});for(const label of await page.locator('.ledger-metric-label').all()){expect(await label.evaluate(e=>parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(width===320?13:14);expect((await label.locator('svg').boundingBox())!.width).toBeGreaterThanOrEqual(18)}await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true)}});
test('large rial amounts fit on one line in all dashboard cards and resize correctly',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/');await page.getByRole('button',{name:'ساخت حساب جدید'}).click();await page.getByLabel('نام کاربری').fill('dashboard-large-amount');await page.getByLabel('رمز عبور',{exact:true}).fill('1234');await page.getByLabel('تکرار رمز عبور',{exact:true}).fill('1234');await page.getByRole('button',{name:'ساخت حساب',exact:true}).click();
 await page.getByRole('button',{name:'ثبت درآمد',exact:true}).click();await page.getByLabel('مبلغ (تومان)',{exact:true}).fill('15000000000');await page.getByRole('button',{name:'ثبت دریافت',exact:true}).click();
 await expect(page.locator('.ledger-metric').first().locator('.dashboard-amount-text')).toHaveText('۱۵٬۰۰۰٬۰۰۰٬۰۰۰');
 await page.getByRole('button',{name:'ثبت هزینه',exact:true}).click();await page.getByLabel('مبلغ (تومان)',{exact:true}).fill('1000000000');await page.getByRole('button',{name:'ثبت پرداخت',exact:true}).click();
 await page.getByRole('button',{name:'منو',exact:true}).click();await page.locator('.nav-groups').getByRole('button',{name:'تنظیمات',exact:true}).click();await page.getByLabel('واحد پول برنامه').selectOption('IRR');await expect(page.getByLabel('واحد پول برنامه')).toHaveValue('IRR');await page.getByRole('button',{name:'رفتن به داشبورد',exact:true}).click();
 await expect(page.locator('.ledger-metric').first().locator('.dashboard-amount-text')).toHaveText('۱۵۰٬۰۰۰٬۰۰۰٬۰۰۰');
 for(const width of [320,350,390,430,768,1280,390]){
  await page.setViewportSize({width,height:844});
  await expect.poll(()=>page.locator('.dashboard-fit-amount').evaluateAll(nodes=>nodes.length===5&&nodes.every(n=>{const el=n.querySelector('.dashboard-amount-text')!;const r=el.getBoundingClientRect(),p=n.getBoundingClientRect();return r.width<=p.width+0.5&&r.left>=p.left-0.5&&r.right<=p.right+0.5&&getComputedStyle(el).whiteSpace==='nowrap'}))).toBe(true);
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 }
 await page.getByRole('button',{name:'پنهان کردن مبالغ داشبورد'}).click();await expect(page.locator('.dashboard-fit-amount').first()).toHaveText('••••••');
 const sizes=await page.locator('.dashboard-fit-amount .dashboard-amount-text').evaluateAll(nodes=>nodes.map(n=>parseFloat(getComputedStyle(n).fontSize)));expect(sizes[0]).toBeGreaterThan(sizes[1]);
 await page.getByRole('button',{name:'نمایش مبالغ داشبورد'}).click();await expect(page.locator('.ledger-metric').first().locator('.dashboard-amount-text')).toHaveText('۱۵۰٬۰۰۰٬۰۰۰٬۰۰۰');
});

test('dashboard sections toggle independently and save preferences',async({page})=>{
 await page.setViewportSize({width:1280,height:844});await page.goto('/');
 await page.getByRole('button',{name:'ساخت حساب جدید'}).click();await page.getByLabel('نام کاربری').fill('dashboard-prefs');await page.getByLabel('رمز عبور',{exact:true}).fill('1234');await page.getByLabel('تکرار رمز عبور',{exact:true}).fill('1234');await page.getByRole('button',{name:'ساخت حساب',exact:true}).click();
 await page.locator('.nav-groups').getByRole('button',{name:'تنظیمات',exact:true}).click();
 const bank=page.getByRole('switch',{name:'بانک‌ها',exact:true});const agenda=page.getByRole('switch',{name:'سررسیدها',exact:true});
 await expect(bank).toHaveAttribute('aria-checked','true');await bank.click();await agenda.click();
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('moneybox-dashboard-sections-v1')||'{}'))).toMatchObject({bank:false,cash:true,agenda:false});
 await page.locator('.nav-groups').getByRole('button',{name:'داشبورد',exact:true}).click();
 await expect(page.locator('[data-dashboard-account=bank]')).toHaveCount(0);await expect(page.locator('[data-dashboard-account=cash]')).toBeVisible();await expect(page.locator('.agenda-panel')).toHaveCount(0);await expect(page.locator('.activity-panel')).toBeVisible();
 await page.locator('.nav-groups').getByRole('button',{name:'تنظیمات',exact:true}).click();await expect(bank).toHaveAttribute('aria-checked','false');await bank.click();await agenda.click();
 await page.locator('.nav-groups').getByRole('button',{name:'داشبورد',exact:true}).click();await expect(page.locator('[data-dashboard-account=bank]')).toBeVisible();await expect(page.locator('.agenda-panel')).toBeVisible();
});

test('dashboard remembers the selected period and only stores an applied custom range',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/');
 await page.getByRole('button',{name:'ساخت حساب جدید'}).click();await page.getByLabel('نام کاربری').fill('dashboard-period');await page.getByLabel('رمز عبور',{exact:true}).fill('1234');await page.getByLabel('تکرار رمز عبور',{exact:true}).fill('1234');await page.getByRole('button',{name:'ساخت حساب',exact:true}).click();
 const period=page.getByLabel('بازه وضعیت مالی');
 await expect(period).toHaveAttribute('data-select-mode','anchored');
 await period.click();await expect(page.getByRole('listbox',{name:'بازه وضعیت مالی'})).toBeVisible();await page.getByRole('listbox',{name:'بازه وضعیت مالی'}).getByRole('option',{name:'امروز',exact:true}).click();await expect(period).toHaveValue('today');await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('moneybox-dashboard-period-v1')||'{}').period)).toBe('today');
 await page.getByRole('button',{name:'منو',exact:true}).click();await page.locator('.nav-groups').getByRole('button',{name:'تنظیمات',exact:true}).click();await page.getByRole('button',{name:'رفتن به داشبورد',exact:true}).click();await expect(period).toHaveValue('today');
 await period.selectOption('custom');await page.locator('.dashboard-range').getByRole('button',{name:'انصراف'}).click();await expect(period).toHaveValue('today');
 await period.selectOption('month');await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('moneybox-dashboard-period-v1')||'{}').period)).toBe('month');
});

test('operations and SMS share one dashboard section and saved toggle',async({page})=>{
 await page.setViewportSize({width:1280,height:844});await page.goto('/');
 await page.getByRole('button',{name:'ساخت حساب جدید'}).click();await page.getByLabel('نام کاربری').fill('operations-prefs');await page.getByLabel('رمز عبور',{exact:true}).fill('1234');await page.getByLabel('تکرار رمز عبور',{exact:true}).fill('1234');await page.getByRole('button',{name:'ساخت حساب',exact:true}).click();
 const operations=page.locator('.dashboard-operations'),sms=page.locator('.dashboard-sms-card');
 await expect(operations.getByRole('heading',{name:'عملیات',exact:true})).toBeVisible();await expect(operations.getByRole('heading',{name:'عملیات',exact:true}).locator('svg')).toHaveCount(0);await expect(operations.locator('.dashboard-sms-card')).toBeVisible();
 await expect(operations.locator('.quick-strip>button')).toHaveText(['ثبت انتقال','ثبت درآمد','ثبت هزینه','خواندن رسید']);await expect(sms).toBeVisible();
 for(const width of [320,390,768,1280]){
  await page.setViewportSize({width,height:844});
  const boxes=await operations.locator('.quick-strip>button').evaluateAll(elements=>elements.map(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width}}));
  expect(boxes).toHaveLength(4);expect(Math.max(...boxes.map(b=>b.y))-Math.min(...boxes.map(b=>b.y))).toBeLessThan(1);
  expect(boxes.every(b=>b.w>40)).toBe(true);
  const grid=(await operations.locator('.quick-strip').boundingBox())!,row=(await sms.boundingBox())!;
  expect(Math.abs(grid.x-row.x)).toBeLessThanOrEqual(1);expect(Math.abs(grid.width-row.width)).toBeLessThanOrEqual(1);expect(Math.abs(row.y-(grid.y+grid.height)-16)).toBeLessThanOrEqual(1);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 }
 const settings=()=>page.locator('.nav-groups').getByRole('button',{name:'تنظیمات',exact:true}).click();
 const home=()=>page.locator('.nav-groups').getByRole('button',{name:'داشبورد',exact:true}).click();
 await settings();await expect(page.getByRole('switch',{name:'پیامک‌های بانکی',exact:true})).toHaveCount(0);
 await page.getByRole('switch',{name:'عملیات',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('moneybox-dashboard-sections-v1')||'{}'))).toMatchObject({quick:false});
 await home();await expect(operations).toHaveCount(0);await expect(sms).toHaveCount(0);
 await settings();await expect(page.getByRole('switch',{name:'عملیات',exact:true})).toHaveAttribute('aria-checked','false');
 await page.getByRole('switch',{name:'عملیات',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('moneybox-dashboard-sections-v1')||'{}'))).toMatchObject({quick:true});
 await home();await expect(operations).toBeVisible();await expect(sms).toBeVisible();
});
