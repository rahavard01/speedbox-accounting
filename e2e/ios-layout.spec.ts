import {openAccounts} from './open-accounts';
import {test,expect} from '@playwright/test';
test.use({browserName:'webkit',viewport:{width:390,height:844},isMobile:true,hasTouch:true});
test('mobile WebKit: all pages, independent calendar, editable time and receipt review',async({page})=>{
 await openAccounts(page,'/');await page.getByRole('button',{name:'ساخت حساب جدید'}).click();await page.getByLabel('نام کاربری').fill('webkit-layout');await page.getByLabel('رمز عبور',{exact:true}).fill('1234');await page.getByLabel('تکرار رمز عبور',{exact:true}).fill('1234');await page.getByRole('button',{name:'ساخت حساب',exact:true}).click();
 await expect(page.getByRole('heading',{name:'داشبورد',exact:true})).toBeVisible();const mark=page.locator('.header-brand-mark'),brand=page.locator('.header-brand .moneybox-wordmark');await expect(mark.locator('img')).toBeVisible();await expect(brand).toHaveText('MONEYBOX');const markBox=(await mark.boundingBox())!,brandBox=(await brand.boundingBox())!;expect(markBox.width).toBeGreaterThanOrEqual(40);expect(Math.abs(markBox.height-brandBox.height)).toBeLessThanOrEqual(1);expect(markBox.x+markBox.width).toBeLessThanOrEqual(brandBox.x);expect(parseFloat(await brand.evaluate(e=>getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(20);const gradients=await page.evaluate(()=>{const root=document.documentElement,old=root.getAttribute('data-theme'),word=document.querySelector('.moneybox-wordmark')!;root.setAttribute('data-theme','light');const light=getComputedStyle(word).backgroundImage;root.setAttribute('data-theme','dark');const dark=getComputedStyle(word).backgroundImage;if(old===null)root.removeAttribute('data-theme');else root.setAttribute('data-theme',old);return {light,dark}});expect(gradients.light).toContain('rgb(100, 84, 239)');expect(gradients.dark).toContain('rgb(88, 227, 200)');
 const go=async(name:string)=>{if(name==='تنظیمات'){await page.getByRole('button',{name:'تنظیمات',exact:true}).click();}else{await page.getByRole('button',{name:'منو',exact:true}).click();await page.locator('.nav-groups').getByRole('button',{name,exact:true}).click();}await expect(page.locator('.workspace-header h1')).toHaveText(name);await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true)};
 for(const name of ['تراکنش‌ها','حساب‌ها','اشخاص','اسناد حسابداری','فاکتور خرید و فروش','کالا و خدمات','گزارش‌های مالی','چک‌ها','وام و اقساط','بودجه‌بندی','یادآوری‌ها','تنظیمات','ورود رسید و صورتحساب'])await go(name);
 const select=page.locator('.statement-controls select'),upload=page.locator('.statement-controls .button');await select.scrollIntoViewIfNeeded();const a=await select.boundingBox(),b=await upload.boundingBox();expect(Math.abs(a!.y-b!.y)).toBeLessThanOrEqual(1);expect(Math.abs(a!.height-b!.height)).toBeLessThanOrEqual(1);
 const text=page.getByLabel('متن استخراج‌شده / دستی');await text.fill('مبلغ ۱۰۰۰ تومان\nشماره پیگیری ۱۲۳۴۵۶\n۱۴۰۵/۰۹/۱۰\nساعت ۰۹:۰۷');const extract=page.getByRole('button',{name:'استخراج اطلاعات از متن'});await extract.scrollIntoViewIfNeeded();const x=await text.boundingBox(),y=await extract.boundingBox();expect(y!.y-x!.y-x!.height).toBeGreaterThanOrEqual(10);await extract.click();
 await expect(page.getByLabel('ساعت',{exact:true})).toHaveValue('۰۹:۰۷');await page.getByRole('button',{name:'بررسی و ثبت سند'}).click();const modal=page.getByRole('dialog',{name:'ثبت تراکنش',exact:true});await expect(modal).toBeVisible();
 const clock=modal.getByLabel('ساعت',{exact:true}),date=modal.locator('.solar-control input'),trigger=modal.getByRole('button',{name:'باز کردن تقویم شمسی'});await expect(clock).toHaveValue('۰۹:۰۷');await trigger.scrollIntoViewIfNeeded();const before=await date.boundingBox();await trigger.click();const picker=page.getByRole('dialog',{name:'تقویم شمسی',exact:true});await expect(picker).toBeVisible();const after=await date.boundingBox();expect(Math.abs(before!.y-after!.y)).toBeLessThanOrEqual(2);
 const month=await picker.getByLabel('ماه شمسی').boundingBox(),year=await picker.getByLabel('سال شمسی').boundingBox();expect(month!.width).toBeGreaterThan(60);expect(year!.width).toBeGreaterThan(50);await picker.getByRole('button',{name:'ماه بعد'}).click();await picker.getByRole('button',{name:'امروز',exact:true}).click();await expect(picker).toHaveCount(0);await expect(modal).toBeVisible();
 await clock.fill('1742');await expect(clock).toHaveValue('۱۷:۴۲');await modal.getByRole('button',{name:'انتخاب ساعت و دقیقه'}).click();const tp=page.getByRole('dialog',{name:'انتخاب زمان',exact:true});await tp.getByLabel('انتخاب ساعت',{exact:true}).selectOption('08');await tp.getByLabel('انتخاب دقیقه',{exact:true}).selectOption('35');await tp.getByRole('button',{name:'تأیید زمان'}).click();await expect(clock).toHaveValue('۰۸:۳۵');await modal.getByRole('button',{name:'ثبت دریافت',exact:true}).click();await expect(modal).toHaveCount(0);const notice=page.locator('.mb-flash.success');await expect(notice).toContainText('تراکنش ثبت شد');await expect(notice).toHaveCount(0,{timeout:8000});
 await go('تراکنش‌ها');await expect(page.getByRole('row').filter({hasText:'رسید بانکی'})).toContainText('۰۸:۳۵');
 await go('چک‌ها');await page.getByRole('button',{name:'چک جدید +',exact:true}).click();await expect(page.locator('.datetime-control')).toHaveCount(1);await page.locator('.datetime-control .time-trigger').click();await page.getByRole('button',{name:'اکنون',exact:true}).click();await expect(page.locator('.datetime-control input[aria-label="ساعت"]')).toHaveValue(/^[۰-۹]{2}:[۰-۹]{2}$/);
 await page.getByRole('dialog',{name:'چک جدید',exact:true}).getByRole('button',{name:'بستن',exact:true}).click();await go('وام و اقساط');await page.getByRole('button',{name:'وام جدید +',exact:true}).click();await expect(page.locator('.datetime-control')).toHaveCount(1);await page.getByLabel('ساعت',{exact:true}).fill('1200');await expect(page.getByLabel('ساعت',{exact:true})).toHaveValue('۱۲:۰۰');
 await page.getByRole('dialog',{name:'وام جدید',exact:true}).getByRole('button',{name:'بستن',exact:true}).click();await page.setViewportSize({width:320,height:640});await go('داشبورد');await go('ورود رسید و صورتحساب');await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
});

test('mobile list actions have no redundant caption and invoice deletion hides the record',async({page})=>{
 await openAccounts(page,'/');await page.getByRole('button',{name:'ساخت حساب جدید'}).click();await page.getByLabel('نام کاربری').fill('mobile-record-actions');await page.getByLabel('رمز عبور',{exact:true}).fill('1234');await page.getByLabel('تکرار رمز عبور',{exact:true}).fill('1234');await page.getByRole('button',{name:'ساخت حساب',exact:true}).click();
 const go=async(name:string)=>{await page.getByRole('button',{name:'منو',exact:true}).click();await page.locator('.nav-groups').getByRole('button',{name,exact:true}).click()};
 await go('کالا و خدمات');await page.getByRole('button',{name:'کالا یا خدمت جدید',exact:true}).click();await page.getByLabel('نام',{exact:true}).fill('service test');await page.getByLabel('کد / بارکد').fill('S1');await page.getByLabel('نوع',{exact:true}).selectOption('service');await page.getByLabel('قیمت پیشنهادی فروش (تومان)').fill('150');await page.getByRole('button',{name:'ثبت کالا / خدمت'}).click();
 await expect(page.locator('.responsive-records .record-actions')).toHaveCount(1);await expect(page.locator('.responsive-records [data-label="عملیات"]')).toHaveCount(0);
 await go('فاکتور خرید و فروش');await page.getByRole('button',{name:'فاکتور جدید',exact:true}).click();await page.getByLabel('شماره فاکتور').fill('INV-A');await page.getByLabel('کالا یا خدمت',{exact:true}).selectOption({label:'service test'});await page.getByRole('button',{name:'ثبت فاکتور',exact:true}).click();
 const actions=page.locator('.responsive-records .record-actions .actions');const del=actions.getByRole('button',{name:'حذف',exact:true});await expect(del).toBeVisible();await actions.getByRole('button',{name:'ویرایش',exact:true}).click();const editor=page.getByRole('dialog',{name:'ویرایش فاکتور',exact:true});await expect(editor).toBeVisible();await expect(editor.getByRole('button',{name:'حذف',exact:true})).toHaveCount(0);await editor.getByRole('button',{name:'بستن',exact:true}).click();
 await del.click();const confirmInvoice=page.getByRole('dialog',{name:'حذف فاکتور',exact:true});await expect(confirmInvoice).toHaveAccessibleDescription('این فاکتور حذف شود؟');await confirmInvoice.getByRole('button',{name:'حذف فاکتور',exact:true}).click();await expect(page.getByText('فاکتوری ثبت نشده است.',{exact:true})).toBeVisible();
 await go('چک‌ها');await page.getByRole('button',{name:'چک جدید +',exact:true}).click();await page.getByLabel('عنوان',{exact:true}).fill('check test');await page.getByLabel('شماره چک',{exact:true}).fill('123');await page.getByLabel('مبلغ (تومان)',{exact:true}).fill('100');await page.getByLabel('دریافت از (شخص یا حساب)',{exact:true}).selectOption('sales');await page.getByRole('button',{name:'ثبت چک',exact:true}).click();
 const actionsRow=page.locator('.mb-ob .mb-actions');
 await expect(actionsRow.getByRole('button')).toHaveText(['جزئیات چک','ویرایش','حذف']);
 const positions=await actionsRow.getByRole('button').evaluateAll(buttons=>buttons.map(b=>b.getBoundingClientRect().y));
 expect(Math.max(...positions)-Math.min(...positions)).toBeLessThanOrEqual(2);
 await actionsRow.getByRole('button',{name:'جزئیات چک',exact:true}).click();
 const buttons=page.locator('.mb-check .mb-footer');
 await expect(buttons.getByRole('button')).toHaveText(['وصول چک','برگشت چک']);
 const ret=buttons.getByRole('button',{name:'برگشت چک',exact:true}),clear=buttons.getByRole('button',{name:'وصول چک',exact:true});
 expect(Math.abs((await ret.boundingBox())!.y-(await clear.boundingBox())!.y)).toBeLessThanOrEqual(2);
 await clear.click();
 const settlement=page.locator('.mb-payment'),bank=settlement.getByLabel('حساب تسویه',{exact:true});
 await expect(bank).toBeVisible();
 expect(Math.abs((await bank.boundingBox())!.width-(await settlement.boundingBox())!.width)).toBeLessThanOrEqual(2);
 await page.getByRole('dialog',{name:'وصول چک',exact:true}).getByRole('button',{name:'بستن',exact:true}).click();
 await go('اسناد حسابداری');const managed=page.locator('.mb-journal .mb-actions').filter({has:page.getByRole('button',{name:'مدیریت چک',exact:true})}).first();const button=managed.getByRole('button',{name:'مدیریت چک',exact:true});await expect(button).toBeVisible();expect(Math.abs((await button.boundingBox())!.width-(await managed.boundingBox())!.width)).toBeLessThanOrEqual(2);
});

// Native system menus cannot be inspected in a headless browser. Verify instead that
// the mobile select never opens or toggles the application's custom popup.
for(const [device,ua] of [
 ['iPhone','Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'],
 ['Android','Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'],
 ['iPad desktop UA','Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15']
] as const){
 test('native dropdown and backup setting on '+device,async({page})=>{
  await page.addInitScript(({ua,device})=>{Object.defineProperty(navigator,'userAgent',{configurable:true,get:()=>ua});if(device==='iPad desktop UA')Object.defineProperty(navigator,'maxTouchPoints',{configurable:true,get:()=>5})},{ua,device});
  await openAccounts(page,'/');await page.getByRole('button',{name:'ساخت حساب جدید'}).click();await page.getByLabel('نام کاربری').fill('native-picker');await page.getByLabel('رمز عبور',{exact:true}).fill('1234');await page.getByLabel('تکرار رمز عبور',{exact:true}).fill('1234');await page.getByRole('button',{name:'ساخت حساب',exact:true}).click();
  const period=page.getByLabel('بازه وضعیت مالی');await expect(period).toHaveAttribute('data-select-mode','native');
  for(let i=0;i<2;i++){await period.dispatchEvent('pointerdown',{button:0,pointerType:'touch'});await period.dispatchEvent('click');await expect(page.locator('.anchored-select-menu')).toHaveCount(0);}
  await period.selectOption('month');await expect(period).toHaveValue('month');
  await page.getByRole('button',{name:'تنظیمات',exact:true}).click();
  await expect(page.getByLabel('زمان قفل خودکار')).toHaveAttribute('data-select-mode','native');
  await page.getByRole('button',{name:'پشتیبان‌گیری و بازیابی',exact:true}).click();
  const row=page.locator('.auto-backup-panel .security-setting').first();await expect(row).toHaveClass(/security-setting/);
  const label=row.locator('b'),toggle=row.getByRole('switch');await toggle.scrollIntoViewIfNeeded();const a=(await label.boundingBox())!,b=(await toggle.boundingBox())!;expect(b.x+b.width).toBeLessThan(a.x);expect(Math.abs(a.y+a.height/2-b.y-b.height/2)).toBeLessThan(3);
  const before=await toggle.getAttribute('aria-checked');await toggle.click();await expect(toggle).toHaveAttribute('aria-checked',before==='true'?'false':'true');
 });
}
