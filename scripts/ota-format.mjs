import {createHash,createPublicKey,sign,verify} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
export const ABI=1,MAX_WIRE=24*1024*1024,MAX_PLAIN=48*1024*1024;
export const validPath=p=>typeof p==='string'&&p.length<=240&&/^[A-Za-z0-9._/-]+$/.test(p)&&p.split('/').every(x=>x&&x!=='.'&&x!=='..')&&!p.startsWith('ocr/')&&!p.startsWith('ota/')&&!['sw.js','_headers'].includes(p);
export function publicDer(key){return createPublicKey(key).export({type:'spki',format:'der'}).toString('base64')}
export function digest(data){return createHash('sha256').update(data).digest('hex')}
export function validatePackage(p){
 if(p?.abi!==ABI||!Number.isSafeInteger(p.sequence)||p.sequence<1||!Number.isSafeInteger(p.sourceEpoch)||p.sourceEpoch<1||!/^\d+\.\d+\.\d+$/.test(p.version)||!/^([a-f0-9]{40}|dev)-\d+$/.test(p.build)||!(/^[a-f0-9]{64}$/).test(p.ocr)||!(/^[a-f0-9]{64}$/).test(p.nativeFingerprint)||!p.files||typeof p.files!=='object'||Array.isArray(p.files))throw Error('Invalid OTA metadata');
 const names=Object.keys(p.files);if(names.length<2||names.length>4000||!p.files['index.html']||!p.files['ui-build.json'])throw Error('Invalid OTA file list');
 let bytes=0;for(const name of names){const v=p.files[name];if(!validPath(name)||typeof v!=='string'||v.length%4||!/^[A-Za-z0-9+/]*={0,2}$/.test(v))throw Error('Invalid OTA asset');bytes+=Buffer.from(v,'base64').length;if(bytes>MAX_PLAIN)throw Error('OTA assets too large')}
 const meta=JSON.parse(Buffer.from(p.files['ui-build.json'],'base64').toString());for(const k of ['abi','sequence','sourceEpoch','version','build','ocr','nativeFingerprint'])if(meta[k]!==p[k])throw Error('OTA build metadata mismatch');return p
}
export function encodeRelease(p,key){validatePackage(p);const plain=Buffer.from(JSON.stringify(p));if(plain.length>MAX_PLAIN)throw Error('OTA payload too large');const data=gzipSync(plain,{level:9});const wire=JSON.stringify({payload:data.toString('base64'),signature:sign('RSA-SHA256',data,key).toString('base64')});if(Buffer.byteLength(wire)>MAX_WIRE)throw Error('OTA release exceeds Cloudflare asset limit');return wire}
export function decodeRelease(wire,key){if(Buffer.byteLength(wire)>MAX_WIRE)throw Error('OTA wire too large');const e=JSON.parse(wire),data=Buffer.from(e.payload,'base64');if(!verify('RSA-SHA256',data,key,Buffer.from(e.signature,'base64')))throw Error('Invalid OTA signature');return validatePackage(JSON.parse(gunzipSync(data,{maxOutputLength:MAX_PLAIN}).toString()))}
