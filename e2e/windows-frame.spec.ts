import {test,expect} from '@playwright/test';

test('ordinary web app does not show Windows chrome',async({page})=>{
 await page.goto('/');
 await expect(page.getByRole('group',{name:'کنترل پنجره'})).toHaveCount(0);
 await expect(page.locator('html')).not.toHaveClass(/moneybox-windows-frame/);
});

test('Windows native frame uses host window controls',async({page})=>{
 await page.addInitScript(()=>{
  Object.defineProperty(navigator,'userAgent',{get:()=> 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'});
  const calls:string[]=[];let maximized=false;
  (window as any).__mbxWindowCalls=calls;
  (window as any).__TAURI_INTERNALS__={
   metadata:{currentWindow:{label:'main'},currentWebview:{label:'main',windowLabel:'main'}},
   invoke:async(command:string)=>{
    calls.push(command);
    if(command==='plugin:window|is_maximized')return maximized;
    if(command==='plugin:window|toggle_maximize'){maximized=!maximized;return}
    if(command==='plugin:window|set_decorations'||command==='plugin:window|minimize'||command==='plugin:window|close'||command==='plugin:window|start_resize_dragging')return;
    if(command.startsWith('ota_'))return {state:'current'};
    return null;
   },
  };
 });
 await page.goto('/');
 const titlebar=page.getByRole('group',{name:'کنترل پنجره'});
 await expect(titlebar).toBeVisible();
 await expect(page.locator('html')).toHaveClass(/moneybox-windows-frame/);
 await expect(titlebar.locator('[data-tauri-drag-region]')).toBeVisible();
 await expect(titlebar.locator('img')).toHaveCount(0);
 await expect(titlebar.locator('[data-tauri-drag-region]')).toBeEmpty();
 await expect(titlebar).toHaveCSS('border-top-width','0px');
 await expect(titlebar).toHaveCSS('border-bottom-width','1px');
 await expect(titlebar).toHaveCSS('background-image','none');
 await expect(titlebar).toHaveCSS('height','37px');
 await expect(titlebar.locator('button').first()).toHaveCSS('border-radius','0px');
 await expect(titlebar.locator('button').first()).toHaveCSS('width','44px');
 await expect(titlebar).toHaveCSS('box-shadow','none');
 // Wait for the default workspace theme to initialize before changing it.
 await expect(page.locator('.app')).toBeVisible();
 await page.getByRole('button',{name:'تنظیمات',exact:true}).first().click();
 await page.locator('.theme-option').filter({hasText:'روشن'}).first().click();
 await expect.poll(()=>titlebar.evaluate(el=>getComputedStyle(el).backgroundColor)).toBe(await page.locator('body').evaluate(el=>getComputedStyle(el).backgroundColor));
 await expect(titlebar.locator('button').first()).toHaveCSS('color','rgb(104, 120, 144)');
 // Entering the workspace must not split the chrome into sidebar and main colors.
 await page.evaluate(()=>{const probe=document.createElement('div');probe.className='app';probe.id='chrome-test-workspace';document.body.append(probe)});
 await expect(titlebar).toHaveCSS('background-image','none');
 await expect.poll(()=>titlebar.evaluate(el=>getComputedStyle(el).backgroundColor)).toBe(await page.locator('body').evaluate(el=>getComputedStyle(el).backgroundColor));
 await page.evaluate(()=>document.getElementById('chrome-test-workspace')?.remove());
 await page.getByRole('button',{name:'کوچک کردن پنجره'}).click();
 await page.getByRole('button',{name:'بزرگ کردن پنجره'}).click();
 await expect(page.getByRole('button',{name:'بازگرداندن اندازه پنجره'})).toBeVisible();
 await expect(page.locator('.mbx-resize')).toHaveCount(0);
 await page.getByRole('button',{name:'بازگرداندن اندازه پنجره'}).click();
 await expect(page.locator('.mbx-resize')).toHaveCount(8);
 await page.getByRole('button',{name:'بستن پنجره'}).click();
 await expect.poll(()=>page.evaluate(()=>(window as any).__mbxWindowCalls)).toEqual(expect.arrayContaining(['plugin:window|set_decorations','plugin:window|minimize','plugin:window|toggle_maximize','plugin:window|close']));
});

test('older Windows host retains native frame if permission is denied',async({page})=>{
 await page.addInitScript(()=>{
  Object.defineProperty(navigator,'userAgent',{get:()=> 'Windows NT 10.0'});
  (window as any).__TAURI_INTERNALS__={metadata:{currentWindow:{label:'main'}},invoke:async()=>{throw Error('not allowed')}};
 });
 await page.goto('/');
 await expect(page.locator('.app').first()).toBeVisible();
 await expect(page.getByRole('group',{name:'کنترل پنجره'})).toHaveCount(0);
 await expect(page.locator('html')).not.toHaveClass(/moneybox-windows-frame/);
});
