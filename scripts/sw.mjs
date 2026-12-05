import {readdir,writeFile,readFile} from 'node:fs/promises';import {createHash} from 'node:crypto';
import {renderServiceWorker} from './sw-runtime.mjs';
async function walk(dir){const out=[];for(const e of await readdir(dir,{withFileTypes:true})){const p=dir+'/'+e.name;if(e.isDirectory())out.push(...await walk(p));else out.push(p)}return out}
const files=(await walk('dist')).sort(),hash=createHash('sha256');for(const f of files)if(f!=='dist/sw.js'&&!f.startsWith('dist/ota/'))hash.update(f).update(await readFile(f));
hash.update(await readFile('scripts/sw-runtime.mjs'));
const cache='sba-shell-v2-'+hash.digest('hex').slice(0,16);
const urls=files.filter(f=>!f.startsWith('dist/ocr/')&&!f.startsWith('dist/ota/')&&!['dist/_headers','dist/index.html','dist/sw.js'].includes(f)).map(f=>'/'+f.slice(5));
await writeFile('dist/sw.js',renderServiceWorker(cache,urls));
