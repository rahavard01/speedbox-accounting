# Scope / release gates
0.1 local foundation: Persian RTL, six themes, one ledger in toman, double-entry journal, manual receipts/expenses/transfers, balances, contacts, reminders, CSV export and backup/restore. Local data is not encrypted at rest; do not use with real financial records yet.

Next: encrypted authentication and cloud sync (Cloudflare Workers/D1/Pages free plan subject to quotas; no paid services without approval). Conflict handling, idempotency, multi-device recovery, encryption and authorization tests required before release. Windows Tauri installer and Android Capacitor APK, iOS PWA hosted via HTTPS. Native binaries not included in 0.1.

Further scope: multi-business, multi-currency and rates, invoices, inventory/costing, checks and installments, loans, budgets, fiscal periods, reporting and printing, OCR, subscriptions and alerts, Telegram, optional AI and tax integration. These are not implemented yet. Do not market the prototype as a complete accounting package.

SpeedBox panel integration is explicitly deferred. No changes or calls to the existing panel, no stored panel credentials. Later review read-only permissions and available endpoints; avoid storing an administrator password.
