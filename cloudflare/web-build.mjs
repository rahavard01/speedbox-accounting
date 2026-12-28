import assert from 'node:assert/strict';

// Keep Vite's original output. Only move the two tags behind the Safari
// installation check. Never replace the assets after the OTA build.
export function webBuild(html) {
  const entry = html.match(/<script type="module" crossorigin src="(\/assets\/index-[\w-]+\.js)"><\/script>/);
  const style = html.match(/<link rel="stylesheet" crossorigin href="(\/assets\/index-[\w-]+\.css)">/);
  assert(entry && style && html.includes('<div id="root"></div>'), 'Unexpected Vite shell');
  const shell = html.replace(entry[0], '').replace(style[0], '');
  assert(!/<(?:script type="module"|link rel="(?:modulepreload|stylesheet)")/.test(shell),
    'Update the offline startup list for additional Vite dependencies');
  return {shell, entry:entry[1], style:style[1]};
}
