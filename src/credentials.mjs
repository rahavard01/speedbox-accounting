// Credential envelopes wrap the existing ledger key and a revocable cloud token.
import {canonicalName,sessionFromMaterial} from './vault.mjs';
const enc=new TextEncoder(),random=n=>crypto.getRandomValues(new Uint8Array(n));
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b)));
const un64=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function recoveryCode(){return Array.from(random(24),x=>alphabet[x&31]).join('').match(/.{4}/g).join('-')}
export function normalizeRecoveryCode(s){return String(s||'').toUpperCase().replace(/[\s-]/g,'')}
export function validRecoveryCode(s){return /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{24}$/.test(normalizeRecoveryCode(s))}
export function validateNewPassword(p){if(typeof p!=='string'||p.length<4||p.length>256)throw Error('رمز جدید باید ۴ تا ۲۵۶ کاراکتر باشد.')}
export async function credentialId(name){name=canonicalName(name);if(!/^[a-z0-9._-]{3,64}$/.test(name))throw Error('نام ورود نامعتبر است');return hex(await crypto.subtle.digest('SHA-256',enc.encode('SpeedBox Accounting vault v1:'+name)))}
const aad=(name,generation,kind)=>enc.encode(JSON.stringify(['moneybox-credentials-v1',canonicalName(name),generation,kind]));
export async function credentialKeys(secret,salt,kind){
 if(kind==='recovery'){if(!validRecoveryCode(secret))throw Error('کد بازیابی نامعتبر است');secret=normalizeRecoveryCode(secret)}
 else if(typeof secret!=='string'||secret.length<4||secret.length>256)throw Error('رمز عبور نامعتبر است');
 const master=await crypto.subtle.importKey('raw',enc.encode(secret),'PBKDF2',false,['deriveBits']);
 const bits=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:un64(salt),iterations:600000},master,512));
 try{const key=await crypto.subtle.importKey('raw',bits.subarray(0,32),'AES-GCM',false,['encrypt','decrypt']);const proof=hex(bits.subarray(32));return {key,proof,proofHash:hex(await crypto.subtle.digest('SHA-256',enc.encode(proof)))}}finally{bits.fill(0)}
}
async function wrap(name,generation,kind,secret,material){const salt=b64(random(16)),iv=random(12),keys=await credentialKeys(secret,salt,kind);return {salt,iv:b64(iv),ct:b64(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(name,generation,kind)},keys.key,material)),proofHash:keys.proofHash}}
export async function makeCredentials(name,password,code,material){
 validateNewPassword(password);if(!validRecoveryCode(code)||!(material instanceof Uint8Array)||![64,96].includes(material.length))throw Error('کد بازیابی یا کلید دفتر نامعتبر است');
 const generation=crypto.randomUUID();
 const [passwordWrap,recoveryWrap]=await Promise.all([wrap(name,generation,'password',password,material),wrap(name,generation,'recovery',code,material)]);
 return {v:1,generation,password:passwordWrap,recovery:recoveryWrap}
}
export async function openCredentials(name,record,kind,secret,keys){
 if(record?.v!==1||!['password','recovery'].includes(kind)||!record[kind])throw Error('بازیابی برای این حساب فعال نشده است');
 try{const part=record[kind];keys=keys||await credentialKeys(secret,part.salt,kind);if(keys.proofHash!==part.proofHash)throw Error('invalid proof');
 const material=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:un64(part.iv),additionalData:aad(name,record.generation,kind)},keys.key,un64(part.ct)));
 if(![64,96].includes(material.length)){material.fill(0);throw Error('invalid material')}return material
 }catch{throw Error(kind==='recovery'?'کد بازیابی اشتباه است یا تغییر کرده است.':'رمز عبور اشتباه است یا تغییر کرده است.')}
}
export function rotateMaterial(old){if(!(old instanceof Uint8Array)||![64,96].includes(old.length))throw Error('کلید دفتر نامعتبر است');const next=random(96);if(old.length===64)next.set(old.subarray(0,32),64);else{next.set(old.subarray(0,32),0);next.set(old.subarray(64,96),64)}return next}
export async function credentialRequest(name,url,method='GET',proof='',body){
 const id=await credentialId(name);const r=await fetch(url+'/api/v1/vault/'+id+'/credentials',{method,headers:{...(proof?{Authorization:'Bearer '+proof}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store',signal:AbortSignal.timeout(10000)});
 if(!r.ok){const e=Error(r.status===401?'رمز یا کد بازیابی نامعتبر است.':r.status===404?'سرویس بازیابی ابری در دسترس نیست.':r.status===409?'اطلاعات دفتر تغییر کرده است؛ دوباره وارد شوید.':r.status===429?'تعداد تلاش‌ها زیاد است؛ یک دقیقه دیگر تلاش کنید.':'سرویس بازیابی ابری پاسخ نداد ('+r.status+').');e.status=r.status;throw e}return r.json()
}
export async function remoteCredentialMaterial(name,url,descriptor,kind,secret){
 const keys=await credentialKeys(secret,descriptor[kind].salt,kind);
 const {record}=await credentialRequest(name,url,'GET',keys.proof);
 if(record?.generation!==descriptor.generation)throw Error('اطلاعات ورود تغییر کرده است؛ دوباره تلاش کنید.');
 return {record,material:await openCredentials(name,record,kind,secret,keys)}
}
export async function credentialSession(name,material,record){const v=await sessionFromMaterial(name,material);v.credentials=record;return v}

// An app password on this device does not replace the account recovery code.
export async function makeAppCredentials(name,password,material){
 validateNewPassword(password);
 const generation=crypto.randomUUID();
 return {v:1,generation,password:await wrap(name,generation,'password',password,material)};
}
