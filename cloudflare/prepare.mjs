// Cloudflare only. The native bundles and the signed OTA input are already built.
import {readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {webBuild} from './web-build.mjs';
const file = 'dist/index.html';
const html = await readFile(file,'utf8');
const entry = html.match(/<script type="module" crossorigin src="(\/assets\/index-[\w-]+\.js)"><\/script>/);
const style = html.match(/<link rel="stylesheet" crossorigin href="(\/assets\/index-[\w-]+\.css)">/);
assert(entry && style && html.includes('<div id="root"></div>'), 'Unexpected Vite shell');
const web = await webBuild();
const local = path => readFile(new URL(path,import.meta.url),'utf8');
const boot = await local('start.js');
const hash = createHash('sha256').update(boot).digest('hex').slice(0,16);
const src = '/assets/launch-'+hash+'.js';
const logo = await readFile('dist/moneybox-header-mark.svg','utf8');
const css = await readFile('dist'+web.style,'utf8');
const fa = css.match(/\/assets\/vazirmatn-arabic-wght-normal-[\w-]+\.woff2/);
const en = css.match(/\/assets\/vazirmatn-latin-wght-normal-[\w-]+\.woff2/);
assert(fa && en, 'Missing Vazirmatn assets for the installation guide');
const shared = (await local('../src/palette.css')) + (await local('../src/brand.css'));
const theme = (await local('theme.js')).replaceAll('\r\n', '\n');
const digest = createHash('sha256').update(theme).digest('base64');
const headers = await readFile('dist/_headers', 'utf8');
assert(headers.includes("script-src 'self'"));
await writeFile('dist/_headers', headers.replace("script-src 'self'", "script-src 'self' 'sha256-"+digest+"'"));
const shell = (await local('first.html'))
  .replace('/* shared-theme */',()=>shared)
  .replace('</style>',()=>'</style><script>'+theme+'</script>')
  .replace('<!--brand-->',()=>logo)
  .replace('<!--fa-font-->',fa[0]).replace('<!--en-font-->',en[0]);
const tag = '<script defer src="'+src+'" data-entry="'+web.entry+'" data-deps="'+web.deps.join(' ')+'" data-style="'+web.style+'" data-style-size="'+css.length+'"></script>';
await writeFile('dist'+src,boot);
await writeFile(file,html.replace(entry[0],tag).replace(style[0],'')
  .replace('<div id="root"></div>',()=>shell+'<div id="root"></div>'));
