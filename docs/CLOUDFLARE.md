# MONEYBOX Cloudflare setup — test only
Use a Cloudflare Free account, no paid plan or add-ons. Workers Static Assets hosts the PWA and Worker API under one HTTPS URL; separate Pages project is not necessary. Free quotas and availability in Iran must be verified before real use. The current snapshot limit is deliberately about 500 KB of unencrypted JSON; attachments are not synced. Exceeding capacity should show a sync error without losing local writes.

For a new deployment only; the existing speedbox-accounting Worker and database must not be recreated for a branding update. Preserve their identifiers and HTTPS URL. On a trusted PC, clone the private repository, run npm install, npm test and npm run build. Then:
```powershell
npx wrangler login
npx wrangler d1 create speedbox-accounting
Copy-Item wrangler.example.jsonc wrangler.jsonc
```
Replace REPLACE_WITH_DATABASE_ID in wrangler.jsonc with the returned UUID. Do not commit this local config.
```powershell
npx wrangler d1 migrations apply speedbox-accounting --remote
npx wrangler deploy
npx wrangler secret put SETUP_CODE
```
Enter a random setup code of at least 24 characters when prompted, not your Cloudflare password. Deploy creates the workers.dev address. Open that HTTPS address in Safari (Add to Home Screen / Open as Web App) or enter it in the Windows/Android login screen. Choose a unique lowercase English vault name and a strong passphrase of at least 14 characters (prefer a random multiword passphrase). Enter the setup code only for creating a new vault. On additional devices enter the exact same name, passphrase and HTTPS URL, no setup code. If all devices are closed there is no local sync running; cloud retains the last synchronized snapshot. Sync automatically on opening, saving, reconnecting and every 30 seconds while open.

The Worker stores encrypted payloads, a hashed auth token, a vault identifier and revision. A stale write returns 409 and the client merges and retries. Conflicting invoices/oversold lots/duplicate reversals are rejected, not silently overwritten. Keep an encrypted backup outside the devices. Lost passphrase cannot be reset. A compromised device or deployed frontend can expose financial data while the vault is unlocked. No security audit, real-device or live cloud test yet. Do not use real accounts until these pass.

After creating all intended vaults, remove the setup secret (npx wrangler secret delete SETUP_CODE) to disable new cloud vault registration; existing vault access continues. Never place account passwords, setup code or backups in GitHub.
