-- Private device registration and generic scheduled alarm times only.
CREATE TABLE IF NOT EXISTS reminder_push_devices (
  vault_id TEXT NOT NULL, device TEXT NOT NULL, token_hash TEXT NOT NULL,
  endpoint TEXT NOT NULL UNIQUE, p256dh TEXT NOT NULL, auth TEXT NOT NULL,
  alarms TEXT NOT NULL, next_at INTEGER NOT NULL, revision INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY(vault_id,device)
);
CREATE INDEX IF NOT EXISTS reminder_push_next ON reminder_push_devices(next_at);
