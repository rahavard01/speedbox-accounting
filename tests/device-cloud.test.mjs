import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import worker from '../worker/index.mjs';
function setup() {
  const db = new DatabaseSync(':memory:');
  for (const migration of ['0001_vault', '0002_reminder_push'])
    db.exec(readFileSync(new URL('../worker/migrations/' + migration + '.sql', import.meta.url), 'utf8'));
  const env = {
    DB: {
      prepare(sql) {
        const stmt = db.prepare(sql);
        return {
          bind(...args) {
            return {
              first: async () => stmt.get(...args),
              all: async () => ({ results: stmt.all(...args) }),
              run: async () => ({ meta: { changes: stmt.run(...args).changes } }),
            };
          },
        };
      },
      async batch(queries) {
        db.exec('BEGIN');
        try {
          const results = [];
          for (const q of queries) results.push(await q.run());
          db.exec('COMMIT');
          return results;
        } catch (e) {
          db.exec('ROLLBACK');
          throw e;
        }
      },
    },
  };
  const token = 'a'.repeat(64),
    id = 'b'.repeat(64),
    root = 'https://cloud.example';
  const call = (path, rev, secret = token) =>
    worker.fetch(
      new Request(root + '/api/v1/vault/' + id + '/' + path, {
        method: rev ? 'POST' : 'GET',
        headers: { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json', Origin: root },
        body: rev ? JSON.stringify({ revision: rev }) : undefined,
      }),
      env,
    );
  return { db, call, env, token, id, root };
}
test('Cloud snapshots and erase are owner-only and revision guarded', async () => {
  const { db, call, token, id } = setup();
  const hash = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))).toString('hex');
  const add = db.prepare('INSERT INTO vaults VALUES(?,?,1,?)');
  add.run(id, hash, JSON.stringify({ ct: 'cipher', credentials: 'excluded' }));
  add.run('attachment:' + id + ':test', hash, '{}');
  add.run('other', hash, '{}');
  assert.equal((await call('history', 1, 'c'.repeat(64))).status, 401);
  for (let i = 0; i < 8; i++) {
    assert.equal((await call('history', 1)).status, 200);
    await new Promise((r) => setTimeout(r, 3));
  }
  const { dates } = await (await call('history')).json();
  assert.equal(dates.length, 7);
  assert.deepEqual((await (await call('history/' + dates[0])).json()).payload, { ct: 'cipher' });
  assert.equal((await call('erase', 2)).status, 409);
  assert.equal((await call('erase', 1, 'd'.repeat(64))).status, 401);
  assert.equal(db.prepare('SELECT count(*) n FROM vaults').get().n, 10);
  assert.equal((await call('erase', 1)).status, 200);
  assert.deepEqual(
    db
      .prepare('SELECT id FROM vaults')
      .all()
      .map((r) => r.id),
    ['other'],
  );
});
test('Local push owns no ledger and requires same-origin and a device secret', async () => {
  const { env, root, db, token } = setup();
  const send = (origin, auth) =>
    worker.fetch(
      new Request(root + '/api/v1/reminder-push/local/' + 'e'.repeat(32), {
        method: 'PUT',
        headers: { Origin: origin, Authorization: 'Bearer ' + auth },
        body: JSON.stringify({ enabled: false }),
      }),
      env,
    );
  assert.equal((await send('https://other.invalid', token)).status, 403);
  assert.equal((await send(root, '')).status, 401);
  assert.equal((await send(root, token)).status, 200);
  assert.equal(db.prepare('SELECT count(*) n FROM vaults').get().n, 0);
});
