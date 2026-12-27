// Snapshots reference immutable encrypted attachments in the same vault.
// Every mutation checks the authenticated token and exact ledger revision.
export async function ledgerHistory(req, env, id, op, date, token, json) {
  const db = env.DB;
  const row = await db.prepare('SELECT revision FROM vaults WHERE id=? AND token_hash=?').bind(id, token).first();
  if (!row) return json({ error: 'auth' }, 401);
  const prefix = 'history:' + id + ':';
  const list = () =>
    db
      .prepare('SELECT id FROM vaults WHERE id>=? AND id<? ORDER BY id DESC LIMIT 7')
      .bind(prefix, prefix + '~')
      .all();
  if (req.method === 'GET' && op === 'history') {
    if (!date) return json({ dates: (await list()).results.map((x) => x.id.slice(prefix.length)) });
    const old = await db
      .prepare('SELECT payload FROM vaults WHERE id=? AND EXISTS (SELECT 1 FROM vaults WHERE id=? AND token_hash=?)')
      .bind(prefix + date, id, token)
      .first();
    return old ? json({ payload: JSON.parse(old.payload) }) : json({ error: 'missing' }, 404);
  }
  if (req.method !== 'POST' || date) return json({ error: 'method' }, 405);
  if (
    !/^application\/json/i.test(req.headers.get('Content-Type') || '') ||
    Number(req.headers.get('Content-Length') || 0) > 100
  )
    return json({ error: 'body' }, 400);
  const data = await req.json();
  if (row.revision !== data?.revision) return json({ error: 'conflict' }, 409);
  const guard = 'EXISTS (SELECT 1 FROM vaults WHERE id=? AND token_hash=? AND revision=?)';
  const args = [id, token, row.revision];
  if (op === 'erase') {
    const files = 'attachment:' + id + ':';
    const results = await db.batch([
      db.prepare('DELETE FROM reminder_push_devices WHERE vault_id=? AND ' + guard).bind(id, ...args),
      db
        .prepare('DELETE FROM vaults WHERE ((id>=? AND id<?) OR (id>=? AND id<?)) AND ' + guard)
        .bind(prefix, prefix + '~', files, files + '~', ...args),
      db.prepare('DELETE FROM vaults WHERE id=? AND token_hash=? AND revision=?').bind(...args),
    ]);
    return results[2].meta.changes === 1 ? json({ deleted: true }) : json({ error: 'conflict' }, 409);
  }
  const key = prefix + Date.now();
  const results = await db.batch([
    db
      .prepare(
        "INSERT INTO vaults(id,token_hash,revision,payload) SELECT ?,token_hash,revision,json_remove(payload,'$.credentials') FROM vaults WHERE id=? AND token_hash=? AND revision=?",
      )
      .bind(key, ...args),
    db
      .prepare(
        'DELETE FROM vaults WHERE id IN (SELECT id FROM vaults WHERE id>=? AND id<? ORDER BY id DESC LIMIT -1 OFFSET 7) AND ' +
          guard,
      )
      .bind(prefix, prefix + '~', ...args),
  ]);
  return results[0].meta.changes === 1 ? json({ stored: true }) : json({ error: 'conflict' }, 409);
}
