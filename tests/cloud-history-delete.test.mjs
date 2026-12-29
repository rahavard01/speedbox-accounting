import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import worker from '../worker/index.mjs';

test('delete exactly one cloud backup, including when a legacy snapshot has the same timestamp', async t => {
  if (!process.getBuiltinModule?.("node:sqlite")) return t.skip("Requires Node SQLite support");
  const {DatabaseSync} = await import("node:sqlite");
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(readFileSync(new URL('../worker/migrations/0001_vault.sql',import.meta.url),'utf8'));
  const env = { DB: { prepare(sql) {
    const statement=db.prepare(sql);
    return {bind(...args){return {
      first:()=>statement.get(...args),
      all:()=>({results:statement.all(...args)}),
      run:()=>({meta:statement.run(...args)}),
    }}};
  }}};
  const vault='a'.repeat(64), other='b'.repeat(64), token='c'.repeat(64);
  const scope='d'.repeat(32), date='1798546500000', earlier='1798456500000';
  const base='history:'+vault+':', legacy=base+scope+':'+date;
  const target=base+date;
  const hash=s=>createHash('sha256').update(s).digest('hex');
  const insert=db.prepare('INSERT INTO vaults VALUES(?,?,3,?)');
  for(const id of [vault,other,target,legacy,base+earlier,'history:'+other+':'+date,'attachment:'+vault+':sample']){
    insert.run(id,hash(id===other?other:token),JSON.stringify({id}));
  }
  const rows=()=>db.prepare('SELECT * FROM vaults ORDER BY id').all();
  const original=rows();
  const call=(suffix,revision=3,key=token,method='DELETE',owner=vault)=>worker.fetch(
    new Request('https://vault.test/api/v1/vault/'+owner+'/history'+suffix,{
      method,headers:{'Content-Type':'application/json',Authorization:'Bearer '+key,Origin:'https://tauri.localhost'},
      body:method==='DELETE'?JSON.stringify({revision}):undefined,
    }),env);
  assert.match((await call('/'+date,3,token,'OPTIONS')).headers.get('Access-Control-Allow-Methods'),/DELETE/);
  assert.equal((await call('')).status,405);
  assert.equal((await call('/'+date,3,other)).status,401);
  assert.equal((await call('/'+date,3,token,'DELETE',other)).status,401);
  assert.equal((await call('/'+date,2)).status,409);
  assert.equal((await call('/'+scope)).status,405);
  assert.deepEqual(rows(),original);
  assert.deepEqual(await (await call('/'+date)).json(),{deleted:true});
  assert.equal((await call('/'+date)).status,404);
  assert.deepEqual(rows(),original.filter(r=>r.id!==target));
  assert.deepEqual((await (await call('',3,token,'GET')).json()).dates,[earlier]);
  assert.equal((await call('/'+scope+'/'+date)).status,200);
  assert.deepEqual(rows(),original.filter(r=>r.id!==target && r.id!==legacy));
});
