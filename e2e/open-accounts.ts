import type { Page } from '@playwright/test';

// Exercise the real path from a clean install to the existing multi-profile screen.
export async function openAccounts(page: Page, url = '/') {
  await page.addInitScript(() => {
    if (
      /iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
    ) {
      Object.defineProperty(navigator, 'standalone', { value: true, configurable: true });
    }
  });
  await page.goto(url);
  for (const name of [
    'تنظیمات',
    'همگام‌سازی بین دستگاه‌ها',
    'ورود به حساب ابری',
    'بازیابی رمز عبور یا ورود به حساب دیگر',
  ]) {
    await page.getByRole('button', { name, exact: true }).first().click();
  }
  await page.locator('.mb-profiles').waitFor();
}
