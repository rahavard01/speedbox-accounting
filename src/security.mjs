// Device-verified local vault key wrapping; no unwrapped credentials are persisted.
import {Capacitor,registerPlugin} from '@capacitor/core';
const nativeSecurity=registerPlugin('MoneyboxSecurity');
const nativeAndroid=()=>Capacitor.isNativePlatform()&&Capacitor.getPlatform()==='android';
const nativeAvailable=()=>nativeAndroid()&&Capacitor.isPluginAvailable('MoneyboxSecurity');
export async function deviceUnlockSupported(){if(nativeAndroid()){try{return nativeAvailable()&&(await nativeSecurity.status()).available===true}catch{return false}}return deviceUnlockAvailable()}
const enc=new TextEncoder(),dec=new TextDecoder();
const bytes=n=>crypto.getRandomValues(new Uint8Array(n));
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b)));
const un64=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
const unavailable=()=>Error('این دستگاه یا مرورگر از باز کردن امن دفتر با کلید عبور (PRF) پشتیبانی نمی‌کند؛ از رمز اصلی استفاده کنید.');
export function deviceUnlockAvailable(){if(nativeAndroid())return nativeAvailable();return typeof window!=='undefined'&&window.isSecureContext&&typeof PublicKeyCredential!=='undefined'&&!!navigator.credentials?.create&&!!navigator.credentials?.get}
function prfKey(result){const value=result?.prf?.results?.first;if(!value||value.byteLength!==32)throw unavailable();return new Uint8Array(value)}
function checkClient(credential,challenge,type,origin){
 if(!credential||credential.type!=='public-key')throw unavailable();
 const data=JSON.parse(dec.decode(credential.response.clientDataJSON));
 const expected=b64(challenge).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
 if(data.type!==type||data.challenge!==expected||data.origin!==origin||data.crossOrigin===true)throw Error('پاسخ تأیید هویت معتبر نیست');
 const auth=type==='webauthn.get'?credential.response.authenticatorData:credential.response.getAuthenticatorData?.();
 if(!auth||auth.byteLength<37||(new Uint8Array(auth)[32]&5)!==5)throw Error('تأیید هویت دستگاه انجام نشد');
}
export async function createDeviceCredential(name){
 if(nativeAndroid()){if(!await deviceUnlockSupported())throw unavailable();const r=await nativeSecurity.enroll();const secret=un64(r.secret);if(secret.length!==32)throw unavailable();return {binding:{kind:'android-keystore',origin:location.origin,alias:r.alias,iv:r.iv,ciphertext:r.ciphertext},secret}}
 if(!deviceUnlockAvailable())throw unavailable();
 const origin=location.origin,challenge=bytes(32),salt=bytes(32);
 const credential=await navigator.credentials.create({publicKey:{challenge,rp:{name:'MONEYBOX'},user:{id:bytes(32),name,displayName:name+' — MONEYBOX'},pubKeyCredParams:[{type:'public-key',alg:-7},{type:'public-key',alg:-257}],authenticatorSelection:{authenticatorAttachment:'platform',residentKey:'required',userVerification:'required'},attestation:'none',timeout:60000,extensions:{prf:{eval:{first:salt}}}}});
 checkClient(credential,challenge,'webauthn.create',origin);
 const binding={credential:b64(credential.rawId),salt:b64(salt),origin};
 const output=credential.getClientExtensionResults();
 if(output?.prf?.results?.first)return {binding,secret:prfKey(output)};
 if(output?.prf?.enabled===true)return {binding,secret:null};
 throw unavailable();
}
export async function deviceSecret(binding){
 if(binding?.kind==='android-keystore'){if(!nativeAvailable()||binding.origin!==location.origin)throw unavailable();const r=await nativeSecurity.recover({alias:binding.alias,iv:binding.iv,ciphertext:binding.ciphertext});const secret=un64(r.secret);if(secret.length!==32)throw unavailable();return secret}
 if(nativeAndroid())throw unavailable();
 if(!deviceUnlockAvailable()||binding.origin!==location.origin)throw unavailable();
 const challenge=bytes(32);
 const credential=await navigator.credentials.get({publicKey:{challenge,allowCredentials:[{type:'public-key',id:un64(binding.credential),transports:['internal']}],userVerification:'required',timeout:60000,extensions:{prf:{eval:{first:un64(binding.salt)}}}}});
 checkClient(credential,challenge,'webauthn.get',binding.origin);
 if(b64(credential.rawId)!==binding.credential)throw Error('کلید عبور این دفتر انتخاب نشده است');
 return prfKey(credential.getClientExtensionResults());
}
export async function forgetDeviceCredential(binding){if(binding?.kind==='android-keystore'&&nativeAvailable())try{await nativeSecurity.forget({alias:binding.alias})}catch{}}
const aad=(name,url,binding)=>enc.encode(JSON.stringify(binding.kind==='android-keystore'?['moneybox-device-unlock-android-v1',name,url,binding.origin,binding.alias,binding.iv,binding.ciphertext]:['moneybox-device-unlock-v1',name,url,binding.origin,binding.credential,binding.salt]));
async function wrappingKey(secret){if(!(secret instanceof Uint8Array)||secret.length!==32)throw unavailable();return crypto.subtle.importKey('raw',secret,{name:'AES-GCM'},false,['encrypt','decrypt'])}
export async function wrapMaterial(name,url,binding,secret,material){
 if(!(material instanceof Uint8Array)||material.length!==64)throw Error('کلید دفتر نامعتبر است');
 const iv=bytes(12),key=await wrappingKey(secret),ct=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(name,url,binding)},key,material);
 return {v:1,name,url,binding,iv:b64(iv),ct:b64(ct)};
}
export async function unwrapMaterial(record,secret){
 if(record?.v!==1||!record.binding)throw Error('ورود سریع معتبر نیست');
 try{const key=await wrappingKey(secret),data=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:un64(record.iv),additionalData:aad(record.name,record.url,record.binding)},key,un64(record.ct)));if(data.length!==64){data.fill(0);throw Error('invalid material')}return data}catch{throw Error('باز کردن امن دفتر ممکن نشد؛ از رمز اصلی استفاده کنید')}
}
export const lockDelays=[0,30,60,300,900];
export function securityPreferences(name){try{const p=JSON.parse(localStorage.getItem('moneybox-security:'+name)||'{}');return {delay:lockDelays.includes(p.delay)?p.delay:0,hidePreview:p.hidePreview!==false}}catch{return {delay:0,hidePreview:true}}}
export function updateSecurityPreferences(name,p){const clean={delay:lockDelays.includes(p.delay)?p.delay:0,hidePreview:p.hidePreview!==false};localStorage.setItem('moneybox-security:'+name,JSON.stringify(clean));return clean}
