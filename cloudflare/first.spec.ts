import {test, expect} from '@playwright/test';
test('Safari can install without the main bundle, API, or a storage response',async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(indexedDB,'databases',{value:()=>new Promise(()=>{})}));
  const requests:string[]=[];
  await page.route(/\/assets\/(?:index|views|ledger|framework)-|\/api\//,route=>{requests.push(route.request().url());return route.abort()});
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
  for(const [width,height,gap,padding] of [
    [320,495,18,12], [375,555,18,12], [390,665,30,17],
    [390,712,35,18.5], [430,730,37.8125,19.34375], [430,932,40,20],
  ]){
    await page.setViewportSize({width,height});
    const spacing=await guide.locator('ol').evaluate(el=>[
      parseFloat(getComputedStyle(el).marginTop),
      parseFloat(getComputedStyle(el.querySelector('li')!).paddingTop),
    ]);
    expect(spacing[0]).toBeCloseTo(gap,1);
    expect(spacing[1]).toBeCloseTo(padding,1);
    await expect(guide.locator('li').last()).toBeInViewport({ratio:0.99});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const icon=await guide.locator('header svg').boundingBox();
    const name=await guide.locator('strong').boundingBox();
    expect(icon!.y+icon!.height).toBeLessThan(name!.y);
    expect(Math.abs(icon!.x+icon!.width/2-width/2)).toBeLessThan(1);
  }
});

