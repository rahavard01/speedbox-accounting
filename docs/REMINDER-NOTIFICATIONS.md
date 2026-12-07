# MONEYBOX reminder notifications
The sidebar count, dashboard agenda and reminder center share `reminderRows`. Date-only checks/installments are due at the start of their local due date; manual reminders respect their selected time. A recurring reminder creates individual dated records and never posts an accounting entry.

## Local notifications
Enable **اعلان یادآوری‌ها** in Settings. Notifications contain generic text only, even when the ledger is locked. Windows uses scheduled WinRT toasts with the existing MONEYBOX Start-menu AppUserModelID; Android uses AlarmManager and restores pending alarms after reboot/update. Android 13+ needs notification permission; exact scheduling is optional and may be delayed without the exact-alarm grant. Windows and Android require actual device verification, including installed shortcut/notification settings and OEM battery restrictions. For both, the most recent 256 distinct future alarm times are reconciled while the ledger is open; changes from another device are applied when this device next synchronizes. OS delivery is not guaranteed while powered off or force-stopped.

## iPhone installed web app
For iOS 16.4+ add the HTTPS web app to the Home Screen. iPhone Web Push requires internet, same-origin cloud workspace authentication, a registered service worker and user consent. The cloud contains only push subscription endpoints/keys, opaque vault/device identifiers and alarm timestamps; no title, amount, contact or accounting data is included. Existing encrypted vault rows are unchanged.

Before enabling in production, run from the repository root with the authorized Cloudflare account:
```powershell
npx wrangler d1 migrations apply speedbox-accounting --remote
```
Create the stable VAPID P-256 signing secret **once** (do not rotate on every deploy; subscriptions would be invalidated). This command pipes it directly into Wrangler, rather than writing it to source or displaying it:
```powershell
node -e "const {generateKeyPairSync}=require('node:crypto');process.stdout.write(JSON.stringify(generateKeyPairSync('ec',{namedCurve:'prime256v1'}).privateKey.export({format:'jwk'})))" | npx wrangler secret put MONEYBOX_PUSH_PRIVATE_JWK
```
Deploy the current Worker/build if not already deployed by Git integration. The configured minute Cron dispatches generic encrypted Web Push notifications. If the secret is absent, the Cron is a no-op and the settings UI reports that Web Push is not configured. Do not put this secret in GitHub or plaintext documentation.
 
## Verification
Test enabling/disabling alerts, an alert a few minutes ahead with application closed, settlement/deletion cancellation, repeat dates, day-before preference, Android reboot/exact permission, Windows toast identity, iPhone Home Screen consent and real delivery. Push cron granularity is one minute plus service/network delays. The server consumes alarm times before sending to avoid duplicate delivery on uncertain responses; missed notifications remain visible in the reminder center. A device with a stale offline snapshot can receive an alert until it next synchronizes. Clicking an Android or iPhone notification opens the reminder center; Windows behavior must be verified on the installed app.

## Individual notifications (0.4.20)
Details are off by default and can be enabled per device. When enabled the title, contact and amount may be shown by the OS on the lock screen. iPhone clients encrypt individual payloads to their own Web Push subscription keys before uploading; the Worker stores only ciphertext, opaque IDs and timestamps, not readable ledger details. Legacy numeric schedules remain supported. Windows uses native C++/WinRT scheduling instead of PowerShell and reports a stage and HRESULT on failure. Actual Windows notification delivery and activation must still be tested on an installed app. Android and iPhone target the corresponding reminder row on activation.
