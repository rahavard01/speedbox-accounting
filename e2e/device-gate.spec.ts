import { test, expect } from '@playwright/test';
import { derive, seal } from '../src/vault.mjs';
import { emptyBook } from '../src/core.mjs';

test('device lock gates every profile, survives recovery, and keeps restored data separate', async ({
  page,
}) => {
  test.setTimeout(80000);
  const press = async (name: string) => page.getByRole('button', { name, exact: true }).first().click();
  const settings = async () => {
    await press('تنظیمات');
    await press('قفل برنامه');
  };
  const fields = page.locator('dialog input[type=password]');
  await page.goto('/');
  await settings();
  await expect(page.locator('.sidebar-bottom')).toHaveCount(0);
  await page.locator('#lock-area [role=switch]').first().click();
  await fields.first().fill('start-test');
  await fields.last().fill('start-test');
  await press('دریافت کد بازیابی');
  const code = await page.locator('dialog .recovery-code').innerText();
  await page.locator('dialog .mb-check input').check();
  await press('فعال‌سازی و قفل برنامه');
  const login = async (pass: string) => {
    await page.locator('.signin-input input').fill(pass);
    await press('ورود');
  };
  await expect(page.locator('.signin-returning')).toBeVisible();
  await press('رمز برنامه را فراموش کرده‌ام');
  await page.locator('dialog input[type=text]').fill(code);
  await fields.first().fill('replacement');
  await fields.last().fill('replacement');
  await press('دریافت کد بازیابی');
  await page.locator('dialog .mb-check input').check();
  await press('ذخیره رمز جدید');
  await expect(page.locator('dialog')).toHaveCount(0);
  await login('start-test');
  await expect(page.locator('.signin-error')).toBeVisible();
  await login('replacement');
  await press('تنظیمات');
  await press('پشتیبان‌گیری و بازیابی');
  await press('بازیابی فایل پشتیبان');
  const file = {
    format: 'sba-encrypted-v1',
    name: 'restore-123',
    payload: await seal(await derive('restore-123', 'test-123'), emptyBook()),
  };
  await page
    .locator('dialog input[type=file]')
    .setInputFiles({
      name: 'file.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(file)),
    });
  await press('بازیابی در حساب جدید');
  await fields.first().fill('wrong');
  await press('بازیابی');
  await expect(page.locator('dialog [role=alert]')).toBeVisible();
  await fields.first().fill('test-123');
  await press('بازیابی');
  await expect(page.locator('.workspace-name')).toContainText('restore-123');
  await settings();
  await press('قفل کردن برنامه');
  await expect(page.locator('.signin-returning')).toBeVisible();
  await page.reload();
  await expect(page.locator('.signin-returning')).toBeVisible();
  await expect(page.locator('.app,.mb-profiles')).toHaveCount(0);
  await expect(page.getByText('تغییر حساب کاربری')).toHaveCount(0);
  await login('replacement');
  await press('تنظیمات');
  await press('تغییر حساب');
  await page.locator('dialog button').filter({ hasText: 'اطلاعات من' }).click();
  await expect(page.locator('.workspace-name')).toContainText('اطلاعات من');
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.locator('.signin-returning')).toBeVisible();
});
