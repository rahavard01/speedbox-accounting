import {securityPreferences,resumeAllowed,markDeviceActivity,clearDeviceActivity} from './security.mjs';
import {seedDefaultAccounts} from './account-presets.mjs';
import {smsEntryId,mergeSmsQueue} from './sms-queue.mjs';
import {cleanCandidate} from './bank-sms.mjs';
import {backupPreferences,backupDue} from './backup-prefs.mjs';
import {syncErrorText} from './sync-errors.mjs';
import {makeAttachment,sealAttachment,unsealAttachment,attachmentRefs,attachmentRequest,MAX_BACKUP} from './attachments.mjs';
import {emptyBook,validateBook} from './core.mjs';
import {derive,deriveMaterial,canonicalName,seal,unseal,mergeBooks,synchronize,request,endpoint} from './vault.mjs';
import {makeCredentials,openCredentials,rotateMaterial,credentialRequest,remoteCredentialMaterial,credentialSession,validateNewPassword} from './credentials.mjs';
let locking=false,opening=false,backupTimer,backupRunning=false,backupAttempt=0,backupFailure='';
let dbPromise,session,current,tail=Promise.resolve(),timer,flushTimer,releaseLock,lastStatus={status:'local',detail:''};
function db(){return dbPromise??=new Promise((resolve,reject)=>{const r=indexedDB.open('speedbox-accounting',1);r.onupgradeneeded=()=>r.result.createObjectStore('state');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
async function read(key){const d=await db();return new Promise((resolve,reject)=>{const r=d.transaction('state').objectStore('state').get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
async function putFile(key,value){const d=await db();return new Promise((resolve,reject)=>{const t=d.transaction('state','readwrite');t.objectStore('state').put(value,key);t.oncomplete=resolve;t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error)})}
async function deleteFile(key){const d=await db();return new Promise((resolve,reject)=>{const t=d.transaction('state','readwrite');t.objectStore('state').delete(key);t.oncomplete=resolve;t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error)})}
const attachmentKey=(v,id)=>'attachment:'+v.name+':'+id;
async function write(value,files=[]){const d=await db();const directory=(await read('directory'))||[];const next=[...directory.filter(p=>p.name!==value.name),{name:value.name,url:value.url}].sort((a,b)=>a.name.localeCompare(b.name));return new Promise((resolve,reject)=>{const t=d.transaction('state','readwrite');const s=t.objectStore('state');s.put(value,'vault:'+value.name);for(const file of files)s.put(file.row,file.key);s.put(next,'directory');s.put(value.name,'lastProfile');s.delete('book');s.delete('vault');t.oncomplete=()=>resolve();t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error)})}
async function removeLegacyQuickUnlocks(){const d=await db();await new Promise((resolve,reject)=>{const tx=d.transaction('state','readwrite'),store=tx.objectStore('state'),r=store.openCursor(IDBKeyRange.bound('quick-unlock:','quick-unlock:~'));r.onsuccess=()=>{const c=r.result;if(!c)return;c.delete();c.continue()};tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)})}
export async function profile(){await removeLegacyQuickUnlocks();const list=(await read('directory'))||[];const legacy=await read('vault');if(legacy&&!list.some(p=>p.name===legacy.name))list.push({name:legacy.name,url:legacy.url});const last=(await read('lastProfile'))||legacy?.name;return {list,last:list.find(p=>p.name===last)||list[0]||null}}
let lastAttempt=0,lastSuccess=0,pendingSince=0;
function emit(status,detail=''){lastStatus={status,detail,lastSuccess};window.dispatchEvent(new CustomEvent('sba-sync',{detail:lastStatus}))}
export function syncStatus(){return lastStatus}
function changed(){window.dispatchEvent(new Event('sba-book'))}
function serial(fn){const run=tail.then(fn,fn);tail=run.catch(()=>{});return run}
async function hold(){if(!navigator.locks)throw Error('این مرورگر از قفل امن دفتر پشتیبانی نمی‌کند؛ مرورگر را به‌روز کنید');return new Promise((resolve,reject)=>{navigator.locks.request('sba-exclusive',{ifAvailable:true},async lock=>{if(!lock){reject(Error('دفتر در پنجره دیگری باز است'));return}resolve();await new Promise(r=>releaseLock=r)}).catch(reject)})}
async function cleanDrafts(v,book){const prefix='attachment:'+v.name+':',keep=new Set(attachmentRefs(book).map(a=>prefix+a.id)),d=await db();await new Promise((resolve,reject)=>{const tx=d.transaction('state','readwrite'),store=tx.objectStore('state'),r=store.openCursor(IDBKeyRange.bound(prefix,prefix+'~'));r.onsuccess=()=>{const c=r.result;if(!c)return;if(!keep.has(c.key)&&!c.value.uploaded)c.delete();c.continue()};tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)})}
async function persist(book){const payload=await seal(session,book);await write({name:session.name,url:session.url,payload,...(session.credentials?{credentials:session.credentials}:{})});current=book}
async function openVault(getSession,url,verification,mode='login'){if(session||opening||locking)throw Error('دفتر در حال باز یا بسته شدن است');opening=true;let held=false;try{await hold();held=true;const v=await getSession();const old=await read('vault');const local=(await read('vault:'+v.name))||(old?.name===v.name?old:null);v.url=endpoint(url);if(mode==='register'&&local)throw Error('این نام کاربری روی دستگاه وجود دارد؛ از بخش ورود استفاده کنید');if(mode==='login'&&!local&&!v.url)throw Error('حساب محلی پیدا نشد؛ برای ساخت حساب جدید اقدام کنید');if(local&&(local.name!==v.name||(local.url&&local.url!==v.url)))throw Error('نام دفتر و آدرس ابری باید با تنظیم اولیه یکسان باشند');let book=local?await unseal(v,local.payload):null;if(!book){const legacy=await read('book');if(legacy&&!(await read('directory'))?.length&&!old)book=validateBook(legacy);else book=emptyBook();}if(v.url&&(!local||!local.url)){try{const r=await request(v,'GET');if(mode==='register')throw Error('این حساب از قبل وجود دارد؛ وارد شوید');book=mergeBooks(book,await unseal(v,r.payload))}catch(e){if(e.status!==404||!verification||mode!=='register')throw e;await request(v,'POST',{payload:await seal(v,book)},verification)}}book=validateBook(seedDefaultAccounts(book));session=v;lastAttempt=0;lastSuccess=0;pendingSince=0;await persist(book);await cleanDrafts(v,book);backupAttempt=0;backupFailure='';backupTimer=setInterval(()=>void autoBackup(),60000);document.addEventListener('visibilitychange',backupVisible);void autoBackup();emit(v.url?'pending':'local');if(v.url){timer=setInterval(()=>autoSync(),300000);window.addEventListener('online',online);document.addEventListener('visibilitychange',visible);void sync()}return current}catch(e){session=undefined;current=undefined;if(held){releaseLock?.();releaseLock=undefined}throw e}finally{opening=false}}
async function localVault(name){const old=await read('vault');return (await read('vault:'+name))||(old?.name===name?old:null)}
async function descriptor(name,url){if(!url||navigator.onLine===false)return null;try{return await credentialRequest(name,url)}catch(e){if(e.status===404||e.status>=500||!e.status)return null;throw e}}
async function resolveLogin(name,password,url,mode){
 name=canonicalName(name);url=endpoint(url);const local=await localVault(name);
 if(mode==='register')return derive(name,password);
 const remote=await descriptor(name,url);
 if(remote?.credentials){const {record,material}=await remoteCredentialMaterial(name,url,remote.credentials,'password',password);try{return await credentialSession(name,material,record)}finally{material.fill(0)}}
 if(local?.credentials){const material=await openCredentials(name,local.credentials,'password',password);try{return await credentialSession(name,material,local.credentials)}finally{material.fill(0)}}
 return derive(name,password)
}
const resumeKey=name=>'device-session-v2:'+name;
const tokenAad=(name,id,url,generation)=>new TextEncoder().encode(JSON.stringify(['moneybox-device-session-v2',name,id,url,generation]));
async function revokeDeviceSession(name){if(!name)return;clearDeviceActivity(name);await deleteFile(resumeKey(name))}
export async function refreshDeviceSession(){return serial(async()=>{
 const v=session;if(!v||locking)throw Error('دفتر قفل است');
 clearDeviceActivity(v.name);
 if(securityPreferences(v.name).delay===0){await deleteFile(resumeKey(v.name));return}
 try{const deviceKey=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']),iv=crypto.getRandomValues(new Uint8Array(12)),generation=v.credentials?.generation||null;
 const token=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:tokenAad(v.name,v.id,v.url,generation)},deviceKey,new TextEncoder().encode(v.token));
 if(session!==v||locking)throw Error('دفتر قفل است');
 await putFile(resumeKey(v.name),{v:2,name:v.name,id:v.id,url:v.url,generation,key:v.key,legacyKey:v.legacyKey,deviceKey,iv,token});
 if(session!==v||locking){await revokeDeviceSession(v.name);return}
 markDeviceActivity(v.name);
 }catch(e){await revokeDeviceSession(v.name).catch(()=>{});throw e}
})}
export async function unlock({name,password,url,verification,mode='login'}){const book=await openVault(()=>resolveLogin(name,password,url,mode),url,verification,mode);await refreshDeviceSession().catch(()=>{try{clearDeviceActivity(session?.name)}catch{}});return book}
export async function resumeDeviceSession(name,url){
 name=canonicalName(name);url=endpoint(url);const row=await read(resumeKey(name));if(!row)return false;
 if(!resumeAllowed(name)){await revokeDeviceSession(name);return false}
 try{await openVault(async()=>{
  if(!resumeAllowed(name)||row.v!==2||row.name!==name||row.url!==url||!row.key||!row.deviceKey)throw Error('نشست دستگاه معتبر نیست');
  const local=await localVault(name);if(!local||local.url!==url||(local.credentials?.generation||null)!==row.generation)throw Error('نشست دستگاه تغییر کرده است');
  const token=new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:row.iv,additionalData:tokenAad(name,row.id,url,row.generation)},row.deviceKey,row.token));
  const v={name,id:row.id,url,key:row.key,legacyKey:row.legacyKey,token,credentials:local.credentials};
  if(url&&navigator.onLine!==false){try{const remote=await credentialRequest(name,url);if((remote.credentials?.generation||null)!==row.generation)throw Error('رمز دفتر تغییر کرده است');await request(v,'GET')}catch(e){if(e.status||!(e instanceof TypeError||e.name==='TimeoutError'||e.name==='AbortError'))throw e}}
  if(!resumeAllowed(name))throw Error('مهلت نشست پایان یافته است');return v;
 },url,'','login');markDeviceActivity(name);return true}catch(e){if(e.message!=='دفتر در پنجره دیگری باز است')await revokeDeviceSession(name).catch(()=>{});return false}
}
export async function recoveryStatus(){if(!session||locking)throw Error('دفتر قفل است');return {enabled:!!session.credentials,cloud:!!session.url}}
async function commitCredentialRotation(v,local,oldMaterial,newPassword,newCode){
 validateNewPassword(newPassword);await revokeDeviceSession(v.name);
 const material=rotateMaterial(oldMaterial);let next;
 try{
  const record=await makeCredentials(v.name,newPassword,newCode,material);next=await credentialSession(v.name,material,record);next.url=v.url;
  let book=await unseal(v,local.payload),revision;
  if(v.url){
   const remote=await request(v,'GET');revision=remote.revision;book=mergeBooks(book,await unseal(v,remote.payload));
   for(const a of attachmentRefs(book)){const row=await getAttachment(v,a);const bytes=await unsealAttachment(v,a,row.payload);bytes.fill(0)}
   await uploadAttachments(v,book)
  }
  const payload=await seal(next,book);
  if(v.url){
   try{await credentialRequest(v.name,v.url,'PUT',v.token,{expectedGeneration:v.credentials?.generation||null,expectedRevision:revision,record,newToken:next.token,payload})}
   catch(e){if(e.status&&e.status<500)throw e;const check=await credentialRequest(v.name,v.url).catch(()=>null);if(check?.credentials?.generation!==record.generation)throw Error('نتیجه تغییر رمز ابری مشخص نیست؛ اینترنت را بررسی کنید و پیش از تلاش مجدد با رمز جدید وارد شوید.')}
  }
  try{await write({name:v.name,url:v.url,payload,credentials:record})}
  catch(e){if(v.url){if(session===v){session=next;current=book;changed()}throw Error('رمز فضای ابری تغییر کرد اما ذخیره محلی انجام نشد؛ با رمز جدید وارد شوید و داده‌های دستگاه را حذف نکنید.')}throw e}
  if(session===v){session=next;current=book;changed()}
  return true
 }finally{material.fill(0)}
}
// Read-only preflight; the final rotation independently verifies the same credential again.
export async function verifyRecoveryCredential({mode,name,url,secret,file}){
 if(mode!=='recover'){
  if(!session||locking)throw Error('دفتر قفل است');const v=session;
  return serial(async()=>{if(session!==v||locking)throw Error('دفتر قفل است');const local=await localVault(v.name);if(!local)throw Error('اطلاعات حساب در دسترس نیست');let material;
   try{material=v.credentials?await openCredentials(v.name,v.credentials,'password',secret):await deriveMaterial(v.name,secret);const check=await credentialSession(v.name,material,v.credentials);if(check.token!==v.token)throw Error('رمز فعلی اشتباه است.');await unseal(check,local.payload);if(v.url){check.url=v.url;await request(check,'GET')}if(session!==v||locking)throw Error('دفتر قفل است');return true}finally{material?.fill(0)}
  })
 }
 if(session||opening||locking)throw Error('ابتدا از حساب خارج شوید');opening=true;let held=false,material;
 try{await hold();held=true;name=canonicalName(name);url=endpoint(url);
  if(file){if(file.name!==name||!file.credentials)throw Error('این فایل کد بازیابی ندارد');if(await localVault(name)||await read('book'))throw Error('حساب موجود است؛ از تنظیمات بازیابی کنید.');material=await openCredentials(name,file.credentials,'recovery',secret);await unseal(await credentialSession(name,material,file.credentials),file.payload);return true}
  const local=await localVault(name);if(local&&local.url!==url)throw Error('نوع حساب با اطلاعات قبلی یکسان نیست');
  if(url){const d=await credentialRequest(name,url);if(!d.credentials)throw Error('کد بازیابی قبلاً فعال نشده است');const r=await remoteCredentialMaterial(name,url,d.credentials,'recovery',secret);material=r.material;const check=await credentialSession(name,material,r.record);check.url=url;await unseal(check,(await request(check,'GET')).payload);if(local)await unseal(check,local.payload)}
  else{if(!local?.credentials)throw Error('کد بازیابی قبلاً فعال نشده است');material=await openCredentials(name,local.credentials,'recovery',secret);await unseal(await credentialSession(name,material,local.credentials),local.payload)}
  return true
 }finally{material?.fill(0);if(held){releaseLock?.();releaseLock=undefined}opening=false}
}
export async function changePassword({currentPassword,newPassword,newCode}){
 if(!session||locking)throw Error('دفتر قفل است');const v=session;
 return serial(async()=>{if(session!==v||locking)throw Error('دفتر قفل است');const local=await localVault(v.name);if(!local)throw Error('دفتر محلی در دسترس نیست');
 const old=v.credentials?await openCredentials(v.name,v.credentials,'password',currentPassword):await deriveMaterial(v.name,currentPassword);
 try{const verified=await credentialSession(v.name,old,v.credentials);if(verified.token!==v.token)throw Error('رمز فعلی نامعتبر است');await unseal(verified,local.payload);if(locking)throw Error('دفتر قفل است');return await commitCredentialRotation(v,local,old,newPassword,newCode)}finally{old.fill(0)}
 })
}
export async function recoverPassword({name,url,code,newPassword,newCode}){
 if(session||opening||locking)throw Error('ابتدا دفتر را قفل کنید');opening=true;let held=false,material;
 try{await hold();held=true;name=canonicalName(name);url=endpoint(url);let local=await localVault(name),record;
 if(local&&local.url!==url)throw Error('نوع حساب با دفتر قبلی یکسان نیست');
 if(url){const d=await credentialRequest(name,url);if(!d.credentials)throw Error('کد بازیابی قبلاً برای این حساب فعال نشده است');({record,material}=await remoteCredentialMaterial(name,url,d.credentials,'recovery',code))}
 else{record=local?.credentials;if(!record)throw Error('کد بازیابی قبلاً برای این حساب فعال نشده است');material=await openCredentials(name,record,'recovery',code)}
 const v=await credentialSession(name,material,record);v.url=url;
 if(url){const remote=await request(v,'GET');await unseal(v,remote.payload);if(!local)local={payload:remote.payload}}
 if(!local)throw Error('دفتر محلی پیدا نشد');await unseal(v,local.payload);
 return await commitCredentialRotation(v,local,material,newPassword,newCode)
 }finally{material?.fill(0);if(held){releaseLock?.();releaseLock=undefined}opening=false}
}
export async function restoreLocalBackupFile({file,password,code,newPassword,newCode}){
 if(session||opening||locking)throw Error('ابتدا از حساب خارج شوید');opening=true;let held=false,material,nextMaterial;
 try{await hold();held=true;if(!file||file.format!=='sba-encrypted-v1'||typeof file.name!=='string')throw Error('فایل پشتیبان نامعتبر است');
 const name=canonicalName(file.name);if(name!==file.name||!/^[a-z0-9._-]{3,64}$/.test(name))throw Error('نام دفتر نامعتبر است');
 if(await localVault(name)||((await read('directory'))||[]).some(p=>p.name===name)||await read('book'))throw Error('دفتر یا داده محلی موجود است؛ برای ادغام نسخه پشتیبان از داخل دفتر استفاده کنید.');
 let record=file.credentials;
 if(code){if(!record)throw Error('این نسخه پشتیبان کد بازیابی ندارد');material=await openCredentials(name,record,'recovery',code)}
 else material=record?await openCredentials(name,record,'password',password):await deriveMaterial(name,password);
 const v=await credentialSession(name,material,record),book=await unseal(v,file.payload),files=[];
 for(const a of attachmentRefs(book)){const payload=file.files?.[a.id];if(!payload)throw Error('نسخه پشتیبان فاقد پیوست است');const data=await unsealAttachment(v,a,payload);data.fill(0);files.push({key:attachmentKey(v,a.id),row:{payload,uploaded:false}})}
 let payload=file.payload;if(code){nextMaterial=rotateMaterial(material);record=await makeCredentials(name,newPassword,newCode,nextMaterial);payload=await seal(await credentialSession(name,nextMaterial,record),book)}
 await write({name,url:'',payload,...(record?{credentials:record}:{})},files);return name
 }finally{material?.fill(0);nextMaterial?.fill(0);if(held){releaseLock?.();releaseLock=undefined}opening=false}
}
export async function signOut(){await lock()}
function autoSync(){if(!session?.url||navigator.onLine===false)return;if(pendingSince&&Date.now()-pendingSince>=60000||Date.now()-lastAttempt>=300000)void sync()}
function visible(){if(document.visibilityState==='visible')autoSync()}
function online(){if(pendingSince||Date.now()-lastAttempt>=300000||lastStatus.status==='error')void sync()}
function schedule(){if(!pendingSince)pendingSince=Date.now();if(!flushTimer)flushTimer=setTimeout(()=>{flushTimer=undefined;if(navigator.onLine!==false)void sync()},60000)}
export async function load(){if(locking||!session||!current)throw Error('دفتر قفل است');return current}
export async function stageAttachment(name,data){return serial(async()=>{if(!session)throw Error('دفتر قفل است');const a=await makeAttachment(name,data);await putFile(attachmentKey(session,a.id),{payload:await sealAttachment(session,a,new Uint8Array(data)),uploaded:false});return a})}
export async function discardAttachment(id){return serial(async()=>{if(!session||!current||attachmentRefs(current).some(a=>a.id===id))return;const key=attachmentKey(session,id),row=await read(key);if(row&&!row.uploaded)await deleteFile(key)})}
async function getAttachment(v,a){const key=attachmentKey(v,a.id);let row=await read(key);if(!row){if(!v.url)throw Error('فایل پیوست روی این دستگاه موجود نیست');const r=await attachmentRequest(v,'GET',a.id);await unsealAttachment(v,a,r.payload);row={payload:r.payload,uploaded:true};await putFile(key,row)}return row}
export async function readAttachment(a){return serial(async()=>{if(!session)throw Error('دفتر قفل است');const row=await getAttachment(session,a);return unsealAttachment(session,a,row.payload)})}
async function uploadAttachments(v,book){for(const a of attachmentRefs(book)){const key=attachmentKey(v,a.id),row=await read(key);if(!row||row.uploaded)continue;await unsealAttachment(v,a,row.payload);try{await attachmentRequest(v,'PUT',a.id,row.payload)}catch(e){if(e.status!==409)throw e;const remote=await attachmentRequest(v,'GET',a.id);await unsealAttachment(v,a,remote.payload)}await putFile(key,{payload:row.payload,uploaded:true})}}
async function saveInside(book){if(!session)throw Error('دفتر قفل است');const next=mergeBooks(current,book);const known=new Set(attachmentRefs(current).map(a=>a.id));for(const a of attachmentRefs(next))if(!known.has(a.id)&&!await read(attachmentKey(session,a.id)))throw Error('فایل پیوست پیش از ثبت ذخیره نشده است');await persist(next);changed();if(session.url){emit('pending');schedule()}return current}
async function cloudSmsReview(id,book){
 const v=session;
 if(!v?.url||navigator.onLine===false)throw Error('برای بررسی تراکنش در حساب ابری، اتصال اینترنت لازم است.');
 await migrateCloudSms();
 for(let i=0;i<4;i++){
  const remote=await request(v,'GET');
  if(!Number.isSafeInteger(remote.revision)||remote.revision<1)throw Error('پاسخ فضای ابری نامعتبر است');
  const latest=mergeBooks(current,await unseal(v,remote.payload)),a=(latest.smsQueue||[]).find(x=>x.id===id&&!x.done);
  if(!a){await persist(latest);changed();throw Error('این پیامک قبلاً در دستگاه دیگری بررسی شده است.')}
  let next=latest;
  if(book){
   if(!book.entries.some(e=>e.id===a.entryId))throw Error('سند تراکنش پیامک نامعتبر است');
   next=mergeBooks(latest,book)
  }
  next=validateBook({...next,smsQueue:mergeSmsQueue(next.smsQueue,[{id,done:true}],next.entries)});
  const known=new Set(attachmentRefs(current).map(a=>a.id));
  for(const a of attachmentRefs(next))if(!known.has(a.id)&&!await read(attachmentKey(v,a.id))){
   // An existing remote attachment may not yet be downloaded; getAttachment verifies it when needed.
   if(!attachmentRefs(latest).some(x=>x.id===a.id))throw Error('فایل پیوست پیش از ثبت ذخیره نشده است')
  }
  await uploadAttachments(v,next);
  try{await request(v,'PUT',{revision:remote.revision,payload:await seal(v,next)})}
  catch(e){if(e.status===409)continue;throw e}
  await persist(next);changed();lastSuccess=Date.now();pendingSince=0;emit('synced');return current
 }
 throw Error('صف پیامک همزمان تغییر کرده است؛ دوباره تلاش کنید.');
}
export async function save(book,smsId){if(locking)throw Error('دفتر قفل است');return serial(async()=>{
 if(smsId){if(!session)throw Error('دفتر قفل است');if(session.url)return cloudSmsReview(smsId,book);const a=(await smsState(session)).pending.find(x=>x.id===smsId);if(!a||current.entries.some(e=>e.id===a.entryId)||!book.entries.some(e=>e.id===a.entryId))throw Error('این پیامک قبلاً بررسی شده است')}
 return saveInside(book)
})}
let syncing=false;
export async function sync(){if(locking||!session?.url||syncing)return;syncing=true;clearTimeout(flushTimer);flushTimer=undefined;lastAttempt=Date.now();try{await serial(async()=>{if(!session?.url)return;emit('syncing');if(session.credentials){const d=await credentialRequest(session.name,session.url);if(d.credentials?.generation!==session.credentials.generation)throw Error('رمز دفتر تغییر کرده است؛ دوباره وارد شوید.')}await uploadAttachments(session,current);const next=await synchronize(session,current);await persist(next);changed();lastSuccess=Date.now();pendingSince=0;emit('synced')})}catch(e){emit('error',syncErrorText(e))}finally{syncing=false}}
async function buildBackup(){if(!session||!current)throw Error('دفتر قفل است');const files={};for(const a of attachmentRefs(current)){const row=await getAttachment(session,a);const data=await unsealAttachment(session,a,row.payload);data.fill(0);files[a.id]=row.payload}const out=JSON.stringify({format:'sba-encrypted-v1',name:session.name,payload:await seal(session,current),files,...(session.credentials?{credentials:session.credentials}:{})});if(out.length>MAX_BACKUP)throw Error('حجم نسخه پشتیبان بیش از سقف مجاز است');return out}
export async function encryptedBackup(){return serial(buildBackup)}
const backupPrefix=name=>'backup:'+name+':';
const backupIndex=name=>'backup-index:'+name;
async function backupRows(name){
 const cached=await read(backupIndex(name));if(Array.isArray(cached))return cached;
 const d=await db(),prefix=backupPrefix(name);return new Promise((resolve,reject)=>{const tx=d.transaction('state'),r=tx.objectStore('state').openCursor(IDBKeyRange.bound(prefix,prefix+'~')),rows=[];r.onsuccess=()=>{const c=r.result;if(!c)return;rows.push({id:String(c.key).slice(prefix.length),created:c.value.created,size:c.value.size});c.continue()};tx.oncomplete=()=>resolve(rows.sort((a,b)=>b.created-a.created||b.id.localeCompare(a.id)));tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)})
}
function notifyBackup(){window.dispatchEvent(new Event('moneybox-backup'))}
export async function backupStatus(){if(!session||locking)throw Error('دفتر قفل است');return {rows:await backupRows(session.name),error:backupFailure,running:backupRunning}}
export async function createLocalBackup(force=true){if(!session||locking||backupRunning)return false;const v=session;backupRunning=true;backupAttempt=Date.now();notifyBackup();try{return await serial(async()=>{if(session!==v||locking)return false;const prefs=backupPreferences(v.name),rows=await backupRows(v.name);if(!force&&(!prefs.enabled||!backupDue(rows[0]?.created,prefs.interval)))return false;const data=await buildBackup(),created=Date.now(),id=created+'-'+crypto.randomUUID(),prefix=backupPrefix(v.name),d=await db();await new Promise((resolve,reject)=>{const tx=d.transaction('state','readwrite'),store=tx.objectStore('state');const size=new TextEncoder().encode(data).length;store.put({created,size,data},prefix+id);store.put([{id,created,size},...rows.slice(0,prefs.retention-1)],backupIndex(v.name));for(const row of rows.slice(prefs.retention-1))store.delete(prefix+row.id);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)});backupFailure='';return true})}catch(e){backupFailure=e?.message||'پشتیبان‌گیری انجام نشد';if(force)throw e;return false}finally{backupRunning=false;notifyBackup()}}
async function autoBackup(){if(!session||locking||backupRunning||document.visibilityState==='hidden'||Date.now()-backupAttempt<60000)return;const prefs=backupPreferences(session.name);if(!prefs.enabled)return;try{const rows=await backupRows(session.name);if(backupDue(rows[0]?.created,prefs.interval))await createLocalBackup(false)}catch(e){backupFailure=e?.message||'پشتیبان‌گیری انجام نشد';notifyBackup()}}
function backupVisible(){if(document.visibilityState==='visible')void autoBackup()}
export async function readLocalBackup(id){return serial(async()=>{if(!session||locking||typeof id!=='string'||!/^\d+-[a-f0-9-]{36}$/.test(id))throw Error('نسخه پشتیبان نامعتبر است');const row=await read(backupPrefix(session.name)+id);if(!row)throw Error('نسخه پشتیبان پیدا نشد');if(!session.credentials)return row.data;const file=JSON.parse(row.data);if(file.name!==session.name)throw Error('نسخه پشتیبان نامعتبر است');return JSON.stringify({...file,credentials:session.credentials})})}
export async function deleteLocalBackup(id){return serial(async()=>{if(!session||locking||typeof id!=='string'||!/^\d+-[a-f0-9-]{36}$/.test(id))throw Error('نسخه پشتیبان نامعتبر است');const name=session.name,rows=await backupRows(name),d=await db();await new Promise((resolve,reject)=>{const tx=d.transaction('state','readwrite'),store=tx.objectStore('state');store.delete(backupPrefix(name)+id);store.put(rows.filter(row=>row.id!==id),backupIndex(name));tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)});notifyBackup()})}

