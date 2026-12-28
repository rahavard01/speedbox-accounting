import { test, expect } from '@playwright/test';

const site = 'https://rahavard01.github.io/speedbox-accounting/';
const email = 'Rahavard01@gmail.com';

for (const width of [320, 390, 1366]) {
  test('About links and contact at ' + width, async ({ page, context }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.addInitScript(() => {
      const state = window as any;
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async (text: string) => {
            if (state.denyCopy) throw Error('denied');
            state.copied = text;
          },
        },
      });
    });
    await context.route(site + '**', (route) => {
      const path = route.request().url().slice(site.length);
      if (!/^(support\.html|privacy\.html|assets\/[a-z0-9.-]+)$/.test(path)) return route.abort();
      return route.fulfill({ path: 'docs/' + path });
    });
    await page.goto('/');
    await page.getByRole('button', { name: 'تنظیمات', exact: true }).first().click();
    const links = page.locator('.mb-about-links');
    for (const [path, name] of [
      ['support', 'راهنما'],
      ['privacy', 'حریم خصوصی'],
    ]) {
      const link = links.getByRole('link', { name, exact: true });
      await expect(link).toHaveAttribute('href', site + path + '.html');
      const opened = context.waitForEvent('page');
      await link.click();
      const tab = await opened;
      await expect(tab.locator('h1')).toHaveText(name);
      await expect(tab.locator('a')).toHaveCount(1);
      await expect(tab.locator('footer a')).toHaveAttribute(
        'href',
        'mailto:' + email + '?subject=MONEYBOX%20Support',
      );
      if (path === 'support') {
        await expect(tab.locator('details')).toHaveCount(7);
        for (const question of await tab.locator('details').all()) {
          if (!(await question.locator('p').isVisible())) await question.locator('summary').click();
          await expect(question.locator('p')).toBeVisible();
        }
      } else {
        await expect(tab.locator('section')).toHaveCount(5);
        await expect(tab.locator('article')).toContainText('فقط روی همین دستگاه می‌ماند');
      }
      expect(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await tab.close();
    }
    await links.getByRole('button', { name: 'تماس با پشتیبانی' }).click();
    const dialog = page.getByRole('dialog', { name: 'تماس با پشتیبانی' });
    await dialog.getByText('کپی آدرس ایمیل').click();
    await expect(dialog.getByText('کپی شد')).toBeVisible();
    expect(await page.evaluate(() => (window as any).copied)).toBe(email);
    await dialog.getByRole('button', { name: 'بستن پنجره' }).click();
    await page.evaluate(() => {
      (window as any).denyCopy = true;
    });
    await links.getByRole('button', { name: 'تماس با پشتیبانی' }).click();
    await dialog.getByText('کپی آدرس ایمیل').click();
    await expect(dialog.getByRole('textbox')).toHaveValue(email);
    expect(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth + 1)).toBe(true);
  });
}
