# SpeedBox Accounting — 0.1.0 (development preview)

نرم‌افزار حسابداری مستقل؛ نسخه توسعه اولیه، نه محصول نهایی. اتصال به پنل اسپیدباکس فعلاً انجام نمی‌شود.

## Windows local preview
Install Node.js 22 LTS (or compatible supported Node 22 release) and Git. From PowerShell:

```powershell
git clone https://github.com/rahavard01/speedbox-accounting.git
cd speedbox-accounting
npm install
npm test
npm run dev
````
Open http://127.0.0.1:5173 in Edge/Chrome. No login is implemented in this local preview. Data is in the browser's IndexedDB, not on GitHub. Do not use real financial data until security, concurrent-tab handling and backup validation have been completed. Keep one tab open. Clearing browser/site data can erase the ledger. Export backups frequently; JSON backup is unencrypted.

For production-like offline PWA test: `npm run build` then `npm run preview`; open http://127.0.0.1:4173 and wait for service worker installation before going offline. Browser storage for different ports is separate. Hosting on HTTPS is required for phone PWA testing; no hosting or cloud account is configured yet.

See docs/ROADMAP.md for pending scope. Currency: whole toman; no tax/legal compliance claim. No credentials or financial records should be committed to GitHub.
