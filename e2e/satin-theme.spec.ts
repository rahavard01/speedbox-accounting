import {test,expect} from '@playwright/test';
test('dashboard-only semantic tints in all palettes without changing geometry',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/');await page.getByRole('button',{name:'ساخت حساب جدید'}).click();await page.getByLabel('نام کاربری').fill('satin-theme');await page.getByLabel('رمز عبور',{exact:true}).fill('1234');await page.getByLabel('تکرار رمز عبور',{exact:true}).fill('1234');await page.getByRole('button',{name:'ساخت حساب',exact:true}).click();
 const overview=page.locator('.ledger-overview'),metric=page.locator('.ledger-metric').first();await expect(overview).toBeVisible();const initial=await overview.boundingBox();

 for(const theme of ['midnight','dark','light','emerald','gold','violet','graphite','paper','sand','ocean','sage','obsidian']){
  await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);
  await expect(page.locator('body')).toHaveCSS('background-image','none');await expect(overview).toHaveCSS('background-image','none');expect(await overview.evaluate(e=>getComputedStyle(e).borderTopColor)).toBe(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--line').trim().replace(/^#([0-9a-f]{6})$/i,(_,hex)=>'rgb('+[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16)).join(', ')+')')));
  const light=['light','emerald','paper','sand','sage'].includes(theme);
  const metrics=await page.locator('.ledger-metric').all(),quick=await page.locator('.quick-strip>button').all();
  expect(metrics).toHaveLength(4);expect(quick).toHaveLength(4);
  const sms=page.locator('.dashboard-sms-card');await expect(sms).toHaveCSS('background-image','none');await expect(sms).toHaveCSS('box-shadow','none');await expect(sms).toHaveCSS('margin-top','16px');expect(await sms.evaluate(e=>getComputedStyle(e).backgroundColor)).toBe(await overview.evaluate(e=>getComputedStyle(e).backgroundColor));
  const metricFills=await Promise.all(metrics.map(card=>card.evaluate(e=>getComputedStyle(e).backgroundImage)));
  expect(new Set(metricFills).size).toBe(4);
  const expected=light?['#00a875','#df416b','#008bc9','#9350d4']:['#0e3629','#36202a','#04324b','#301e47'];
  for(let i=0;i<4;i++)expect(await metrics[i].evaluate(e=>getComputedStyle(e).getPropertyValue('--dashboard-fill-start').trim())).toBe(expected[i]);
  if(light){
   for(const card of metrics){
    await expect(card).toHaveCSS('background-image',/radial-gradient.*linear-gradient/);
    expect(await card.evaluate(e=>getComputedStyle(e).getPropertyValue('--dashboard-metric-glow').trim())).toBe('18%');
    expect(await card.locator('.ledger-metric-label').evaluate(e=>getComputedStyle(e).color)).toBe(await page.evaluate(()=>{const p=document.createElement('span');p.style.color='var(--text)';document.body.append(p);const c=getComputedStyle(p).color;p.remove();return c}));
    const colors=await card.evaluate(e=>{
     const p=document.createElement('span'),canvas=document.createElement('canvas');canvas.width=canvas.height=1;const ctx=canvas.getContext('2d')!;e.append(p);
     const sample=(v:string)=>{p.style.color=v;ctx.fillStyle=getComputedStyle(p).color;ctx.fillRect(0,0,1,1);return Array.from(ctx.getImageData(0,0,1,1).data).slice(0,3)};
     // Conservative darkest possible point: both the tint and glow at maximum strength.
     const fill=sample('color-mix(in srgb,var(--dashboard-fill-start) 31.12%,var(--surface))');
     const text=sample('var(--text)'),amount=sample('color-mix(in srgb,var(--muted) 78%,var(--text))');p.remove();
     const lum=(rgb:number[])=>rgb.map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0);
     return {lightness:lum(fill),textContrast:(lum(fill)+.05)/(lum(text)+.05),amountContrast:(lum(fill)+.05)/(lum(amount)+.05)};
    });
    expect(colors.lightness).toBeGreaterThan(.55);expect(colors.textContrast).toBeGreaterThanOrEqual(4.5);expect(colors.amountContrast).toBeGreaterThanOrEqual(4.5);
   }
  }
  for(const card of metrics){await expect(card).toHaveCSS('background-image',/linear-gradient/);await expect(card).toHaveCSS('box-shadow','none');await expect(card).toHaveCSS('outline-width','1px');expect(await card.evaluate(e=>getComputedStyle(e).getPropertyValue('--dashboard-metric-start').trim())).toBe(light?'16%':theme==='obsidian'?'100%':'85%');}
  for(const button of quick){await expect(button).toHaveCSS('background-image',/linear-gradient/);expect(await button.evaluate(e=>getComputedStyle(e).getPropertyValue('--dashboard-quick-start').trim())).toBe(light?'9%':'10%');}
  expect(await overview.evaluate(e=>getComputedStyle(e,'::before').content)).toBe('none');
  await expect(overview.locator('.sync-dot')).toHaveCount(1);
  for(const row of await page.locator('.dashboard-accounts .account-nav-row,.agenda-row,.activity-row').all())await expect(row).toHaveCSS('background-image','none');
  expect(await overview.evaluate(e=>getComputedStyle(e).animationName)).toBe('none');
  const box=await overview.boundingBox();expect(Math.abs(box!.width-initial!.width)).toBeLessThanOrEqual(1);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 }
 await page.getByRole('button',{name:'ثبت درآمد',exact:true}).click();await expect(page.locator('.entry-modal')).toBeVisible();expect(await page.locator('.entry-modal .primary').evaluate(e=>getComputedStyle(e).backgroundImage)).toContain('linear-gradient(165deg');
});

test('original graphite, obsidian and light backgrounds survive theme switches and reload',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/');await page.getByRole('button',{name:'ساخت حساب جدید'}).click();await page.getByLabel('نام کاربری').fill('theme-persistence');await page.getByLabel('رمز عبور',{exact:true}).fill('1234');await page.getByLabel('تکرار رمز عبور',{exact:true}).fill('1234');await page.getByRole('button',{name:'ساخت حساب',exact:true}).click();await page.getByRole('button',{name:'منو',exact:true}).click();await page.locator('.nav-groups').getByRole('button',{name:'تنظیمات',exact:true}).click();
 for(const [name,id,bg] of [['مشکی مطلق و نقره‌ای','obsidian','rgb(8, 9, 11)'],['روشن کلاسیک','light','rgb(244, 246, 251)'],['گرافیت مینیمال','graphite','rgb(24, 25, 28)']]){
  await page.locator('.theme-option').filter({hasText:name}).click();await expect(page.locator('html')).toHaveAttribute('data-theme',id);await expect(page.locator('body')).toHaveCSS('background-color',bg);await expect(page.locator('body')).toHaveCSS('background-image','none');await expect.poll(()=>page.evaluate(()=>localStorage.getItem('sba-theme'))).toBe(id);
 }
 await page.reload();await expect(page.locator('html')).toHaveAttribute('data-theme','graphite');await expect(page.locator('body')).toHaveCSS('background-color','rgb(24, 25, 28)');
});
