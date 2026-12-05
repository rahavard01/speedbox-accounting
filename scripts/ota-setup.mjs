import {generateKeyPairSync,createPrivateKey} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {publicDer} from './ota-format.mjs';
const dir=join(homedir(),'.moneybox-ota'),path=join(dir,'private.pem'),trust='native/ota-public-key.txt';
await mkdir(dir,{recursive:true,mode:0o700});
let key;try{key=await readFile(path)}catch(e){if(e.code!=='ENOENT')throw e;const existing=(await readFile(trust,'utf8')).trim();if(existing&&!existing.startsWith('#'))throw Error('Trusted public key already exists. Restore its private key instead of replacing it.');const pair=generateKeyPairSync('rsa',{modulusLength:3072,privateKeyEncoding:{format:'pem',type:'pkcs8'},publicKeyEncoding:{format:'pem',type:'spki'}});key=Buffer.from(pair.privateKey);await writeFile(path,key,{flag:'wx',mode:0o600})}
const pub=publicDer(createPrivateKey(key));const existing=(await readFile(trust,'utf8')).trim();if(existing&&!existing.startsWith('#')&&existing!==pub)throw Error('Private key does not match the existing trust key');
await writeFile(trust,pub+'\n');console.log('Public key ready. Commit native/ota-public-key.txt only. Keep the private key backed up securely outside the repository:',path);