export async function importBackup(file){return serial(async()=>{if(!session)throw Error('دفتر قفل است');if(file.format!=='sba-encrypted-v1'||file.name!==session.name)throw Error('نسخه پشتیبان متعلق به این دفتر نیست');const book=await unseal(session,file.payload);const refs=attachmentRefs(book);for(const a of refs){const payload=file.files?.[a.id];if(payload)await unsealAttachment(session,a,payload);else{const local=await read(attachmentKey(session,a.id));if(!local)throw Error('نسخه پشتیبان فاقد پیوست است');await unsealAttachment(session,a,local.payload)}}for(const a of refs){const payload=file.files?.[a.id],key=attachmentKey(session,a.id);if(payload&&!await read(key))await putFile(key,{payload,uploaded:false})}return saveInside(book)})}
export function lock(){const name=session?.name;clearDeviceActivity(name);locking=true;clearInterval(backupTimer);document.removeEventListener('visibilitychange',backupVisible);clearInterval(timer);clearTimeout(flushTimer);flushTimer=undefined;window.removeEventListener('online',online);document.removeEventListener('visibilitychange',visible);return serial(async()=>{clearInterval(timer);clearTimeout(flushTimer);flushTimer=undefined;session=undefined;current=undefined;try{if(name)await deleteFile(resumeKey(name))}finally{releaseLock?.();releaseLock=undefined;locking=false}})}

