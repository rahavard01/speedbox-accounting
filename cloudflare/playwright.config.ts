import {defineConfig} from '@playwright/test';
export default defineConfig({
  testDir: '.', testMatch: 'first.spec.ts', workers: 2,
  use: { baseURL: 'http://127.0.0.1:4173', viewport: {width:390,height:844}, hasTouch:true, isMobile:true,
    userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1' },
  projects: ['chromium','webkit'].map(browserName=>({name:browserName,use:{browserName:browserName as 'chromium'|'webkit'}})),
  webServer:{command:'npm run preview -- --host 127.0.0.1',cwd:process.cwd(),url:'http://127.0.0.1:4173'}
});
