// Snapshots reference immutable encrypted attachments in the same vault.
// Every mutation checks the authenticated token and exact ledger revision.
export async function ledgerHistory(req, env, id, op, date, token, json, scope, validPayload) {
  const db = env.DB;
  const row = await db.prepare('SELECT revision FROM vaults WHERE id=? AND token_hash=?').bind(id, token).first();
  if (!row) return json({ error: 'auth' }, 401);
  if (scope && (op !== 'history' || !/^[a-f0-9]{32}$/.test(scope))) return json({error:'scope'},400);
  const prefix = 'history:' + id + ':' + (scope ? scope + ':' : '');
  const list = () =>
    db
      .prepare('SELECT id FROM vaults WHERE id>=? AND id<? AND length(id)=length(?)+13 ORDER BY id DESC LIMIT 7')
      .bind(prefix, prefix + '~',prefix)
      .all();
  if (req.method === 'GET' && op === 'history') {
    if (!date) return json({ dates: (await list()).results.map((x) => x.id.slice(prefix.length)) });
    const old = await db
      .prepare('SELECT payload FROM vaults WHERE id=? AND EXISTS (SELECT 1 FROM vaults WHERE id=? AND token_hash=?)')
      .bind(prefix + date, id, token)
      .first();
    return old ? json({ payload: JSON.parse(old.payload) }) : json({ error: 'missing' }, 404);
  }
  const deleting = req.method === 'DELETE' && op === 'history' && /^\d{13}$/.test(date);
  if (!deleting && (req.method !== 'POST' || date)) return json({ error: 'method' }, 405);
  const limit = scope && !deleting ? 691000 : 100;
  if (
    !/^application\/json/i.test(req.headers.get('Content-Type') || '') ||
    Number(req.headers.get('Content-Length') || 0) > limit
  )
    return json({ error: 'body' }, 400);
  const reader = req.body?.getReader();
  if (!reader) return json({error:'body'},400);
  const bytes = new Uint8Array(limit);
  let length=0, data;
  for (;;) {
    const {value,done}=await reader.read();
    if (done) break;
    if (length+value.length>limit) {await reader.cancel();return json({error:'body'},413)}
    bytes.set(value,length);
    length+=value.length;
  }
  try {data=JSON.parse(new TextDecoder().decode(bytes.subarray(0,length)))}
  catch {return json({error:'body'},400)}
  if(scope&&!deleting&&!validPayload(data?.payload))return json({error:'payload'},400);
  if (row.revision !== data?.revision) return json({ error: 'conflict' }, 409);
  const guard = 'EXISTS (SELECT 1 FROM vaults WHERE id=? AND token_hash=? AND revision=?)';
  const args = [id, token, row.revision];
  if (deleting) {
    // Attachment objects may still be referenced by live data or other snapshots.
    const result = await db.prepare('DELETE FROM vaults WHERE id=? AND ' + guard)
      .bind(prefix + date, ...args).run();
    return result.meta.changes === 1 ? json({ deleted: true }) : json({ error: 'missing' }, 404);
  }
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
  // A scoped snapshot includes just the requested encrypted financial account.
  const results = await db.batch([
    scope ? db.prepare('INSERT INTO vaults(id,token_hash,revision,payload) SELECT ?,token_hash,revision,? FROM vaults WHERE id=? AND token_hash=? AND revision=?')
      .bind(key,JSON.stringify({v:1,iv:data.payload.iv,ct:data.payload.ct}),...args) :
    db
      .prepare(
        "INSERT INTO vaults(id,token_hash,revision,payload) SELECT ?,token_hash,revision,json_remove(payload,'$.credentials') FROM vaults WHERE id=? AND token_hash=? AND revision=?",
      )
      .bind(key, ...args),
    db
      .prepare(
        'DELETE FROM vaults WHERE id IN (SELECT id FROM vaults WHERE id>=? AND id<? AND length(id)=length(?)+13 ORDER BY id DESC LIMIT -1 OFFSET 7) AND ' +
          guard,
      )
      .bind(prefix, prefix + '~',prefix, ...args),
  ]);
  return results[0].meta.changes === 1 ? json({ stored: true }) : json({ error: 'conflict' }, 409);
}
