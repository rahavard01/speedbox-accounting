// Build the Cloudflare entry separately. The Android OTA already contains its
// own Vite output and must never depend on the iOS launch screen.
import {build} from 'vite';
import {readFile, writeFile, rm, mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';

export async function webBuild() {
  const meta = JSON.parse(await readFile('dist/ui-build.json', 'utf8'));
  const {output} = await build({
    configFile: false, logLevel: 'warn',
    define: {
      'import.meta.env.VITE_MONEYBOX_UI_BUILD': JSON.stringify(meta.build),
      'import.meta.env.VITE_MONEYBOX_UI_VERSION': JSON.stringify(meta.version)
    },
    build: {
      write: false, modulePreload: false, cssCodeSplit: false,
      rollupOptions: {
        input: 'src/main.tsx',
        output: {
          entryFileNames: 'assets/index-[hash].js',
          assetFileNames: asset => asset.name?.endsWith('.css') ? 'assets/index-[hash].css' : 'assets/[name]-[hash][extname]',
          manualChunks(id) {
            if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'framework';
            if (id.includes('/src/') && id.endsWith('.mjs')) return 'ledger';
            if (id.includes('/src/') && id.endsWith('.tsx') && !id.endsWith('/main.tsx')) return 'views';
          }
        }
      }
    }
  });
  const entry = output.find(c => c.isEntry);
  const styles = output.filter(c => c.fileName.endsWith('.css'));
  assert(entry && styles.length === 1 && entry.imports.length > 0);
  assert(output.every(c => /^assets\/[\w.-]+$/.test(c.fileName)));
  // Keep the original public files and the signed update. Replace only the
  // generated Vite directory so offline install does not cache both builds.
  await rm('dist/assets', {recursive:true});
  await mkdir('dist/assets');
  for (const item of output) await writeFile('dist/'+item.fileName, item.type === 'chunk' ? item.code : item.source);
  return {entry:'/'+entry.fileName, deps:entry.imports.map(path => '/'+path), style:'/'+styles[0].fileName};
}
