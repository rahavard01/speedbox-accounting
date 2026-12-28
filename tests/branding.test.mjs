import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');const json=p=>JSON.parse(read(p));
test('MONEYBOX branding is shared and existing identity preserved',()=>{const p=json('public/manifest.webmanifest'),w=json('src-tauri/tauri.conf.json'),a=json('capacitor.config.json');assert.equal(p.name,'MONEYBOX');assert.equal(p.short_name,'MONEYBOX');assert.equal(w.productName,'MONEYBOX');assert.equal(a.appName,'MONEYBOX');assert.equal(w.identifier,'ir.speedbox.accounting');assert.equal(a.appId,w.identifier);assert.match(read('src/vault.mjs'),/SpeedBox Accounting vault v1:/);assert.match(read('src/storage.mjs'),/indexedDB.open\('speedbox-accounting'/);assert.equal(json('wrangler.jsonc').name,'web');assert.equal(json('wrangler.jsonc').d1_databases[0].database_name,'moneybox');assert.match(read('public/icon.svg'),/id="background"[^>]*fill="url\(#headerBackground\)"/);});

test('current home screen metadata has stable identity and fresh branded assets',()=>{const p=json('public/moneybox-025.webmanifest');assert.equal(p.id,'/');assert.equal(p.name,'MONEYBOX');assert.equal(p.short_name,'MONEYBOX');assert.equal(p.start_url,'/');assert.match(read('index.html'),/href="\/moneybox-025.webmanifest\?v=gradient1"/);assert.match(read('index.html'),/apple-mobile-web-app-title" content="MONEYBOX"/);assert.ok(p.icons.every(i=>i.src.endsWith('?v=gradient1')));assert.deepEqual(p,json('public/manifest.webmanifest'));});

test('production Worker and every native entry use the new public origin without changing the existing database',()=>{
  const config=json('wrangler.jsonc'), origin='https://web.money-box.workers.dev';
  assert.equal(config.name,'web');
  assert.equal(config.workers_dev,true);
  assert.equal(config.preview_urls,false);
  assert.equal(config.d1_databases[0].binding,'DB');
  assert.equal(config.d1_databases[0].database_name,'moneybox');
  assert.deepEqual(config.triggers.crons,['* * * * *']);
  for(const path of ['src/main.tsx','src/AboutDownloads.tsx','native/android/MoneyboxOta.java','src-tauri/src/main.rs','src-tauri/tauri.conf.json','public/_headers','worker/windows-update.mjs','worker/reminder-push.mjs','worker/downloads.mjs','scripts/check-production.mjs','.github/workflows/moneybox-check.yml']) assert.ok(read(path).includes(origin), path);
  assert.match(read('.github/workflows/moneybox-check.yml'),/workers\/scripts\/web\/settings/);
});
