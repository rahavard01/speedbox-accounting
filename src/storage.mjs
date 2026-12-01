import {emptyBook,validateBook} from './core.mjs';
import {derive,seal,unseal,mergeBooks,synchronize,request,endpoint} from './vault.mjs';
let dbPromise,session,current,tail=Promise.resolve(),timer,releaseLock,lastStatus={status:'local',detail:''};
function db(){return dbPromise??=new Promise((resolve,reject)=>{const r=indexedDB.open('speedbox-accounting',1);r.onupgradeneeded=()=>r.result.createObjectStore('state');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
async function read(key){const d=await db();return new Promise((resolve,reject)=>{const r=d.transaction('state').objectStore('state').get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
async function write(value){const d=await db();return new Promise((resolve,reject)=>{const t=d.transaction('state','readwrite');const s=t.objectStore('state');s.put(value,'vault');s.delete('book');t.oncomplete=()=>resolve();t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error)})}
export async function profile(){const x=await read('vault');return x?{name:x.name,url:x.url}:null}
function emit(status,detail=''){lastStatus={status,detail};window.dispatchEvent(new CustomEvent('sba-sync',{detail:lastStatus}))}
export function syncStatus(){return lastStatus}
function changed(){window.dispatchEvent(new Event('sba-book'))}
function serial(fn){const run=tail.then(fn,fn);tail=run.catch(()=>{});return run}
async function hold(){if(!navigator.locks)throw Error('این مرورگر از قفل امن دفتر پشتیبانی نمی‌کند؛ مرورگر را به‌روز کنید');return new Promise((resolve,reject)=>{navigator.locks.request('sba-exclusive',{ifAvailable:true},async lock=>{if(!lock){reject(Error('دفتر در پنجره دیگری باز است'));return}resolve();await new Promise(r=>releaseLock=r)}).catch(reject)})}
async function persist(book){const payload=await seal(session,book);await write({name:session.name,url:session.url,payload});current=book}
export async function unlock({name,password,url,setup}){if(session)throw Error('دفتر باز است');await hold();try{const local=await read('vault');const v=await derive(name,password);v.url=endpoint(url);if(local&&(local.name!==v.name||(local.url&&local.url!==v.url)))throw Error('نام دفتر و آدرس ابری باید با تنظیم اولیه یکسان باشند');let book=local?await unseal(v,local.payload):null;if(!book){const legacy=await read('book');if(legacy)book=validateBook(legacy);else book=emptyBook();}if(v.url&&(!local||!local.url)){try{const r=await request(v,'GET');book=mergeBooks(book,await unseal(v,r.payload))}catch(e){if(e.status!==404||!setup)throw e;await request(v,'POST',{payload:await seal(v,book)},setup)}}session=v;await persist(book);emit(v.url?'pending':'local');if(v.url){timer=setInterval(()=>sync(),30000);window.addEventListener('online',sync);document.addEventListener('visibilitychange',visible);void sync()}return current}catch(e){session=undefined;current=undefined;releaseLock?.();releaseLock=undefined;throw e}}
function visible(){if(document.visibilityState==='visible')void sync()}
export async function load(){if(!session||!current)throw Error('دفتر قفل است');return current}
export async function save(book){return serial(async()=>{if(!session)throw Error('دفتر قفل است');const next=mergeBooks(current,book);await persist(next);changed();if(session.url){emit('pending');void sync()}return current})}
let syncing=false;
export async function sync(){if(!session?.url||syncing)return;syncing=true;try{await serial(async()=>{if(!session?.url)return;emit('syncing');const next=await synchronize(session,current);await persist(next);changed();emit('synced')})}catch(e){emit('error',e.message||String(e))}finally{syncing=false}}
export async function encryptedBackup(){return serial(async()=>{if(!session)throw Error('دفتر قفل است');return JSON.stringify({format:'sba-encrypted-v1',name:session.name,payload:await seal(session,current)})})}
export async function importBackup(file){if(!session)throw Error('دفتر قفل است');if(file.format!=='sba-encrypted-v1'||file.name!==session.name)throw Error('نسخه پشتیبان متعلق به این دفتر نیست');return save(await unseal(session,file.payload))}
export function lock(){clearInterval(timer);window.removeEventListener('online',sync);document.removeEventListener('visibilitychange',visible);return serial(async()=>{session=undefined;current=undefined;releaseLock?.();releaseLock=undefined})}
