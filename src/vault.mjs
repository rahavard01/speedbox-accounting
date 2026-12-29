import {mergeSmsQueue} from './sms-queue.mjs';
import {emptyBook,validateBook} from './core.mjs';
const enc=new TextEncoder(),dec=new TextDecoder();
const MAX=700000;
const b64=bytes=>{let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s)};
const un64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
export const canonicalName=s=>String(s).trim().toLowerCase();
function vaultName(name){name=canonicalName(name);if(!/^[a-z0-9._-]{3,64}$/.test(name))throw Error('نام ورود باید ۳ تا ۶۴ کاراکتر انگلیسی باشد');return name}
const vaultSalt=name=>enc.encode('SpeedBox Accounting vault v1:'+name);
export async function deriveMaterial(name,password){
 name=vaultName(name);if(typeof password!=='string'||password.length<4||password.length>256)throw Error('عبارت عبور باید ۴ تا ۲۵۶ کاراکتر باشد');
 const master=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);
 return new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:vaultSalt(name),iterations:600000},master,512));
}
export async function sessionFromMaterial(name,bits){
 name=vaultName(name);if(!(bits instanceof Uint8Array)||![64,96].includes(bits.length))throw Error('کلید دفتر نامعتبر است');
 const key=await crypto.subtle.importKey('raw',bits.subarray(0,32),{name:'AES-GCM'},false,['encrypt','decrypt']);
 const legacyKey=bits.length===96?await crypto.subtle.importKey('raw',bits.subarray(64,96),{name:'AES-GCM'},false,['decrypt']):undefined;
 return {name,id:hex(await crypto.subtle.digest('SHA-256',vaultSalt(name))),key,token:hex(bits.subarray(32,64)),...(legacyKey?{legacyKey}:{})};
}
export async function derive(name,password){const bits=await deriveMaterial(name,password);try{return await sessionFromMaterial(name,bits)}finally{bits.fill(0)}}
export async function seal(v,book){validateBook(book);const iv=crypto.getRandomValues(new Uint8Array(12));const data=enc.encode(JSON.stringify(book));const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(v.id)},v.key,data);return {v:1,iv:b64(iv),ct:b64(new Uint8Array(ct))}}
export async function unseal(v,p){if(!p||p.v!==1||typeof p.iv!=='string'||typeof p.ct!=='string'||p.ct.length>30_000_000)throw Error('فایل رمزنگاری‌شده معتبر نیست');const params={name:'AES-GCM',iv:un64(p.iv),additionalData:enc.encode(v.id)},ct=un64(p.ct);for(const key of [v.key,v.legacyKey].filter(Boolean)){try{return validateBook(JSON.parse(dec.decode(await crypto.subtle.decrypt(params,key,ct))))}catch{}}throw Error('عبارت عبور اشتباه است یا داده آسیب دیده است')}
const stable=x=>Array.isArray(x)?'['+x.map(stable).join(',')+']':x!==null&&typeof x==='object'?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+stable(x[k])).join(',')+'}':JSON.stringify(x);
function mergeRows(a,b,kind){const out=new Map();for(const x of [...a,...b]){const old=out.get(x.id);if(!old){out.set(x.id,x);continue}if(stable(old)===stable(x))continue;if(kind!=='entries'&&kind!=='invoices'&&(old.editRevision||x.editRevision)){const av=old.editRevision||0,bv=x.editRevision||0;if(av!==bv){if(bv>av)out.set(x.id,x);continue}if(old.archived||x.archived){if(x.archived)out.set(x.id,x);continue}throw Error('تداخل ویرایش همزمان '+kind+': '+x.id)}if(kind==='reminders'){const original=y=>{const {done,modifiedAt,...rest}=y;return rest};if(stable(original(old))!==stable(original(x)))throw Error('تداخل اطلاعات یادآوری: '+x.id);const at=old.modifiedAt||'',bt=x.modifiedAt||'';if(bt>at||(bt===at&&stable(x)>stable(old)))out.set(x.id,x);continue}throw Error('تداخل داده '+kind+': '+x.id)}return [...out.values()].sort((a,b)=>a.id.localeCompare(b.id))}
export function mergeBooks(a,b){a=validateBook(a);b=validateBook(b);const result={version:1};for(const k of ['accounts','entries','contacts','reminders','products','invoices','budgets','obligations'])result[k]=mergeRows(a[k],b[k],k);const smsQueue=mergeSmsQueue(a.smsQueue,b.smsQueue,result.entries);if(smsQueue.length)result.smsQueue=smsQueue;return validateBook(result)}
export const equalBooks=(a,b)=>stable(mergeBooks(a,a))===stable(mergeBooks(b,b));
export function endpoint(raw){const s=String(raw||'').trim();if(!s)return '';const u=new URL(s);if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.pathname!=='/')throw Error('آدرس فضای ابری باید یک HTTPS origin معتبر باشد');return u.origin}
export async function request(v,method,body){if(!v.url)throw Error('فضای ابری تنظیم نشده است');const serialized=body===undefined?undefined:JSON.stringify(body);if(serialized&&serialized.length>MAX)throw Error('حجم دفتر از سقف مجاز همگام‌سازی بیشتر است');const headers={Authorization:'Bearer '+v.token};if(body!==undefined)headers['Content-Type']='application/json';const r=await fetch(v.url+'/api/v1/vault/'+v.id+(method==='POST'&&body?.record?'/register':''),{method,headers,body:serialized,cache:'no-store',signal:AbortSignal.timeout(15000)});if(!r.ok){const missing=r.status===404&&method==='GET'&&(await r.json().catch(()=>null))?.error==='vault missing';const e=new Error(r.status===401?'اطلاعات ورود ابری نامعتبر است':r.status===404?'دفتر ابری پیدا نشد':r.status===409?'نسخه ابری تغییر کرده است':r.status===403?'دسترسی به سرویس ابری مجاز نیست':r.status===429?'درخواست‌های زیادی ارسال شد؛ کمی بعد تلاش کنید':r.status===503?'فضای ابری یا ثبت‌نام موقتاً در دسترس نیست':'خطای فضای ابری ('+r.status+')');e.status=r.status;e.vaultMissing=missing;throw e}return r.json()}
export async function synchronize(v,local,transport=request){for(let i=0;i<4;i++){const remote=await transport(v,'GET');if(!Number.isSafeInteger(remote.revision)||remote.revision<1)throw Error('پاسخ فضای ابری نامعتبر است');const incoming=await unseal(v,remote.payload);const merged=mergeBooks(local,incoming);if(equalBooks(merged,incoming))return merged;try{await transport(v,'PUT',{revision:remote.revision,payload:await seal(v,merged)});return merged}catch(e){if(e.status!==409)throw e;local=merged}}throw Error('همگام‌سازی به دلیل تغییر همزمان متوقف شد؛ دوباره تلاش کنید')}
