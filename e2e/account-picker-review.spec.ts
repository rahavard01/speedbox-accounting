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
   await press('افزودن حساب محلی');await page.getByLabel('نام حساب',{exact:true}).fill(name);await press('ایجاد حساب');
   await expect(page.locator('.workspace-name')).toContainText(name);await picker();
  }
  await expect(page.locator('.profile-choice')).toHaveCount(3);
  await expect(page.locator('.profile-choice[aria-current="true"]')).toContainText('حساب محلی');
  await page.getByRole('button',{name:'افزودن حساب ابری',exact:true}).click();
  await expect(page.getByRole('dialog',{name:'افزودن حساب ابری'})).toBeVisible();
  await page.getByLabel('نام کاربری',{exact:true}).fill('not-found-test');
  await page.getByLabel('رمز عبور',{exact:true}).fill('test-pass');
  await press('نمایش رمز عبور');await expect(page.getByLabel('رمز عبور',{exact:true})).toHaveAttribute('type','text');await press('پنهان کردن رمز عبور');
  await expect(page.getByLabel('رمز عبور',{exact:true})).toHaveAttribute('type','password');
  await expect(page.locator('.mb-password-eye')).toHaveCount(1);
  const field = page.getByLabel('رمز عبور',{exact:true});
  expect(await field.evaluate(el=>getComputedStyle(el).direction)).toBe('ltr');
  const inputBox=(await field.boundingBox())!, eyeBox=(await page.locator('.mb-password-eye').boundingBox())!;
  expect(eyeBox.x+eyeBox.width/2).toBeGreaterThan(inputBox.x+inputBox.width/2);
  expect(await page.locator('.account-login-form').evaluate(form=>!!(form.querySelector('label:last-of-type')!.compareDocumentPosition(form.querySelector('p.subtle')!)&Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
  await page.context().setOffline(true);await press('ورود');await expect(page.locator('dialog .mb-flash')).toContainText('اینترنت');
  await expect(page.locator('dialog .mb-flash')).toBeHidden({timeout:8000});await page.context().setOffline(false);
  await press('بازگشت');await expect(page.locator('.profile-choice')).toHaveCount(3);
  await page.getByRole('button',{name:'حذف فروشگاه'}).click();await press('انصراف');await expect(page.locator('.profile-choice')).toHaveCount(3);
  await page.getByRole('button',{name:'حذف فروشگاه'}).click();await press('حذف از این دستگاه');await expect(page.locator('.profile-choice')).toHaveCount(2);
  await expect(page.locator('.workspace-name')).toContainText('شخصی');
  await press('بستن پنجره');await page.reload();await expect(page.locator('.workspace-name')).toContainText('شخصی');await picker();await expect(page.locator('.profile-choice')).toHaveCount(2);
  await expect(page.getByRole('button',{name:'حذف شخصی'})).toBeDisabled();
 });
}
