import {test,expect} from '@playwright/test';
for(const viewport of [{width:1280,height:900},{width:390,height:844}]){
 test(`account management, feedback, password visibility ${viewport.width}`,async({page})=>{
  await page.setViewportSize(viewport);await page.goto('/');
  const press=(name:string)=>page.getByRole('button',{name,exact:true}).first().click();
  await expect(page.locator('.workspace-name')).toContainText('MONEYBOX');
  const picker=async()=>{await press('تنظیمات');await press('حساب‌های من')};
  await picker();await expect(page.getByRole('button',{name:'حذف MONEYBOX'})).toBeDisabled();
  await press('بستن پنجره');
  const toggle=page.getByRole('switch',{name:'قفل برنامه',exact:true});
  await expect(toggle).toHaveCSS('width',viewport.width>=850?'42px':'44px');
  await expect(toggle).toHaveCSS('height',viewport.width>=850?'24px':'26px');
  await press('حساب‌های من');
  for(const name of ['فروشگاه','شخصی']){
   await press('افزودن حساب');await page.getByLabel('نام حساب',{exact:true}).fill(name);await press('ایجاد حساب');
   await expect(page.locator('.workspace-name')).toContainText(name);await picker();
  }
  await expect(page.locator('.profile-choice')).toHaveCount(3);
  await expect(page.locator('.profile-choice[aria-current="true"]')).toContainText('فعال');
  await expect(page.getByText('حساب محلی',{exact:true})).toHaveCount(0);
  await press('بستن پنجره');
  await page.getByRole('switch',{name:'همگام‌سازی بین دستگاه‌ها'}).click();
  await press('ورود به حساب کاربری');
  await expect(page.getByRole('dialog',{name:'ورود به حساب کاربری'})).toBeVisible();
  await page.getByLabel('نام کاربری',{exact:true}).fill('not-found-test');
  await page.getByLabel('رمز عبور',{exact:true}).fill('test-pass');
  await press('نمایش رمز عبور');await expect(page.getByLabel('رمز عبور',{exact:true})).toHaveAttribute('type','text');await press('پنهان کردن رمز عبور');
  await expect(page.getByLabel('رمز عبور',{exact:true})).toHaveAttribute('type','password');
  await expect(page.locator('.mb-password-eye')).toHaveCount(1);
  const field = page.getByLabel('رمز عبور',{exact:true});
  expect(await field.evaluate(el=>getComputedStyle(el).direction)).toBe('ltr');
  const inputBox=(await field.boundingBox())!, eyeBox=(await page.locator('.mb-password-eye').boundingBox())!;
  expect(eyeBox.x+eyeBox.width/2).toBeGreaterThan(inputBox.x+inputBox.width/2);
  await expect(page.locator('dialog[open] .dialog-help')).toContainText('جایگزین');
  await page.context().setOffline(true);await press('ورود');await expect(page.locator('dialog .mb-flash')).toContainText('اینترنت');
  await expect(page.locator('dialog .mb-flash')).toBeHidden({timeout:8000});await page.context().setOffline(false);
  await press('بازگشت');await press('بستن پنجره');await press('حساب‌های من');await expect(page.locator('.profile-choice')).toHaveCount(3);
  await page.getByRole('button',{name:'حذف فروشگاه'}).click();await press('انصراف');await expect(page.locator('.profile-choice')).toHaveCount(3);
  await page.getByRole('button',{name:'حذف فروشگاه'}).click();await press('حذف حساب');await expect(page.locator('.profile-choice')).toHaveCount(2);
  await expect(page.locator('.workspace-name')).toContainText('شخصی');
  await press('بستن پنجره');await page.reload();await expect(page.locator('.workspace-name')).toContainText('شخصی');await picker();await expect(page.locator('.profile-choice')).toHaveCount(2);
  await expect(page.getByRole('button',{name:'حذف شخصی'})).toBeDisabled();
 });
}
