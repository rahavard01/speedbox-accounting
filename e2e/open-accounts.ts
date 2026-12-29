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
  await page.locator('.app').waitFor();
  // The account picker now stays inside Settings. Explicitly exercise the
  // historical sign-in flow using the same flag as Sign out.
  await page.evaluate(()=>sessionStorage.setItem('mb-choose','1'));
  await page.reload();
  await page.locator('.mb-profiles').waitFor();
}
