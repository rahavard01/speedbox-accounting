import {test,expect} from '@playwright/test';
test('manual and background lock return to the remembered account and require the password',async({page})=>{
 await page.setViewportSize({width:1100,height:800});await page.goto('/');await page.getByRole('button',{name:'ساخت حساب جدید',exact:true}).click();
 await page.getByLabel('نام کاربری').fill('security-lock-test');await page.getByLabel('رمز عبور',{exact:true}).fill('strong lock test password');await page.getByLabel('تکرار رمز عبور',{exact:true}).fill('strong lock test password');await page.getByRole('button',{name:'ساخت حساب',exact:true}).click();
 await expect(page.getByRole('heading',{name:'داشبورد',exact:true})).toBeVisible();await page.getByRole('button',{name:'تنظیمات',exact:true}).click();
 await expect(page.getByLabel('زمان قفل خودکار')).toHaveValue('0');await page.getByRole('button',{name:'قفل کردن برنامه'}).click();
 await expect(page.getByText('برنامه قفل است',{exact:true})).toBeVisible();await expect(page.getByLabel('نام کاربری')).toHaveCount(0);await expect(page.getByText('security-lock-test',{exact:true})).toBeVisible();
 await page.getByLabel('رمز عبور',{exact:true}).fill('wrong password');await page.getByRole('button',{name:'ورود',exact:true}).click();await expect(page.getByRole('alert')).toBeVisible();
 await page.getByLabel('رمز عبور',{exact:true}).fill('strong lock test password');await page.getByRole('button',{name:'ورود',exact:true}).click();await expect(page.getByRole('heading',{name:'داشبورد',exact:true})).toBeVisible();
 await page.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=> 'hidden'});document.dispatchEvent(new Event('visibilitychange'));});
 await expect(page.getByRole('heading',{name:'داشبورد',exact:true})).toHaveCount(0);
 await page.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=> 'visible'});document.dispatchEvent(new Event('visibilitychange'));});
 await expect(page.getByText('برنامه قفل است',{exact:true})).toBeVisible();
 await page.getByLabel('رمز عبور',{exact:true}).fill('strong lock test password');await page.getByRole('button',{name:'ورود',exact:true}).click();await expect(page.getByRole('heading',{name:'داشبورد',exact:true})).toBeVisible();
});