// Separate encrypted device-only inbox; never included in book, sync, or backups.
const smsEnc=new TextEncoder(),smsDec=new TextDecoder();
const smsB64=b=>btoa(String.fromCharCode(...new Uint8Array(b)));
const smsUn64=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
const smsKey=v=>'sms-inbox:'+v.name;
const smsAad=v=>smsEnc.encode('moneybox-local-sms-v1:'+v.id);
async function smsState(v){const row=await read(smsKey(v));if(!row)return {pending:[],seen:[]};for(const key of [v.key,v.legacyKey].filter(Boolean)){try{const x=JSON.parse(smsDec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:smsUn64(row.iv),additionalData:smsAad(v)},key,smsUn64(row.ct))));if(Array.isArray(x.pending)&&Array.isArray(x.seen))return x}catch{}}throw Error('صف محلی پیامک قابل باز شدن نیست')}
async function writeSmsState(v,x){const iv=crypto.getRandomValues(new Uint8Array(12)),ct=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:smsAad(v)},v.key,smsEnc.encode(JSON.stringify(x)));let b='';const bytes=new Uint8Array(ct);for(let i=0;i<bytes.length;i+=8192)b+=String.fromCharCode(...bytes.subarray(i,i+8192));await putFile(smsKey(v),{iv:smsB64(iv),ct:btoa(b)});window.dispatchEvent(new Event('moneybox-sms'))}
async function migrateCloudSms(){
 if(!session.url||!await read(smsKey(session)))return;
 const x=await smsState(session),pending=new Map(x.pending.map(a=>[a.id,a])),entries=new Set(current.entries.map(e=>e.id)),rows=[];
 for(const id of new Set([...x.seen,...pending.keys()])){
  const a=pending.get(id);rows.push(a&&!entries.has(a.entryId)?{...cleanCandidate(a),entryId:smsEntryId(id)}:{id,done:true})
 }
 if(rows.length)await saveInside({...current,smsQueue:mergeSmsQueue(current.smsQueue,rows,current.entries)});
 await deleteFile(smsKey(session))
}
async function cloudSmsAdd(candidates,details){
 await migrateCloudSms();
 const queue=current.smsQueue||[],seen=new Set(queue.map(a=>a.id)),accepted=[],add=[];let duplicates=0,deferred=0,pending=queue.filter(a=>!a.done).length;
 // The encrypted cloud snapshot is bounded; never discard history silently.
 let estimated=new TextEncoder().encode(JSON.stringify(current)).length;
 for(const raw of candidates){const a=cleanCandidate(raw);if(seen.has(a.id)){accepted.push(a.id);duplicates++;continue}
  if(Array.isArray(raw.legacyIds)&&raw.legacyIds.some(id=>seen.has(id))){const done={id:a.id,done:true};if(estimated+90<=450000){add.push(done);seen.add(a.id);estimated+=90;accepted.push(a.id);duplicates++}else deferred++;continue}
  const row={...a,entryId:smsEntryId(a.id)},cost=new TextEncoder().encode(JSON.stringify(row)).length+1;
  if(pending>=3000||seen.size>=100000||estimated+cost>450000){deferred++;continue}
  estimated+=cost;seen.add(a.id);accepted.push(a.id);add.push(row);pending++;
 }
 if(add.length)await saveInside({...current,smsQueue:mergeSmsQueue(queue,add,current.entries)});
 return details?{accepted,added:add.filter(a=>!a.done).length,duplicates,deferred,historyFull:seen.size>=100000||estimated>449500}:accepted
}
export async function smsInbox(owner){return serial(async()=>{if(!session||locking||session.name!==owner)throw Error('برنامه قفل است');if(session.url){await migrateCloudSms();return (current.smsQueue||[]).filter(a=>!a.done).sort((a,b)=>b.receivedAt-a.receivedAt)}const x=await smsState(session);const pending=x.pending.filter(a=>!current.entries.some(e=>e.id===a.entryId));if(pending.length!==x.pending.length)await writeSmsState(session,{...x,pending});return pending})}
export async function addSmsCandidates(owner,candidates,{details=false}={}){return serial(async()=>{
 if(!session||locking||session.name!==owner)throw Error('برنامه قفل است');
 if(session.url)return cloudSmsAdd(candidates,details);
 const v=session,x=await smsState(v),accepted=[],seen=new Set(x.seen),pendingIds=new Set(x.pending.map(p=>p.id));let added=0,duplicates=0,deferred=0;
 for(const raw of candidates){const a=cleanCandidate(raw);
  if(seen.has(a.id)||pendingIds.has(a.id)){accepted.push(a.id);duplicates++;continue}
  if(Array.isArray(raw.legacyIds)&&raw.legacyIds.some(id=>seen.has(id))&&seen.size<100000){seen.add(a.id);accepted.push(a.id);duplicates++;continue}
  // Preserve fingerprints of previously imported or dismissed files; never evict silently.
  const limit=a.source==='ios'?3000:300;
  if(x.pending.length>=limit||seen.size>=100000){deferred++;continue}
  x.pending.push({...a,entryId:smsEntryId(a.id)});seen.add(a.id);pendingIds.add(a.id);accepted.push(a.id);added++;
 }
 if(added||seen.size!==x.seen.length){x.seen=Array.from(seen);await writeSmsState(v,x)}
 return details?{accepted,added,duplicates,deferred,historyFull:seen.size>=100000}:accepted
})}
export async function removeSmsCandidate(owner,id){return serial(async()=>{if(!session||locking||session.name!==owner)throw Error('برنامه قفل است');if(session.url){await migrateCloudSms();if((current.smsQueue||[]).some(a=>a.id===id&&!a.done))await cloudSmsReview(id);return}const v=session,x=await smsState(v);x.pending=x.pending.filter(a=>a.id!==id);await writeSmsState(v,x)})}

 // Dismiss only the rows visible at confirmation. Preserve fingerprints and never remove posted entries.