test.describe('installed launch recovery',()=>{
  test.use({serviceWorkers:'block'});
  test.beforeEach(async({page})=>{
    await page.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true}));
  });

  // Prevent the service worker from recovering the CSS from its own cache.
  test('failed stylesheet on Home Screen offers retry without displaying account data',async({page})=>{
    let offline = true;
    const errors: string[] = [];
    page.on('pageerror', e=>errors.push(e.message));
    await page.route(/\/assets\/index-.*\.css/, async r=>{
      if(!offline) return r.continue();
      await new Promise(resolve=>setTimeout(resolve,600));
      return r.abort();
    });
    await page.goto('/?mb-retry=1',{waitUntil:'commit'});
    const icon = page.locator('#mb-first.mb-loading header svg');
    await expect(icon).toBeVisible();
    const before = await icon.boundingBox();
    await expect(page.locator('#mb-retry a')).toBeVisible();
    expect(await icon.boundingBox()).toEqual(before);
    await expect(page.locator('#root')).toBeHidden();
    await expect(page.locator('#mb-retry p')).toHaveText('بارگذاری انجام نشد');
    await expect(page.locator('#mb-retry small')).toHaveText('با VPN مجدداً امتحان کنید.');
    await expect(page.locator('#mb-retry small')).toBeVisible();
    await expect(page.locator('#mb-retry a')).toHaveText('تلاش مجدد');
    await expect(page.locator('#mb-retry a')).toHaveCSS('margin-top','18px');
    const title = await page.locator('#mb-retry p').boundingBox();
    const hint = await page.locator('#mb-retry small').boundingBox();
    const button = await page.locator('#mb-retry a').boundingBox();
    expect(title!.y + title!.height).toBeLessThan(hint!.y);
    expect(hint!.y + hint!.height).toBeLessThan(button!.y);
    expect(errors).toEqual([]);
    offline = false;
    await page.locator('#mb-retry a').tap();
    await expect(page.locator('.mobile-dock')).toBeVisible({timeout:12000});
    await expect(page.locator('#mb-first')).toHaveCount(0);
    expect(new URL(page.url()).search).toBe('');
  });

  test('desktop sign-in keeps the launch screen spacing below the wordmark',async({page})=>{
    await page.setViewportSize({width:1366,height:864});
    await page.addInitScript(()=>{
      // Hold the local directory read to measure the transient sign-in screen.
      const get=IDBObjectStore.prototype.get;
      IDBObjectStore.prototype.get=function(key){
        if(key==='directory') return new EventTarget() as IDBRequest;
        return get.call(this,key);
      };
    });
    await page.goto('/',{waitUntil:'commit'});
    await expect(page.locator('.startup-status')).toContainText('در حال ورود');
    await expect(page.locator('.startup-brand img')).toHaveCSS('width','188px');
    const name=await page.locator('.startup-wordmark').boundingBox();
    const status=await page.locator('.startup-status').boundingBox();
    expect(status!.y-name!.y-name!.height).toBeCloseTo(36,0);
  });

  test('short landscape keeps the mark still and retry fully visible',async({page})=>{
    await page.setViewportSize({width:844,height:390});
    let release!:()=>void;
    const pause = new Promise<void>(resolve=>{release=resolve});
    await page.route('**/assets/index-*.js*',async route=>{await pause;await route.abort()});
    await page.goto('/?mb-retry=1',{waitUntil:'commit'});
    const icon = page.locator('#mb-first.mb-loading header svg');
    await expect(icon).toBeVisible();
    const before = await icon.boundingBox();
    release();
    await expect(page.locator('#mb-retry a')).toBeInViewport({ratio:1});
    expect(await icon.boundingBox()).toEqual(before);
  });

  test('loading indicator and retry are mutually exclusive',async({page})=>{
    let release!:()=>void;
    const pause = new Promise<void>(resolve=>{ release=resolve; });
    await page.route('**/assets/index-*.js',async route=>{await pause;await route.continue()});
    await page.goto('/',{waitUntil:'commit'});
    const first = page.locator('#mb-first.mb-loading');
    await expect(first.locator('.wait p')).toBeVisible();
    await expect(first.locator('.pulse i')).toHaveCount(3);
    await expect(first.locator('.pulse i').first()).toHaveCSS('animation-name','mb-pulse');
    await expect(first.locator('a')).toHaveCount(1);
    await page.waitForTimeout(1000);
    await expect(first.locator('.wait p')).toBeVisible();
    await expect(first.locator('a')).toBeHidden();
    release();
    await expect(page.locator('.mobile-dock')).toBeVisible({timeout:8000});
  });

  test('a failed entry gives one error, tap starts a clean launch',async({page})=>{
    let offline = true;
    await page.route('**/assets/index-*.js*', r=>offline ? r.abort() : r.continue());
    await page.goto('/?mb-retry=1&page=reminders#reminder=test');
    await expect(page.locator('#mb-first[data-stage=module] #mb-retry a')).toBeVisible();
    await expect(page.locator('#mb-first .wait')).toBeHidden();
    await expect(page.locator('#mb-retry p')).toHaveText('بارگذاری انجام نشد');
    await expect(page.locator('#mb-retry small')).toHaveText('با VPN مجدداً امتحان کنید.');
    await expect(page.locator('#mb-retry small')).toBeVisible();
    await expect(page.locator('#mb-retry a')).toHaveText('تلاش مجدد');
    await expect(page.locator('#root > *')).toHaveCount(0);
    offline=false;
    await page.locator('#mb-retry a').tap();
    await expect(page.locator('.mobile-dock')).toBeVisible({timeout:10000});
    expect(new URL(page.url()).searchParams.has('mb-retry')).toBe(false);
  });

  test('the single Vite entry and stylesheet start together and late CSS cannot expose unstyled content',async({page})=>{
    let release!:()=>void;
    const pause = new Promise<void>(resolve=>{release=resolve});
    const requests:string[]=[];
    await page.route(/\/assets\/.*\.(js|css)$/,async route=>{
      requests.push(new URL(route.request().url()).pathname);
      await pause;
      await route.continue();
    });
    await page.goto('/',{waitUntil:'commit'});
    await expect.poll(()=>requests.length).toBe(2);
    expect(requests.sort()).toEqual([
      await page.locator('script[data-entry]').getAttribute('data-entry'),
      await page.locator('script[data-entry]').getAttribute('data-style')
    ].sort());
    await expect(page.locator('#root')).toBeHidden();
    release();
    await expect(page.locator('.mobile-dock')).toBeVisible({timeout:8000});
    expect(requests).toHaveLength(2);
  });

  for(const ext of ['css','js']) {
    test('recovers a failed '+ext+' transfer without another tap',async({page})=>{
      let failed = false;
      await page.route('**/assets/index-*.'+ext,r=>{failed=true;return r.abort()});
      await page.goto('/');
      await expect(page.locator('.mobile-dock')).toBeVisible({timeout:12000});
      expect(failed).toBe(true);
      await expect(page.locator('#mb-first')).toHaveCount(0);
    });
  }

  test('starts without relying on stylesheet events or CSSOM access',async({page})=>{
    await page.addInitScript(()=>Object.defineProperty(CSSStyleSheet.prototype,'cssRules',{get(){throw new DOMException('Access denied','SecurityError')}}));
    await page.addInitScript(()=>document.addEventListener('load',e=>{
      if(e.target instanceof HTMLLinkElement && e.target.rel==='stylesheet')e.stopImmediatePropagation();
    },true));
    await page.goto('/');
    await expect(page.locator('.mobile-dock')).toBeVisible({timeout:8000});
  });

  test('a manual restart after a stalled security read preserves the original URL',async({page})=>{
    await page.addInitScript(()=>{
      if(!location.search.includes('mb-retry'))Object.defineProperty(IDBFactory.prototype,'open',{value:()=>new EventTarget()});
    });
    await page.goto('/?source=home#test');
    await expect(page.locator('.wait p')).toHaveText('در حال بارگذاری');
    await expect(page.locator('#mb-retry a')).toBeVisible({timeout:16000});
    await page.locator('#mb-retry a').tap();
    await expect(page.locator('.mobile-dock')).toBeVisible({timeout:8000});
    expect(new URL(page.url()).search+new URL(page.url()).hash).toBe('?source=home#test');
  });

  test('persistent storage stall stops safely and manual retry recovers',async({page})=>{
    await page.addInitScript(()=>{
      if(!sessionStorage.getItem('resume-test'))Object.defineProperty(IDBFactory.prototype,'open',{value:()=>new EventTarget()});
    });
    await page.goto('/?mb-retry=1');
    await expect(page.locator('#mb-retry a')).toBeVisible({timeout:16000});
    await expect(page.locator('#root > *')).toHaveCount(0);
    await expect(page.locator('#mb-first .wait')).toBeHidden();
    await expect(page.locator('#mb-first')).toHaveAttribute('data-stage','startup');
    await expect(page.locator('#mb-retry p')).toHaveText('بارگذاری انجام نشد');
    await expect(page.locator('#mb-retry small')).toHaveText('با VPN مجدداً امتحان کنید.');
    await expect(page.locator('#mb-retry small')).toBeVisible();
    await expect(page.locator('#mb-retry a')).toHaveText('تلاش مجدد');
    await page.evaluate(()=>sessionStorage.setItem('resume-test','yes'));
    await page.locator('#mb-retry a').tap();
    await expect(page.locator('.mobile-dock')).toBeVisible({timeout:9000});
  });
});

