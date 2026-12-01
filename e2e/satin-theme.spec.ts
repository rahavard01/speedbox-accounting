import {test,expect} from '@playwright/test';
test('satin finish in all palettes without changing dashboard geometry',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/');await page.getByRole('button',{name:'ساخت حساب جدید'}).click();await page.getByLabel('نام کاربری').fill('satin-theme');await page.getByLabel('رمز عبور',{exact:true}).fill('1234');await page.getByLabel('تکرار رمز عبور',{exact:true}).fill('1234');await page.getByRole('button',{name:'ساخت حساب',exact:true}).click();
 const overview=page.locator('.ledger-overview'),metric=page.locator('.ledger-metric').first();await expect(overview).toBeVisible();const initial=await overview.boundingBox();
 for(const theme of ['midnight','dark','light','emerald','gold','violet','graphite','paper','sand','ocean','sage','obsidian']){
  await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);
  expect(await overview.evaluate(e=>getComputedStyle(e).backgroundImage)).toContain('gradient');
  for(const card of await page.locator('.ledger-metric').all())expect(await card.evaluate(e=>getComputedStyle(e).backgroundImage)).toContain('gradient');
  expect(await overview.evaluate(e=>getComputedStyle(e).animationName)).toBe('none');
  const box=await overview.boundingBox();expect(Math.abs(box!.width-initial!.width)).toBeLessThanOrEqual(1);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 }
 await page.getByRole('button',{name:'ثبت درآمد',exact:true}).click();await expect(page.locator('.entry-modal')).toBeVisible();expect(await page.locator('.entry-modal .primary').evaluate(e=>getComputedStyle(e).backgroundImage)).toContain('gradient');
});
