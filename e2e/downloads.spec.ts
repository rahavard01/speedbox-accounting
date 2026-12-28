import { test, expect } from '@playwright/test';
const site = 'https://web.money-box.workers.dev';
for (const width of [320, 390, 1366]) {
  test(
    'about downloads, link actions and retry at ' + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.addInitScript(() => {
        const state = window as any;
        Object.defineProperty(navigator, 'clipboard', {
          value: {
            writeText: async (url: string) => {
              state.copied = url;
            },
          },
        });
        Object.defineProperty(navigator, 'share', {
          value: async ({ url }: { url: string }) => {
            state.shared = url;
          },
        });
        Object.defineProperty(navigator, 'canShare', { value: () => true });
        HTMLAnchorElement.prototype.click = function () {
          state.download = this.href;
        };
      });
      let requests = 0;
      await page.route(site + '/api/v1/downloads', (r) => {
        requests++;
        if (requests === 1) return r.abort();
        return r.fulfill({
          headers: { 'access-control-allow-origin': '*' },
          json: {
            android: { version: '0.4.24', size: 21170663 },
            windows: { version: '0.4.24', size: 19637999 },
          },
        });
      });
      const btn = (name: string) =>
        page.getByRole('button', { name, exact: true }).first();
      await page.goto('/');
      await btn('تنظیمات').click();
      const versions = page.locator('.mb-platforms button');
      await expect(versions).toHaveCount(3);
      expect(
        await versions.evaluateAll(
          (bs) => new Set(bs.map((b) => b.getBoundingClientRect().top)).size,
        ),
      ).toEqual(1);
      for (const [os, label] of [
        ['iphone', 'آیفون'],
        ['android', 'اندروید'],
        ['windows', 'ویندوز'],
      ]) {
        await btn(label).click();
        const dialog = page.locator('dialog[open]');
        await expect(dialog).toBeVisible();
        const url =
          os === 'iphone' ? site + '/' : site + '/api/v1/download/' + os;
        if (os === 'iphone') {
          expect(requests).toEqual(0);
          await expect(dialog.locator('.mb-qr')).toBeVisible({
            visible: width > 700,
          });
        } else {
          if (os === 'android') await btn('تلاش دوباره').click();
          await expect(dialog).toContainText(
            os === 'android' ? 'APK · 20.2 MB' : 'EXE · 18.7 MB',
          );
          await btn('دانلود فایل نصب').click();
          expect(await page.evaluate(() => (window as any).download)).toEqual(
            url,
          );
        }
        await btn('کپی لینک').click();
        expect(await page.evaluate(() => (window as any).copied)).toEqual(url);
        await btn('اشتراک‌گذاری').click();
        expect(await page.evaluate(() => (window as any).shared)).toEqual(url);
        expect(
          await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
        ).toBe(true);
        await btn('بستن پنجره').click();
      }
    },
  );
}
