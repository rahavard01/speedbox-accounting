import type {Page} from '@playwright/test';

// Exercise the real path from a clean install to the existing multi-profile screen.
export async function openAccounts(page: Page, url = '/') {
  await page.addInitScript(() => {
    if (/iPhone|iPad|iPod/.test(navigator.userAgent)) {
      Object.defineProperty(navigator, 'standalone', {value: true, configurable: true});
    }
  });
  await page.goto(url);
  await page.getByRole('button', {name:'تنظیمات', exact:true}).first().click();
  await page.getByRole('button', {name:'ورود به دفتر دیگر یا بازیابی مستقل'}).click();
  await page.locator('.mb-profiles').waitFor();
}
