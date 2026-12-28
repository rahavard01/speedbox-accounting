import {test, expect} from '@playwright/test';
test('Safari can install without the main bundle, API, or a storage response',async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(indexedDB,'databases',{value:()=>new Promise(()=>{})}));
  const requests:string[]=[];
  await page.route(/\/assets\/index-|\/api\//,route=>{requests.push(route.request().url());return route.abort()});
  await page.goto('/');
  await expect(page.locator('#mb-first h1')).toBeVisible();
  await expect(page.locator('#mb-first li')).toHaveCount(3);
  await expect(page.locator('#root > *, input, button')).toHaveCount(0);
  expect(requests).toEqual([]);
});
test('Safari keeps the protected migration route for previously used storage',async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(indexedDB,'databases',{value:async()=>[{name:'speedbox-accounting'}]}));
  await page.goto('/');
  await expect(page.locator('#root .mb-install')).toBeVisible({timeout:12000});
  await expect(page.locator('#mb-first')).toHaveCount(0);
  await expect(page.locator('.mobile-dock')).toHaveCount(0);
});
test('Home Screen opens the app, not the Safari guide',async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true}));
  await page.goto('/');
  await expect(page.locator('.mobile-dock')).toBeVisible({timeout:15000});
  await expect(page.locator('#mb-first,.mb-install')).toHaveCount(0);
});
test('failed stylesheet on Home Screen offers retry with no account data',async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true}));
  await page.route('**/assets/index-*.css',r=>r.abort());
  await page.goto('/');
  await expect(page.locator('#mb-retry a')).toBeVisible();
  await expect(page.locator('#root > *, input')).toHaveCount(0);
});
