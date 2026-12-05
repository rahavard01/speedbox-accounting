// Run from a clean, up-to-date main checkout. Never put the private key in Git.
import {spawnSync} from 'node:child_process';
import {readFile,access} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {createPrivateKey} from 'node:crypto';
import {publicDer} from './ota-format.mjs';
const repo='rahavard01/speedbox-accounting',secret='MONEYBOX_OTA_PRIVATE_KEY',trust='native/ota-public-key.txt',lock='package-lock.json',keyPath=join(homedir(),'.moneybox-ota','private.pem');
function run(bin,args,{capture=false,input}={}){
 const r=spawnSync(bin,args,{encoding:'utf8',input,stdio:input!==undefined?['pipe','inherit','inherit']:capture?['ignore','pipe','inherit']:'inherit'});
 if(r.error?.code==='ENOENT')throw Error(bin==='gh'?'Install GitHub CLI (winget install --id GitHub.cli -e), then run gh auth login.':'Missing command: '+bin);
 if(r.error||r.status!==0)throw Error(bin+' failed ('+(r.status??r.error?.code)+'); setup stopped.');
 return (r.stdout||'').trim();
}
const git=(...args)=>run('git',args,{capture:true});
if(git('branch','--show-current')!=='main')throw Error('Use the main branch.');
if(git('status','--porcelain','--untracked-files=no'))throw Error('Commit or revert tracked local changes before setup.');
const remote=git('remote','get-url','origin');
if(!/^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)rahavard01\/speedbox-accounting(?:\.git)?\/?$/.test(remote))throw Error('Unexpected origin repository.');
run('git',['pull','--ff-only','origin','main']);
if(git('rev-parse','HEAD')!==git('rev-parse','origin/main'))throw Error('Local main differs from origin/main.');
run('gh',['auth','status','--hostname','github.com']);
const secrets=JSON.parse(run('gh',['secret','list','--repo',repo,'--json','name'],{capture:true}));
const hasSecret=secrets.some(x=>x.name===secret);
let hasKey=true;try{await access(keyPath)}catch(e){if(e.code!=='ENOENT')throw e;hasKey=false}
const pinned=(await readFile(trust,'utf8')).trim();
if(hasSecret&&!hasKey&&pinned.startsWith('#'))throw Error('An existing signing secret has no local backup or pinned public key. Restore the original key; refusing replacement.');
run(process.execPath,['scripts/ota-setup.mjs']);
const key=await readFile(keyPath);
try{
 const expected=(await readFile(trust,'utf8')).trim();
 if(publicDer(createPrivateKey(key))!==expected)throw Error('Signing key mismatch.');
 // CLI accepts the secret via stdin; never pass PEM through arguments or print it.
 run('gh',['secret','set',secret,'--repo',repo],{input:key});
}finally{key.fill(0)}
// npm.cmd is a shell script on Windows; use npm's JS entrypoint provided by npm run.
const npmCli=process.env.npm_execpath;
if(!npmCli)throw Error('Run using npm run ota:setup:github.');
run(process.execPath,[npmCli,'install','--package-lock-only','--ignore-scripts','--no-audit','--no-fund']);
run('git',['add','--',trust,lock]);
const changes=git('diff','--cached','--name-only','--',trust,lock);
if(changes){run('git',['commit','--only','-m','Configure MONEYBOX signed OTA release','--',trust,lock]);run('git',['push','origin','main']);}
console.log('OTA key configured. Private key stored in GitHub Actions Secrets and local home directory. Public key and dependency lock committed. Preserve an encrypted local backup.');
