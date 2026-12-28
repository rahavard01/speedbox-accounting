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
  await expect(page.locator('#mb-first.ready h1')).toBeVisible();
  await expect(page.getByRole('heading',{level:1})).toHaveCount(1);
  await expect(page.getByRole('listitem')).toHaveCount(3);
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
test('install guide uses local Vazirmatn and scales from narrow to large phones',async({page})=>{
  await page.goto('/');
  const guide=page.locator('#mb-first');
  await expect(guide.locator('li b')).toHaveText(['Share','Add to Home Screen','Add']);
  const heading=guide.locator('h1');
  await expect(heading).toHaveCSS('font-size','15px');
  await expect(heading).toHaveCSS('font-weight','400');
  await expect(heading).toHaveCSS('line-height','28px');
  await page.evaluate(async()=>{await document.fonts.ready});
  expect(await page.evaluate(()=>document.fonts.check('400 15px MBGuide','برنامه'))).toBe(true);
  for(const [width,height] of [[320,495],[375,555],[390,665],[430,730]]){
    await page.setViewportSize({width,height});
    await expect(guide.locator('li').last()).toBeInViewport({ratio:0.99});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const icon=await guide.locator('header svg').boundingBox();
    const name=await guide.locator('strong').boundingBox();
    expect(icon!.y+icon!.height).toBeLessThan(name!.y);
    expect(Math.abs(icon!.x+icon!.width/2-width/2)).toBeLessThan(1);
  }
});