export async function removeSmsCandidates(owner,ids){return serial(async()=>{
 if(!session||locking||session.name!==owner)throw Error('برنامه قفل است');
 const selected=new Set(ids);
 if(!selected.size)return;
 const v=session;
 if(!v.url){const x=await smsState(v);const pending=x.pending.filter(a=>!selected.has(a.id));if(pending.length!==x.pending.length)await writeSmsState(v,{...x,pending});return}
 if(navigator.onLine===false)throw Error('برای حذف تراکنش‌ها در حساب ابری، اتصال اینترنت لازم است.');
 await migrateCloudSms();
 for(let i=0;i<4;i++){
  const remote=await request(v,'GET');
  if(!Number.isSafeInteger(remote.revision)||remote.revision<1)throw Error('پاسخ فضای ابری نامعتبر است');
  const latest=mergeBooks(current,await unseal(v,remote.payload));
  const done=(latest.smsQueue||[]).filter(a=>!a.done&&selected.has(a.id)).map(a=>({id:a.id,done:true}));
  if(!done.length){await persist(latest);changed();return}
  const next=validateBook({...latest,smsQueue:mergeSmsQueue(latest.smsQueue,done,latest.entries)});
  await uploadAttachments(v,next);
  try{await request(v,'PUT',{revision:remote.revision,payload:await seal(v,next)})}
  catch(e){if(e.status===409)continue;throw e}
  await persist(next);changed();lastSuccess=Date.now();pendingSince=0;emit('synced');return
 }
 throw Error('صف پیامک همزمان تغییر کرده است؛ دوباره تلاش کنید.');
})}
