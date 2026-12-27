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
  await press('رمز عبور برنامه را فراموش کرده‌ام');
  await page.locator('dialog input[type=text]').fill(code);
  await fields.first().fill('replacement');
  await fields.last().fill('replacement');
  await press('دریافت کد بازیابی');
  await page.locator('dialog .mb-check input').check();
  await press('ذخیره رمز عبور جدید');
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
  await page.locator('dialog input[type=file]').setInputFiles({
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
  await press('حساب‌های من');
  await page.locator('dialog button').filter({ hasText: 'اطلاعات من' }).click();
  await expect(page.locator('.workspace-name')).toContainText('اطلاعات من');
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.locator('.signin-returning')).toBeVisible();
});

test('a second named account survives reload and keeps its own data behind the same lock', async ({
  page,
}) => {
  const press = async (name: string) => page.getByRole('button', { name, exact: true }).first().click();
  await page.goto('/');
  await press('ثبت سند');
  await press('دریافت');
  await page.getByLabel('توضیحات (اختیاری)', { exact: true }).fill('فروش آزمایشی');
  await page.getByLabel('مبلغ (تومان)', { exact: true }).fill('150000');
  await press('ثبت دریافت');
  const entry = page.getByText('فروش آزمایشی', { exact: true });
  await expect(entry.first()).toBeVisible();
  await press('تنظیمات');
  await page.getByRole('switch', { name: 'قفل برنامه' }).click();
  await page.getByLabel('رمز عبور', { exact: true }).fill('4207');
  await page.getByLabel('تکرار رمز عبور', { exact: true }).fill('4207');
  await press('دریافت کد بازیابی');
  await page.locator('dialog .mb-check input').check();
  await press('فعال‌سازی و قفل برنامه');
  const enter = async () => {
    await page.getByLabel('رمز عبور برنامه', { exact: true }).fill('4207');
    await press('ورود');
    await press('تنظیمات');
    await press('حساب‌های من');
  };
  await enter();
  await press('افزودن حساب');
  await page.getByLabel('نام حساب', { exact: true }).fill('اطلاعات من');
  await press('ایجاد حساب');
  await expect(page.locator('dialog [role=alert]')).toBeVisible();
  await page.getByLabel('نام حساب', { exact: true }).fill('فروشگاه');
  await press('ایجاد حساب');
  await expect(page.locator('.workspace-name')).toContainText('فروشگاه');
  await expect(entry).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.app,.mb-profiles')).toHaveCount(0);
  await enter();
  await expect(page.locator('dialog .profile-choice:disabled')).toContainText('فروشگاه');
  await page.locator('dialog button').filter({ hasText: 'اطلاعات من' }).click();
  await expect(page.locator('.workspace-name')).toContainText('اطلاعات من');
  await expect(entry.first()).toBeVisible();
});
