import test from 'node:test';
import assert from 'node:assert/strict';
import { downloadRoute } from './downloads.mjs';

const origin = 'https://web.money-box.workers.dev/api/v1/download';
const root = 'https://github.com/rahavard01/speedbox-accounting/releases/';
const tag = 'v0.4.25-build.118.1';
const redirect = (location) =>
  new Response(null, { status: 302, headers: { location } });
const json = (data, status = 200) => Response.json(data, { status });

test('Worker uses manual redirects and the public stable tag if REST is throttled', async () => {
  const get = async (url, o) => {
    assert.equal(o.redirect, 'manual');
    assert.equal(o.headers.Authorization, undefined);
    if (url.startsWith('https://api.github.com/'))
      return new Response(null, { status: 429 });
    assert.equal(o.method, 'HEAD');
    if (url === root + 'latest') return redirect(root + 'tag/' + tag);
    if (url.startsWith(root + 'download/' + tag + '/'))
      return redirect(
        'https://release-assets.githubusercontent.com/file?private=temporary',
      );
    assert.equal(
      url,
      'https://release-assets.githubusercontent.com/file?private=temporary',
    );
    return new Response(null, { headers: { 'content-length': '895' } });
  };
  const r = await downloadRoute(new Request(origin + '/windows'), json, get);
  assert.equal(r.status, 302);
  assert.equal(
    r.headers.get('location'),
    root + 'download/' + tag + '/MONEYBOX-Windows-0.4.25.exe',
  );
});
test('reject foreign asset redirects without visiting the target', async () => {
  const calls = [];
  const result = await downloadRoute(
    new Request(origin + 's'),
    json,
    async (url) => {
      calls.push(url);
      if (url.startsWith('https://api.github.com/')) throw Error('offline');
      if (url === root + 'latest') return redirect(root + 'tag/' + tag);
      return redirect(
        'https://release-assets.githubusercontent.com.invalid.example/file',
      );
    },
  );
  assert.equal(result.status, 503);
  assert(!calls.some((s) => s.includes('invalid.example')));
});
