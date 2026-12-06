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
Open http://127.0.0.1:4173. Use a new test vault name (English) and strong unique passphrase. Leave cloud URL blank for local mode. Browser must support Web Crypto and Web Locks. Different ports/origins have different local data. One tab at a time. Lock / switch business from Settings. Encrypted JSON backup requires the same vault name and passphrase; restore merges, not destructive replacement. CSV/XLSX is plaintext and must be protected.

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

App lock: the last profile is remembered and every unlock requires the original vault password. The default background lock is immediate, with configurable delays of 30 seconds, 1, 5 or 15 minutes. Unsubmitted forms may be discarded when locking. Former biometric/passkey/Android device unlock and preview masking are removed. Existing quick-unlock envelopes are removed from IndexedDB without touching the encrypted financial vault. Any previously registered device passkey can be removed in the device credential manager; the application no longer uses it. Local Android builds should use npm run android to remove the obsolete generated bridge before syncing.

Password change and recovery-code activation migrate the ledger to a random encryption key, retain the old key in the encrypted envelope for old attachments and backup files, and rotate the cloud token. Subsequent password changes replace the credential envelopes and cloud token. No email, SMS, device authentication or external backup storage. New passwords require at least four characters; strong unique passwords are recommended. Each change/recovery replaces the 24-character random recovery code; save it outside MONEYBOX before confirmation. Cloud changes require the updated Worker and internet. The previous token is revoked atomically at the server; stale offline devices and old backup copies may still be readable with their old password, and historical ciphertext cannot be retroactively revoked. Update all clients, synchronize and export a backup before changing credentials. The current ledger is re-encrypted on first migration. Existing attachments retain their original encryption key, accessible through the encrypted legacy-key slot; new attachments use the new key. The server updates the ledger ciphertext, envelope and authentication token together with a revision check. Old ciphertext or copies of old envelopes cannot be retroactively revoked. If both password and recovery code are lost, recovery is not possible. SMS remains separate.

Local automatic backups: encrypted IndexedDB snapshots only, no backup upload. Enabled by default every 24 hours, seven copies retained after a successful atomic write. The app must be open/unlocked; missed schedules are checked on reopening. Files can be exported independently; browser storage is not durable against application removal or site-data clearing. Restore merges, as with manual backup. Never-lock disables background auto-lock, not password login after full restart.

Portable local backups can be restored at sign-in without overwriting an existing vault. Exported backups contain the encrypted credential envelope when recovery has been activated; use the password or recovery code corresponding to that exported version. When exporting older internal snapshots after a password change, the current envelope is included. Export a fresh independent file after every credential change. Existing historical exports cannot be revoked remotely. Restoring a cloud snapshot through the local-file option creates an independent local vault, not a new cloud registration.

