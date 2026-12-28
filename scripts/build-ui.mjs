if (process.env.WORKERS_CI === "1") throw Error("This repository deploys via GitHub Actions. Disconnect the legacy Workers Builds integration.");
import {execFileSync} from 'node:child_process';
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {ABI} from './ota-format.mjs';
const walk=async dir=>{let files=[];for(const e of await readdir(dir,{withFileTypes:true})){const p=join(dir,e.name);files.push(...(e.isDirectory()?await walk(p):[p]))}return files};
const git=(...args)=>{try{return execFileSync('git',args,{encoding:'utf8'}).trim()}catch{return ''}};
const sha=git('rev-parse','HEAD')||'dev',sourceEpoch=Number(git('log','-1','--format=%ct'))||Math.floor(Date.now()/1000),sequence=Date.now(),version=JSON.parse(await readFile('src-tauri/tauri.conf.json','utf8')).version;
const ocrHash=createHash('sha256');for(const p of (await walk('public/ocr')).sort()){ocrHash.update(p.replaceAll('\\','/').slice('public/ocr/'.length));ocrHash.update(await readFile(p))}
// OTA is Android-only. Do not invalidate an installed APK for Windows-native edits.
const nativeHash=createHash('sha256');
for(const p of ['capacitor.config.json','native/android/MoneyboxOta.java','native/android/MoneyboxApkUpdate.java','native/android/MoneyboxSms.java','native/android/LedgerUnlock.java','native/android/MoneyboxReminders.java','scripts/install-android-sms.mjs','scripts/remove-legacy-android-security.mjs','src/bank-sms.mjs'])nativeHash.update(p+'\0').update((await readFile(p,'utf8')).replaceAll('\r\n','\n')).update('\0');
for(const p of ['@capacitor/core','@capacitor/android','@capacitor/cli','@capacitor/filesystem','@capacitor/share'])nativeHash.update(p+'@'+JSON.parse(await readFile('node_modules/'+p+'/package.json','utf8')).version+'\0');
const meta={abi:ABI,sequence,sourceEpoch,version,build:sha+'-'+sequence,ocr:ocrHash.digest('hex'),nativeFingerprint:nativeHash.digest('hex')};
execFileSync(process.execPath,['node_modules/vite/bin/vite.js','build'],{stdio:'inherit',env:{...process.env,VITE_MONEYBOX_UI_BUILD:meta.build,VITE_MONEYBOX_UI_VERSION:meta.version}});
await writeFile('dist/ui-build.json',JSON.stringify(meta));console.log('UI build',meta.build);
