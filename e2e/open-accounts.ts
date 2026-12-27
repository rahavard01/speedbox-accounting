import type { Page } from '@playwright/test';

// Exercise the real path from a clean install to the existing multi-profile screen.
export async function openAccounts(page: Page, url = '/') {
  await page.addInitScript(() => {
    if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) {
      Object.defineProperty(navigator, 'standalone', { value: true, configurable: true });
    }
  });
  await page.goto(url);
  await page.getByRole('button', { name: 'تنظیمات', exact: true }).first().click();
  await page.getByRole('button', { name: 'پشتیبان‌گیری', exact: true }).click();
  await page.getByRole('button', { name: 'بازیابی از فایل', exact: true }).click();
  await page.getByRole('button', { name: 'بازیابی در حساب جداگانه', exact: true }).click();
  await page.locator('.signin-task').getByRole('button', { name: 'بازگشت', exact: true }).click();
  await page.locator('.mb-profiles').waitFor();
}
