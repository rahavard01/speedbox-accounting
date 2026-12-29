import {openAccounts} from './open-accounts';
import {test,expect} from '@playwright/test';
test('reminder list, exact-time badge, single form and equal desktop dropdown widths',async({page})=>{
 await page.setViewportSize({width:1280,height:844});await page.clock.setFixedTime(new Date('2026-12-07T12:00:00'));await openAccounts(page,'/');
 await page.getByRole('button',{name:'ساخت حساب جدید'}).click();await page.getByLabel('نام کاربری').fill('reminders-test');await page.getByLabel('رمز عبور',{exact:true}).fill('1234');await page.getByLabel('تکرار رمز عبور',{exact:true}).fill('1234');await page.getByRole('button',{name:'ساخت حساب',exact:true}).click();
 const nav=page.locator('.nav-groups [data-section=reminders]');await nav.click();await expect(page.getByRole('heading',{name:'فهرست یادآوری‌ها'})).toBeVisible();await expect(page.getByText('برنامه هزینه‌های دوره‌ای',{exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'یادآوری جدید',exact:true}).click();const form=page.locator('.reminder-form');await expect(form).toBeVisible();
 const select=form.getByLabel('جهت',{exact:true});await select.scrollIntoViewIfNeeded();await select.press('ArrowDown');const popup=page.locator('.anchored-select-menu');await expect(popup).toBeVisible();
 const a=(await select.boundingBox())!,b=(await popup.boundingBox())!;expect(Math.abs(a.width-b.width)).toBeLessThanOrEqual(1);expect(Math.abs(a.x-b.x)).toBeLessThanOrEqual(1);await popup.getByRole('option',{name:'صرفاً یادآوری'}).click();
 await form.getByLabel('عنوان',{exact:true}).fill('موعد امروز');await form.getByLabel('ساعت',{exact:true}).fill('0900');await form.getByRole('button',{name:'ثبت یادآوری',exact:true}).click();
 const row=page.locator('[data-reminder-group=due] .mb-line');await expect(row).toHaveCount(1);await expect(row).toContainText('موعد امروز');await expect(nav.locator('em')).toHaveText('۱');
 await row.getByRole('button',{name:'انجام شد',exact:true}).click();await expect(nav.locator('em')).toHaveCount(0);await expect(page.locator('[data-reminder-group=done]')).toHaveCount(0);await page.locator('.reminder-summary button').filter({hasText:'انجام‌شده'}).click();const completed=page.locator('[data-reminder-group=done] .mb-line');await expect(completed).toContainText('موعد امروز');await expect(completed.getByRole('button')).toHaveCount(1);await expect(completed.getByRole('button',{name:'حذف',exact:true})).toHaveAttribute('data-tone','danger');await completed.getByRole('button',{name:'حذف',exact:true}).click();const confirmDelete=page.getByRole('dialog',{name:'حذف از فهرست',exact:true});await expect(confirmDelete).toBeVisible();await confirmDelete.getByRole('button',{name:'حذف از فهرست',exact:true}).click();await expect(completed).toHaveCount(0);await page.locator('.reminder-summary button').filter({hasText:'انجام‌شده'}).click();
 await expect(page.locator('.reminder-summary button[aria-pressed=true]')).toHaveCount(0);
 await page.getByRole('button',{name:'یادآوری جدید',exact:true}).click();
 // RecordEditor moves focus on the next frame. Let it finish before typing.
 await expect(form).toBeFocused();
 await form.getByLabel('عنوان',{exact:true}).fill('موعد امشب');
 const time = form.getByLabel('ساعت',{exact:true});
 await time.fill('2100');
 await expect(time).toHaveValue('۲۱:۰۰');
 await form.getByRole('button',{name:'ثبت یادآوری',exact:true}).click();
 await expect(form).toHaveCount(0);
 await expect(page.locator('[data-reminder-group=waiting] .mb-line')).toContainText('موعد امشب');await expect(nav.locator('em')).toHaveCount(0);
 await page.setViewportSize({width:390,height:844});await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});

test('mobile reminder quick action opens modal on dashboard; separate row controls and settings',async({page})=>{
 await page.setViewportSize({width:390,height:844});await openAccounts(page,'/');await page.getByRole('button',{name:'ساخت حساب جدید'}).click();await page.getByLabel('نام کاربری').fill('reminder-modal');await page.getByLabel('رمز عبور',{exact:true}).fill('1234');await page.getByLabel('تکرار رمز عبور',{exact:true}).fill('1234');await page.getByRole('button',{name:'ساخت حساب',exact:true}).click();
 await page.locator('.quick-reminder').click();const modal=page.getByRole('dialog',{name:'یادآوری جدید',exact:true});await expect(modal).toBeVisible();await expect(page.locator('.workspace-header h1')).toHaveText('داشبورد');await expect(page.locator('.mobile-dock button').first()).toHaveText('داشبورد');await modal.getByLabel('عنوان',{exact:true}).fill('یادآوری نمونه');await modal.getByRole('button',{name:'ثبت یادآوری',exact:true}).click();await expect(modal).toHaveCount(0);
 await page.getByRole('button',{name:'منو',exact:true}).click();await page.locator('.nav-groups [data-section=reminders]').click();const row=page.locator('.mb-line').filter({hasText:'یادآوری نمونه'}),actions=row.locator('.mb-actions');await expect(actions.getByRole('button')).toHaveText(['انجام شد','ویرایش','حذف']);expect(Math.abs((await actions.boundingBox())!.width-(await row.boundingBox())!.width+26)).toBeLessThanOrEqual(2);
 await actions.getByRole('button',{name:'ویرایش',exact:true}).click();await expect(page.getByRole('dialog',{name:'ویرایش یادآوری',exact:true})).toBeVisible();await page.getByRole('dialog',{name:'ویرایش یادآوری',exact:true}).getByRole('button',{name:'بستن',exact:true}).click();
 await actions.getByRole('button',{name:'حذف',exact:true}).click();const confirmDelete=page.getByRole('dialog',{name:'حذف یادآوری',exact:true});await expect(confirmDelete).toBeVisible();await confirmDelete.getByRole('button',{name:'حذف یادآوری',exact:true}).click();await expect(row).toHaveCount(0);await page.locator('.mobile-dock').getByRole('button',{name:'تنظیمات',exact:true}).click();await expect(page.locator('.reminder-notifications')).toBeVisible();
});