Bank SMS (mobile only): receive-only Android permission, explicitly mapped sender/account pairs, no SMS history access, conservative local parser, OTP/security/advertisement rejection. The native queue contains only amount, direction, time, local fingerprint and account mapping, encrypted in Android Keystore-protected local storage. The separate web inbox is encrypted under the vault key and excluded from sync and backups. Only user-confirmed ordinary financial entries sync. iOS PWA cannot read SMS or install Personal Automation itself. A shared Shortcut can be installed using the in-app public link (https://www.icloud.com/shortcuts/73641f95c3474223b1eafeda39b89116); each user creates their own Message automation. The guide suggests blank Sender and one space in Message Contains when accepted by iOS, with a bank-specific keyword or sender as fallback. The mobile dashboard always shows the local pending count and links to the pending section. The Shortcut exports a whitelisted transaction line and timestamp to local Files. Import into the unlocked PWA requires the file picker, now in the pending section. The local text file is not encrypted by MONEYBOX until imported; users may delete imported files. Two saves on the creator's iPhone and the three-line sample file were confirmed by screenshots; incoming-message Automation and install on another iPhone still need physical testing. There is no connection code, URL payload, or API. No API or new server storage. Real device and Iranian bank sample coverage need testing. Do not put raw SMS in Shortcut URLs or network actions. Unrecognized or ambiguous amounts are rejected rather than guessed. Incoming SMS use receipt time; older pasted SMS require review of date. SMS matching does not imply proof of payment.

Unitless recognized bank transaction lines default to rial; explicit rial/toman overrides the default. Ambiguous messages are rejected. Android native SMS storage is under the system no-backup directory, with Keystore AES-GCM; queues are isolated by profile.

Currency preference: the application UI supports rial or toman on each installation (default toman for compatibility). Existing storage, cloud sync and backup amounts remain integer toman; display and entry, journal CSV/Excel, budgets, loans, invoices, OCR and SMS use exact boundary conversion. Rial input must be divisible by 10; sub-toman amounts are rejected rather than silently rounded. Foreign exchange rates are converted to/from the existing toman rate. No data migration or server change.

The iOS setup guide distinguishes iOS 27's automation trigger inside the shortcut editor (Message → Message contains, Automation on, Confirm Before Run off, Allow Running When Locked in Privacy if available) from the iOS 26 Automation tab and Run Immediately. Actual locked-device file saving and incoming-message input still require device verification.

On iOS Safari 18.4+ (including iOS 27), the pending SMS screen offers a read-only directory picker (`webkitdirectory`) and retains a multi-file fallback. Imports are local, ignore non-SMS filenames in selected folders, validate the three-line file format, skip invalid files rather than failing the entire batch, and report new, duplicate and skipped counts. Limit 20,000 selected files, 3,000 pending iOS candidates, 100,000 retained local fingerprints per profile; no silent fingerprint eviction. Previously evicted fingerprints from earlier versions cannot be recovered. The picker does not grant persistent access or deletion rights. Real iPhone directory picker still requires device testing. No financial payload in URL and no server transfer.

### Live UI updates
Every normal build produces the OTA package automatically. The Windows and Android clients keep the local origin and receive compatible updates from the fixed Cloudflare HTTPS URL; iOS retains its PWA update path. No OTA signing keys or setup scripts are needed. See [docs/OTA.md](docs/OTA.md). Protect the Cloudflare deployment account and GitHub main branch: the release digest detects corruption, not malicious replacements.


## Windows Native automatic updates (0.4.5+)

Windows uses a full signed NSIS installer, not the former Windows UI OTA loader. Android still uses its local OTA loader and the web/PWA keeps its service worker. Accounting data synchronization, application identifier, WebView origin and installation location are unchanged.

One-time deployment prerequisite: in the Cloudflare Worker `speedbox-accounting`, add the encrypted secret `MONEYBOX_RELEASE_READ_TOKEN` using a fine-grained GitHub personal access token restricted to `rahavard01/speedbox-accounting` with read-only Contents permission. Never put this token in source, frontend or installer. The `/api/v1/windows-update/` endpoint intentionally distributes only official signed Windows installers and manifests; it does not expose repository contents or Android artifacts. Keep the repo private. Without that secret, native updates fail closed and installed apps continue to run normally.

The Windows runner creates a separate permanent updater signing key in `H:\\actions-runner\\_moneybox-native-signing`; back up that protected directory securely, never rotate it casually. Release assets include the version-bound `.exe.sig`, and official release notes record the key fingerprint. On normal exit a verified cached installer runs in update mode without relaunching the application. Next normal launch uses the installed version. Manual installation of the first native-enabled release is required; the prior Windows OTA loader cannot replace its executable. Existing Android installations need the migration APK once because the previously shared native fingerprint included Windows files. Subsequent Windows-only edits no longer invalidate Android OTA. The build number and attempt in the signed version distinguish same-version Windows rebuilds. Native installation uses Tauri/NSIS rather than SERVERBOX’s separate launcher rollback architecture; retain a backup before the initial migration and test upgrade on a disposable installation before production use.
