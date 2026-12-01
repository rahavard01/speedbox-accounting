# MONEYBOX — 0.2.5
نرم‌افزار حسابداری مستقل. اتصال به پنل اسپیدباکس عمداً انجام نشده است. نسخه توسعه آزمایشی، نه محصول آماده استفاده مالی واقعی.

The private repository may be renamed to MONEYBOX by its owner. Existing app identifiers, IndexedDB name, encryption salt, Cloudflare Worker and D1 identifiers are intentionally preserved for compatibility. Use the repository’s current Clone URL.

## Run locally
Node.js 22, Git. PowerShell:
```powershell
git clone https://github.com/rahavard01/speedbox-accounting.git
cd speedbox-accounting # or MONEYBOX after repository rename
npm install
npm test
npm run build
npm run preview
```
Open http://127.0.0.1:4173. Use a new test vault name (English) and strong 14+ character passphrase. Leave cloud URL blank for local mode. Browser must support Web Crypto and Web Locks. Different ports/origins have different local data. One tab at a time. Lock / switch business from Settings. Encrypted JSON backup requires the same vault name and passphrase; restore merges, not destructive replacement. CSV/XLSX is plaintext and must be protected.

## Installers (test)
GitHub Actions > Build test installers > Run workflow (main), or check the push-triggered run. Download the Windows and Android artifacts only after successful builds; extract ZIP. Windows NSIS setup is unsigned; Android APK is debug-signed, not production release. Android debug keys may change on new builds; do not rely on updating in place or uninstall without encrypted backup. Install on personal test devices only. GitHub Actions consumes included runner minutes; do not enable paid billing for this project without approval.

## iPhone and sync
See docs/CLOUDFLARE.md. No Cloudflare resource is automatically deployed by the repo. Deploy the Worker with static assets on free tier, then install from Safari. Native builds use the same URL for cloud sync. No App Store account needed.
## Scope
Double-entry, accounts/people, receipt/expense/transfer, journal, period financial reports, purchase/sales invoices with FIFO stock, twelve themes and Persian date picker, budgets, installment/check/subscription schedules, FX conversion to toman (not separate FX balances), CSV/XLSX reviewed bank import, CSV/XLSX export, local OCR (accuracy must be tested), invoice print preview, encrypted local vault and sync protocol. Separate vaults for businesses, no consolidated reporting. See docs/ROADMAP.md for pending work and release gates.

### Workspace design
Grouped navigation, a searchable mobile drawer, bottom quick navigation, ledger-first summary and compact financial controls shared by every platform.

Existing accounts sign in with username and password. New cloud accounts require verified Turnstile; local accounts do not. Existing usernames and passwords remain unchanged.
