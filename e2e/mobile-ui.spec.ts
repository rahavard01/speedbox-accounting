import {openAccounts} from './open-accounts';
import {test,expect} from '@playwright/test';
test('mobile Persian dates, drawer, branding and themes',async({page})=>{
 await page.setViewportSize({width:390,height:844});await openAccounts(page,'/');
 await page.getByRole('button',{name:'ساخت حساب جدید'}).click();await page.getByLabel('نام کاربری').fill('mobile-layout');
 await page.getByLabel('رمز عبور',{exact:true}).fill('1234');
 await page.getByLabel('تکرار رمز عبور',{exact:true}).fill(await page.getByLabel('رمز عبور',{exact:true}).inputValue());await page.getByRole('button',{name:'ساخت حساب',exact:true}).click();
 await expect(page.getByRole('heading',{name:'داشبورد',exact:true})).toBeVisible();
 await expect(page.locator('.preview-banner')).toHaveCount(0);
 await page.getByRole('button',{name:'منو',exact:true}).click();
 await expect(page.locator('#app-sidebar')).toHaveClass(/open/);
 await expect.poll(()=>page.evaluate(()=>document.body.style.position)).toBe('fixed');
 await page.getByRole('button',{name:'یادآوری‌ها',exact:true}).click();
 await expect(page.getByRole('heading',{name:'یادآوری‌ها',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'یادآوری جدید',exact:true}).click();
 await expect(page.locator('.reminder-form')).toBeVisible();
 await expect(page.locator('input[type=date]')).toHaveCount(0);
 await expect(page.locator('.solar-control input').first()).toHaveValue(/^\d{4}\/\d{2}\/\d{2}$|^[۰-۹]{4}\/[۰-۹]{2}\/[۰-۹]{2}$/);
 await page.getByRole('button',{name:'باز کردن تقویم شمسی'}).first().click();
 await expect(page.getByRole('dialog',{name:'تقویم شمسی'})).toBeVisible();
 await page.getByRole('button',{name:'امروز',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 await page.getByRole('dialog',{name:'یادآوری جدید',exact:true}).getByRole('button',{name:'بستن',exact:true}).click();
 await page.getByRole('button',{name:'تنظیمات',exact:true}).click();
 await expect(page.locator('.theme-option')).toHaveCount(12);
 await page.getByRole('button',{name:'گرافیت مینیمال'}).click();
 await expect(page.locator('html')).toHaveAttribute('data-theme','graphite');
});

test('mobile workspace navigation and fast expense workflow',async({page})=>{
 await page.setViewportSize({width:390,height:844});await openAccounts(page,'/');await page.getByRole('button',{name:'ساخت حساب جدید'}).click();await page.getByLabel('نام کاربری').fill('workspace-test');await page.getByLabel('رمز عبور',{exact:true}).fill('long secure test password');await page.getByLabel('تکرار رمز عبور',{exact:true}).fill(await page.getByLabel('رمز عبور',{exact:true}).inputValue());await page.getByRole('button',{name:'ساخت حساب',exact:true}).click();
 await expect(page.getByRole('region',{name:'خلاصه مالی'})).toBeVisible();await page.getByRole('button',{name:'ثبت هزینه',exact:true}).click();await expect(page.getByRole('button',{name:'پرداخت',exact:true})).toHaveAttribute('aria-pressed','true');await page.getByRole('button',{name:'بستن',exact:true}).click();
 await page.getByRole('button',{name:'منو',exact:true}).click();await expect(page.locator('.nav-group')).toHaveCount(3);await expect(page.locator('.nav-groups [data-section=settings]')).toHaveCount(0);await page.getByRole('textbox',{name:'جستجوی منو'}).fill('بودجه');await expect(page.locator('.nav-group')).toHaveCount(1);await page.getByRole('button',{name:'بودجه‌بندی',exact:true}).click();await expect(page.getByRole('heading',{name:'بودجه‌بندی',exact:true})).toBeVisible();await expect(page.locator('#app-sidebar')).not.toHaveClass(/open/);
 await page.getByRole('button',{name:'رفتن به داشبورد'}).click();await expect(page.getByRole('heading',{name:'داشبورد',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'رفتن به داشبورد'})).toHaveAttribute('aria-current','page');await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
});
