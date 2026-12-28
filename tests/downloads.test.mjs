import { test } from 'node:test';
import assert from 'node:assert/strict';
import { downloadRoute, installers } from '../worker/downloads.mjs';
import worker from '../worker/index.mjs';

const asset = (name, size) => ({
  name,
  size,
  state: 'uploaded',
  browser_download_url: 'https://invalid.example/evil',
});
const release = {
  tag_name: 'v0.4.24-build.117.1',
  draft: false,
  prerelease: false,
  assets: [
    asset('MONEYBOX-Application-0.4.24.exe', 30513152),
    asset('MONEYBOX-Windows-0.4.24.exe.sig', 456),
    asset('MONEYBOX-Windows-0.4.24.exe', 19637999),
    asset('MONEYBOX-Android-0.4.24.apk', 21170663),
  ],
};
const base = 'https://web.money-box.workers.dev/api/v1/download';
const json = (v, status = 200) => Response.json(v, { status });
test('only the public Windows installer and Android APK are linked, never a supplied URL', async () => {
  const get = async (url, opts) => {
    assert.equal(
      url,
      'https://api.github.com/repos/rahavard01/speedbox-accounting/releases/latest',
    );
    assert.equal(opts.headers.Authorization, undefined);
    return Response.json(release);
  };
  const info = await downloadRoute(new Request(base + 's'), json, get);
  assert.deepEqual(await info.json(), {
    android: { version: '0.4.24', size: 21170663 },
    windows: { version: '0.4.24', size: 19637999 },
  });
  for (const [os, file] of [
    ['android', 'Android-0.4.24.apk'],
    ['windows', 'Windows-0.4.24.exe'],
  ]) {
    const res = await downloadRoute(
      new Request(base + '/' + os + '?url=https://example.org'),
      json,
      get,
    );
    assert.equal(res.status, 302);
    assert.equal(
      res.headers.get('location'),
      'https://github.com/rahavard01/speedbox-accounting/releases/download/' +
        release.tag_name +
        '/MONEYBOX-' +
        file,
    );
    assert.equal(res.headers.get('cache-control'), 'no-store');
  }
});
test('stable URL selects a later release after cache expiry', async () => {
  let hit = null,
    count = 0;
  const cache = {
    match: async () => hit?.clone(),
    put: async (k, r) => {
      assert.match(r.headers.get('cache-control'), /120/);
      hit = r;
    },
  };
  const get = async () =>
    Response.json(
      ++count === 1
        ? release
        : {
            tag_name: 'v1.0.0-build.118.1',
            assets: [asset('MONEYBOX-Android-1.0.0.apk', 42)],
          },
    );
  const url = new Request(base + '/android');
  await downloadRoute(url, json, get, cache);
  await downloadRoute(url, json, get, cache);
  assert.equal(count, 1);
  hit = null;
  assert.match(
    (await downloadRoute(url, json, get, cache)).headers.get('location'),
    /Android-1.0.0.apk$/,
  );
  assert.equal(
    (await downloadRoute(new Request(base + '/windows'), json, get, cache))
      .status,
    404,
  );
});
test('exclude unpublished, partial or malformed assets and fail closed on GitHub errors', async () => {
  for (const patch of [
    { draft: true },
    { prerelease: true },
    { tag_name: '../bad' },
    { assets: release.assets.slice(0, 2) },
    { assets: [{ ...release.assets[2], state: 'new' }] },
  ])
    assert.throws(() => installers({ ...release, ...patch }));
  assert.equal(
    (
      await downloadRoute(
        new Request(base + 's'),
        json,
        async () => new Response(null, { status: 403 }),
      )
    ).status,
    503,
  );
  assert.equal(
    (await worker.fetch(new Request(base + '/other'), {})).status,
    404,
  );
  assert.equal(
    (await worker.fetch(new Request(base + '/windows', { method: 'POST' }), {}))
      .status,
    405,
  );
});
test('native requests support CORS without granting untrusted sites access', async () => {
  for (const origin of [
    'https://localhost',
    'https://tauri.localhost',
    'https://example.org',
  ]) {
    const res = await worker.fetch(
      new Request(base + 's', {
        method: 'OPTIONS',
        headers: { Origin: origin },
      }),
      {},
    );
    if (origin === 'https://example.org') assert.equal(res.status, 403);
    else {
      assert.equal(res.status, 204);
      assert.equal(res.headers.get('access-control-allow-origin'), origin);
    }
  }
});
