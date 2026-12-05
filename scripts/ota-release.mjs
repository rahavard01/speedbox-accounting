import {readFile,readdir,writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {homedir} from 'node:os';
import {createPrivateKey} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {encodeRelease,publicDer,validPath} from './ota-format.mjs';
const required=process.argv.includes('--required'),trust=(await readFile('native/ota-public-key.txt','utf8')).trim();
const keyPath=process.env.MONEYBOX_OTA_PRIVATE_KEY||join(homedir(),'.moneybox-ota','private.pem');
if(required){const dirty=execFileSync('git',['status','--porcelain','--untracked-files=no'],{encoding:'utf8'}).trim();if(dirty)throw Error('Commit or revert tracked changes before publishing a signed release.');await readFile('package-lock.json');}
let key;try{key=createPrivateKey(process.env.MONEYBOX_OTA_PRIVATE_KEY_PEM||await readFile(keyPath))}catch(e){if(required||e.code!=='ENOENT')throw e;console.log('No local signing key: installer/test build only, no OTA release.');process.exit(0)}
if(trust.startsWith('#')||trust!==publicDer(key))throw Error('Release signing key does not match installed native trust key. Run ota:setup first.');
const meta=JSON.parse(await readFile('dist/ui-build.json','utf8')),files={};
async function walk(dir){for(const e of await readdir(dir,{withFileTypes:true})){const path=join(dir,e.name),name=path.replaceAll('\\','/').slice(5);if(name==='ocr'||name==='ota')continue;if(e.isDirectory())await walk(path);else if(!['sw.js','_headers'].includes(name)){if(!validPath(name))throw Error('Unsupported asset: '+name);files[name]=(await readFile(path)).toString('base64')}}}
await walk('dist');const wire=encodeRelease({...meta,files},key);await mkdir('dist/ota',{recursive:true});await writeFile('dist/ota/release.json',wire);console.log('Signed OTA release:',meta.build,Buffer.byteLength(wire),'bytes');
