import {execFileSync} from 'node:child_process';
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {ABI} from './ota-format.mjs';
const walk=async dir=>{let files=[];for(const e of await readdir(dir,{withFileTypes:true})){const p=join(dir,e.name);files.push(...(e.isDirectory()?await walk(p):[p]))}return files};
const git=(...args)=>{try{return execFileSync('git',args,{encoding:'utf8'}).trim()}catch{return ''}};
const sha=git('rev-parse','HEAD')||'dev',sourceEpoch=Number(git('log','-1','--format=%ct'))||Math.floor(Date.now()/1000),sequence=Date.now(),version=JSON.parse(await readFile('package.json','utf8')).version;
const ocrHash=createHash('sha256');for(const p of (await walk('public/ocr')).sort()){ocrHash.update(p.replaceAll('\\','/').slice('public/ocr/'.length));ocrHash.update(await readFile(p))}
// Hash native contracts with normalized newlines so Windows and Linux builds agree.
const nativeHash=createHash('sha256');
for(const p of ['capacitor.config.json','native/android/MoneyboxOta.java','native/android/MoneyboxSms.java','src-tauri/Cargo.toml','src-tauri/tauri.conf.json','src-tauri/capabilities/default.json','src-tauri/src/main.rs','src-tauri/src/window_geometry.rs','src-tauri/src/taskbar_identity.rs','src-tauri/src/taskbar_identity.cpp','src-tauri/build.rs','src-tauri/src/ota.rs','scripts/install-android-sms.mjs','scripts/remove-legacy-android-security.mjs','src/bank-sms.mjs'])nativeHash.update(p+'\0').update((await readFile(p,'utf8')).replaceAll('\r\n','\n')).update('\0');
for(const p of ['@capacitor/core','@capacitor/android','@capacitor/cli','@capacitor/filesystem','@capacitor/share','@tauri-apps/api','@tauri-apps/cli','@tauri-apps/plugin-fs','@tauri-apps/plugin-dialog'])nativeHash.update(p+'@'+JSON.parse(await readFile('node_modules/'+p+'/package.json','utf8')).version+'\0');
const meta={abi:ABI,sequence,sourceEpoch,version,build:sha+'-'+sequence,ocr:ocrHash.digest('hex'),nativeFingerprint:nativeHash.digest('hex')};
execFileSync(process.execPath,['node_modules/vite/bin/vite.js','build'],{stdio:'inherit',env:{...process.env,VITE_MONEYBOX_UI_BUILD:meta.build,VITE_MONEYBOX_UI_VERSION:meta.version}});
await writeFile('dist/ui-build.json',JSON.stringify(meta));console.log('UI build',meta.build);
