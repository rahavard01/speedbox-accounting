const repo = 'rahavard01/speedbox-accounting';
const platforms = { android: ['Android', 'apk'], windows: ['Windows', 'exe'] };
const headers = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

// Only construct destinations for the official installer filenames. Never
// follow a URL supplied by a visitor, or accept the Windows update payload.
export function installers(release) {
  const tag = release?.tag_name;
  const match =
    typeof tag === 'string' && /^v(\d+\.\d+\.\d+)-build\.\d+\.\d+$/.exec(tag);
  if (
    !match ||
    release.draft ||
    release.prerelease ||
    !Array.isArray(release.assets)
  )
    throw Error('No stable release');
  const version = match[1],
    result = {};
  for (const [platform, [label, ext]] of Object.entries(platforms)) {
    const name = 'MONEYBOX-' + label + '-' + version + '.' + ext;
    const asset = release.assets.find(
      (a) => a.name === name && a.state === 'uploaded',
    );
    if (!Number.isSafeInteger(asset?.size) || asset.size <= 0) continue;
    result[platform] = {
      version,
      size: asset.size,
      url:
        'https://github.com/' + repo + '/releases/download/' + tag + '/' + name,
    };
  }
  if (!Object.keys(result).length) throw Error('No installers');
  return result;
}

async function latest(fetcher, cache) {
  const key = 'https://accounting.speed-box.ir/api/v1/downloads/cache-v1';
  const hit = await cache?.match(key).catch(() => undefined);
  if (hit) return hit.json();
  const response = await fetcher(
    'https://api.github.com/repos/' + repo + '/releases/latest',
    {
      redirect: 'error',
      signal: AbortSignal.timeout(7500),
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'MONEYBOX-Downloads',
      },
    },
  );
  if (!response.ok) throw Error('GitHub unavailable');
  const files = installers(await response.json());
  await cache
    ?.put(
      key,
      Response.json(files, {
        headers: { 'Cache-Control': 'public, max-age=120' },
      }),
    )
    .catch(() => {});
  return files;
}

export async function downloadRoute(
  req,
  json,
  fetcher = fetch,
  cache = globalThis.caches?.default,
) {
  const path = new URL(req.url).pathname;
  const target = /^\/api\/v1\/download\/(android|windows)$/.exec(path)?.[1];
  if (!target && path !== '/api/v1/downloads')
    return json({ error: 'not found' }, 404);
  if (req.method === 'OPTIONS')
    return new Response(null, { status: 204, headers: json({}).headers });
  if (req.method !== 'GET' && req.method !== 'HEAD')
    return json({ error: 'method' }, 405);
  try {
    const files = await latest(fetcher, cache);
    if (!target)
      return json(
        Object.fromEntries(
          Object.entries(files).map(([os, { version, size }]) => [
            os,
            { version, size },
          ]),
        ),
      );
    if (!files[target]) return json({ error: 'installer unavailable' }, 404);
    return new Response(null, {
      status: 302,
      headers: {
        ...headers,
        Location: files[target].url,
        'Referrer-Policy': 'no-referrer',
      },
    });
  } catch {
    return new Response(
      'دریافت نسخهٔ جدید فعلاً ممکن نیست. لطفاً دوباره تلاش کنید.',
      {
        status: 503,
        headers: {
          ...headers,
          'Content-Type': 'text/plain;charset=utf-8',
          'Retry-After': '60',
        },
      },
    );
  }
}
