import {test,expect} from '@playwright/test';
test('reminder list, exact-time badge, single form and equal desktop dropdown widths',async({page})=>{
 await page.setViewportSize({width:1280,height:844});await page.clock.setFixedTime(new Date('2026-12-07T12:00:00'));await page.goto('/');
 await page.getByRole('button',{name:'ساخت حساب جدید'}).click();await page.getByLabel('نام کاربری').fill('reminders-test');await page.getByLabel('رمز عبور',{exact:true}).fill('1234');await page.getByLabel('تکرار رمز عبور',{exact:true}).fill('1234');await page.getByRole('button',{name:'ساخت حساب',exact:true}).click();
 const nav=page.locator('.nav-groups [data-section=reminders]');await nav.click();await expect(page.getByRole('heading',{name:'فهرست یادآوری‌ها'})).toBeVisible();await expect(page.getByText('برنامه هزینه‌های دوره‌ای',{exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'یادآوری جدید',exact:true}).click();const form=page.locator('.reminder-form');await expect(form).toBeVisible();
 const select=form.getByLabel('جهت',{exact:true});await select.click();const popup=page.locator('.anchored-select-menu');await expect(popup).toBeVisible();
 const a=(await select.boundingBox())!,b=(await popup.boundingBox())!;expect(Math.abs(a.width-b.width)).toBeLessThanOrEqual(1);expect(Math.abs(a.x-b.x)).toBeLessThanOrEqual(1);await popup.getByRole('option',{name:'صرفاً یادآوری'}).click();
 await form.getByLabel('عنوان',{exact:true}).fill('موعد امروز');await form.getByLabel('ساعت',{exact:true}).fill('0900');await form.getByRole('button',{name:'ثبت یادآوری',exact:true}).click();
 const row=page.locator('[data-reminder-group=due] .reminder-row');await expect(row).toHaveCount(1);await expect(row).toContainText('موعد امروز');await expect(nav.locator('em')).toHaveText('۱');
 await row.getByRole('button',{name:'انجام شد',exact:true}).click();await expect(nav.locator('em')).toHaveCount(0);await expect(page.locator('[data-reminder-group=done] .reminder-row')).toContainText('موعد امروز');
 await page.getByRole('button',{name:'یادآوری جدید',exact:true}).click();await form.getByLabel('عنوان',{exact:true}).fill('موعد امشب');await form.getByLabel('ساعت',{exact:true}).fill('2100');await form.getByRole('button',{name:'ثبت یادآوری',exact:true}).click();
 await expect(page.locator('[data-reminder-group=waiting] .reminder-row')).toContainText('موعد امشب');await expect(nav.locator('em')).toHaveCount(0);
 await page.setViewportSize({width:390,height:844});await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
