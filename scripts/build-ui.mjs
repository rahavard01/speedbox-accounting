import {execFileSync} from 'node:child_process';
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {ABI} from './ota-format.mjs';
const walk=async dir=>{let files=[];for(const e of await readdir(dir,{withFileTypes:true})){const p=join(dir,e.name);files.push(...(e.isDirectory()?await walk(p):[p]))}return files};
const git=(...args)=>{try{return execFileSync('git',args,{encoding:'utf8'}).trim()}catch{return ''}};
const sha=git('rev-parse','HEAD')||'dev',sourceEpoch=Number(git('log','-1','--format=%ct'))||Math.floor(Date.now()/1000),sequence=Date.now(),version=JSON.parse(await readFile('package.json','utf8')).version;
const ocrHash=createHash('sha256');for(const p of (await walk('public/ocr')).sort()){ocrHash.update(p.replaceAll('\\','/').slice('public/ocr/'.length));ocrHash.update(await readFile(p))}
const meta={abi:ABI,sequence,sourceEpoch,version,build:sha+'-'+sequence,ocr:ocrHash.digest('hex')};
execFileSync(process.execPath,['node_modules/vite/bin/vite.js','build'],{stdio:'inherit',env:{...process.env,VITE_MONEYBOX_UI_BUILD:meta.build}});
await writeFile('dist/ui-build.json',JSON.stringify(meta));console.log('UI build',meta.build);
