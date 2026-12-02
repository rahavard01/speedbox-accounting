import {test,expect} from '@playwright/test';
test('account reports and shared mobile dialog layout',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/');
 await page.getByRole('button',{name:'ساخت حساب جدید'}).click();await page.getByLabel('نام کاربری').fill('reports-test');await page.getByLabel('رمز عبور',{exact:true}).fill('test-password-1234');await page.getByLabel('تکرار رمز عبور',{exact:true}).fill('test-password-1234');await page.getByRole('button',{name:'ساخت حساب',exact:true}).click();
 await page.getByRole('button',{name:'منو',exact:true}).click();await page.getByRole('button',{name:'گزارش‌های مالی',exact:true}).click();
 const reports=page.locator('.account-reports');await expect(reports).toBeVisible();
 await reports.getByRole('button',{name:'گزارش صورتحساب',exact:true}).click();await expect(reports.getByText('برای مشاهده صورتحساب، یک حساب انتخاب کنید.')).toBeVisible();
 await reports.getByRole('button',{name:'انتخاب حساب گزارش',exact:true}).click();const picker=page.getByRole('dialog',{name:'انتخاب حساب — انتخاب حساب گزارش',exact:true});await expect(picker).toBeVisible();await picker.getByRole('button',{name:'بانک‌ها',exact:true}).click();await picker.getByRole('button',{name:'بانک',exact:true}).click();await expect(reports.getByText('مانده اول دوره',{exact:true})).toBeVisible();
 await reports.getByRole('button',{name:'این هفته',exact:true}).click();await expect(reports.getByRole('button',{name:'این هفته',exact:true})).toHaveAttribute('aria-pressed','true');
 await reports.getByRole('button',{name:'گزارش مانده حساب',exact:true}).click();await expect(reports.getByText('بانک‌ها',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'منو',exact:true}).click();await page.getByRole('button',{name:'اشخاص',exact:true}).click();await page.getByRole('button',{name:'افزودن شخص',exact:true}).click();await page.getByRole('button',{name:'انتخاب آیکون حساب',exact:true}).click();
 const icon=page.getByRole('dialog',{name:'انتخاب آیکون حساب',exact:true});await expect(icon.locator('.icon-search')).toHaveCSS('flex-direction','row');await expect(icon.locator('.icon-search input')).toBeVisible();
});