test('a very slow first transfer finishes in the same window and can post a receipt',async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true}));
  let documents=0, transfers=0, release!:()=>void;
  const pause=new Promise<void>(resolve=>{release=resolve});
  page.on('request',r=>{if(r.isNavigationRequest())documents++});
  await page.route('**/assets/index-*.js*',async route=>{
    transfers++;
    await pause;
    await route.continue();
  });
  await page.goto('/',{waitUntil:'commit'});
  await expect(page.locator('#mb-retry p')).toHaveText('بارگذاری انجام نشد',{timeout:16500});
  expect(documents).toBe(1);
  expect(transfers).toBe(1);
  release();
  await expect(page.locator('.mobile-dock')).toBeVisible({timeout:8000});
  await expect(page.locator('#mb-first')).toHaveCount(0);
  const press=(name:string)=>page.getByRole('button',{name,exact:true}).click();
  await press('ثبت سریع سند');
  await press('دریافت');
  await page.getByLabel('توضیحات (اختیاری)',{exact:true}).fill('Launch receipt');
  const amount=page.getByLabel('مبلغ (تومان)',{exact:true});
  await amount.fill('1000');
  await expect(amount).toHaveValue('1٬000');
  // Finish editing before tapping the submit button on the touch viewport.
  await amount.blur();
  const dialog=page.getByRole('dialog',{name:'ثبت تراکنش',exact:true});
  await dialog.getByRole('button',{name:'ثبت دریافت',exact:true}).tap();
  // Navigation stays inert until the entry has been committed.
  await expect(dialog).toHaveCount(0).catch(async error=>{
    const message=await dialog.innerText({timeout:1000}).catch(()=>'(no dialog)');
    throw new Error(String(error)+'\nReceipt form: '+message);
  });
  await press('رفتن به تراکنش‌ها');
  await expect(page.getByText('Launch receipt',{exact:true}).first()).toBeVisible();
});

test('inline launcher preserves saved theme and responsive branding', async ({page})=>{
  await page.addInitScript(()=>localStorage.setItem('sba-theme','light'));
  await page.addInitScript(()=>Object.defineProperty(indexedDB,'databases',{value:async()=>[]}));
  await page.goto('/');
  await expect(page.locator('script[data-entry][src]')).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('data-theme','light');
  await expect(page.locator('meta[name=theme-color]')).toHaveAttribute('content','#f4f6fb');
  const first=page.locator('#mb-first');
  await expect(first).toHaveCSS('background-color','rgb(244, 246, 251)');
  for(const [width,height,size,gap,status,type] of [
    [320,568,96,14,16,28], [430,932,148,24,32,34],
    [1024,600,112,14,16,28], [1366,864,188,26,36,40],
  ]){
    await page.setViewportSize({width,height});
    await expect(first.locator('header svg')).toHaveCSS('width',size+'px');
    await expect(first.locator('header')).toHaveCSS('row-gap',gap+'px');
    await expect(first.locator('header')).toHaveCSS('margin-bottom',status+'px');
    await expect(first.locator('strong')).toHaveCSS('font-size',type+'px');
  }
});

test('a persistent network stall allows explicit retry without automatic navigation',async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true}));
  let stalled=true, documents=0;
  page.on('request',r=>{if(r.isNavigationRequest())documents++});
  await page.route('**/assets/index-*.js*',route=>stalled ? undefined : route.continue());
  await page.goto('/',{waitUntil:'commit'});
  await expect(page.locator('#mb-retry a')).toBeVisible({timeout:18500});
  expect(documents).toBe(1);
  await expect(page.locator('#mb-first .wait')).toBeHidden();
  stalled=false;
  await page.locator('#mb-retry a').tap();
  await expect(page.locator('.mobile-dock')).toBeVisible({timeout:8000});
});
