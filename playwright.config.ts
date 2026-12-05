import {defineConfig} from '@playwright/test';
const edge=process.env.MONEYBOX_USE_EDGE==='1';
export default defineConfig({
 testDir:'./e2e',timeout:180000,expect:{timeout:15000},workers:1,
 use:{baseURL:'http://127.0.0.1:4173'},
 projects:[
  {name:edge?'edge':'chromium',testIgnore:'**/ios-layout.spec.ts',use:{browserName:'chromium',...(edge?{channel:'msedge' as const}:{})}},
  {name:'webkit',testMatch:'**/ios-layout.spec.ts',use:{browserName:'webkit'}}
 ],
 webServer:{command:'npm run preview',url:'http://127.0.0.1:4173',reuseExistingServer:!process.env.CI,timeout:30000}
});
