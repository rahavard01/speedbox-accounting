# MONEYBOX — 0.3.1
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

### Daily finance
Receive, pay or transfer using grouped accounts. Cash transactions may link a contact without creating a balance. Credit transactions post directly to a dedicated signed personal account without changing bank balances. Later settlements do not duplicate revenue or expense. New daily entries store Persian-calendar dates and local time plus offset; old records retain their original date and unknown time. Historic contact tags alone do not create personal debts. Existing invoice/stock and scheduled reminders remain separate. Update all clients before entering new transactions; take an encrypted backup first. Advanced check/loan accounting and recurring transaction shortcuts are not complete. Automatic synchronization polls every five minutes and batches local changes for approximately one minute while the app is running.

Account browser includes separate debtor and creditor groups and bank/cash dashboard balances. Dedicated checks and loans use ledger-backed settlement, not just reminders; older schedules remain in reminders.

Checks: issue, clear, return, cancel with compensating entries; loans: receive or lend, optional opening principal, fixed installments and fee allocation, explicit payment and full settlement. Advanced schedules, rescheduling, cheque endorsement and exact parity with the current Parmis UI are not implemented. Existing clients must be updated before new obligations are entered.

0.3.2: combined Persian date/time entry, Persian-calendar dashboard ranges, optional bank identifiers and offline bank marks from MehrNet IranianBanks (MIT; bank trademarks retained). Dashboard income/expense/profit uses selected period; bank and asset balances remain current. Bank directory is not an authoritative licensing list.

0.3.3: editable account, contact, product, reminder and budget metadata, limited check/loan metadata editing, archived settled obligations and safe soft deletion; two-line ordinary transaction corrections use compensating entries. Revisioned metadata merge prevents older copies resurrecting deleted records; concurrent same-revision divergent edits report conflict. Update every client before using these features. Invoice and loan principal edits are not supported; existing reversals/settlements remain. Legacy banks added with generic icons where logos are unavailable. Bank directory not a licensing registry.

0.3.4: shared spacing and semantic action styles, bank logo placed in account heading, individual clipboard actions for card/account/IBAN (with manual selection fallback). No accounting or synchronization model changes.

0.3.5: shared detached calendar and editable time controls, receipt timestamp review and transfer, aligned statement upload, larger header branding and form layout fixes. Date-only ranges and due dates remain date-only. When no unambiguous receipt time is detected, the current local time is proposed for explicit review before posting.

0.3.6: optional transaction attachments (up to 3 per entry; JPEG/PNG/WebP/PDF, 1 MB per file, 30 MB unique content per ledger). Client-side encrypted separate records in existing vaults table, immutable upload before ledger synchronization, on-demand download, encrypted backup with files (45 MB JSON limit). Old clients must be updated before using attachments. Historical cancelled transactions keep original attachments; reversal entries do not duplicate them. No additional Cloudflare binding or migration. No public links or automatic file OCR.

Mobile photo capture is offered when the platform supports it; oversized decodable images are converted to JPEG locally. PDF is downloaded/opened externally, not embedded. Draft files are removed after cancellation or on next unlock. Account password strength remains important for encrypted financial evidence; a four-character password is not recommended.

0.3.7: more legible financial dashboard labels, icons and figures; compact circular left-aligned retry action and Persian network/timeout messages. Sync intervals and financial calculations unchanged.

0.3.8: static satin finish across all twelve existing palettes, with subtle gradients, highlights and shadows; no change to finance, sync, form geometry or print appearance. No continuous animation or backdrop blur.

0.3.9: clearer porcelain-style reflections on five light palettes, reduced neutral white wash on the dark financial overview, and corrected the metric background cascade detected by the 0.3.8 browser test. No accounting or synchronization changes.

0.4.0: 155 video-derived preset accounts with nested categories, 96 local vector icon choices, editable icons and visual transaction account selection. Presets added on unlock, idempotently and with no opening transactions; existing entries, base system accounts, custom accounts and archived presets retained. No preset bank brands or people are created. Parent balances and budgets include descendants. SMS integration remains separate.

Device lock: the last profile is remembered, default background lock is immediate, and local vault state is cleared on lock. Optional WebAuthn platform passkey unlock requires user verification and the PRF extension, encrypts only the derived vault material in a per-profile local envelope, and falls back to the original password on unsupported devices. Android 11+ native builds additionally support per-operation authenticated Android Keystore AES keys using strong biometrics or the device screen-lock credential; no standalone short application PIN or unauthenticated biometric bypass is provided. Windows uses the PRF path only when supported by the installed authenticator and WebView. Device passkeys may be synced by the OS; the encrypted local envelope is not synced or backed up. Preview masking is best effort in browsers/PWA and is not an OS screenshot guarantee. Unsubmitted forms may be discarded when locking. SMS integration remains separate.

Local Android builds: after generating the platform with `npx cap add android`, use `npm run android` (installs the local security bridge before syncing). On unsupported devices or after key invalidation, use the original vault password. The independent app-specific six-digit PIN is intentionally not persisted as a vault unlock method because an offline copy of the envelope would enable guessing. The OS device PIN is supported where the secure platform authenticator allows it.
