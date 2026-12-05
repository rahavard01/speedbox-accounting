import {readFile,readdir,writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {encodeRelease,validPath} from './ota-format.mjs';
const meta=JSON.parse(await readFile('dist/ui-build.json','utf8')),files={};
async function walk(dir){for(const e of await readdir(dir,{withFileTypes:true})){const path=join(dir,e.name),name=path.replaceAll('\\','/').slice(5);if(name==='ocr'||name==='ota')continue;if(e.isDirectory())await walk(path);else if(!['sw.js','_headers'].includes(name)){if(!validPath(name))throw Error('Unsupported asset: '+name);files[name]=(await readFile(path)).toString('base64')}}}
await walk('dist');const wire=encodeRelease({...meta,files});await mkdir('dist/ota',{recursive:true});await writeFile('dist/ota/release.json',wire);console.log('OTA release:',meta.build,Buffer.byteLength(wire),'bytes');
