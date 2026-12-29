import {securityPreferences,resumeAllowed,markDeviceActivity,clearDeviceActivity} from './security.mjs';
import {seedDefaultAccounts} from './account-presets.mjs';
import {smsEntryId,mergeSmsQueue,dismissSmsQueue} from './sms-queue.mjs';
import {cleanCandidate} from './bank-sms.mjs';
import {backupPreferences,backupDue} from './backup-prefs.mjs';
import {syncErrorText} from './sync-errors.mjs';
import {makeAttachment,sealAttachment,unsealAttachment,attachmentRefs,attachmentRequest,MAX_BACKUP} from './attachments.mjs';
import {emptyBook,validateBook} from './core.mjs';
import {sessionFromMaterial,derive,deriveMaterial,canonicalName,seal,unseal,mergeBooks,equalBooks,synchronize,request,endpoint} from './vault.mjs';
import {makeAppCredentials,makeCredentials,openCredentials,rotateMaterial,credentialRequest,remoteCredentialMaterial,credentialSession,validateNewPassword} from './credentials.mjs';
let locking=false,opening=false,backupTimer,backupRunning=false,backupAttempt=0,backupFailure='';
let dbPromise,session,current,tail=Promise.resolve(),timer,flushTimer,releaseLock,lastStatus={status:'local',detail:''};
function db(){return dbPromise??=new Promise((resolve,reject)=>{const r=indexedDB.open('speedbox-accounting',1);r.onupgradeneeded=()=>r.result.createObjectStore('state');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
async function read(key){const d=await db();return new Promise((resolve,reject)=>{const r=d.transaction('state').objectStore('state').get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
async function putFile(key,value){const d=await db();return new Promise((resolve,reject)=>{const t=d.transaction('state','readwrite');t.objectStore('state').put(value,key);t.oncomplete=resolve;t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error)})}
async function deleteFile(key){const d=await db();return new Promise((resolve,reject)=>{const t=d.transaction('state','readwrite');t.objectStore('state').delete(key);t.oncomplete=resolve;t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error)})}
const attachmentKey=(v,id)=>'attachment:'+v.name+':'+id;
async function write(value,files=[],activate=true){const d=await db();const directory=(await read('directory'))||[];const next=[...directory.filter(p=>p.name!==value.name),{name:value.name,url:value.url}].sort((a,b)=>a.name.localeCompare(b.name));return new Promise((resolve,reject)=>{const t=d.transaction('state','readwrite');const s=t.objectStore('state');s.put(value,'vault:'+value.name);for(const file of files)s.put(file.row,file.key);s.put(next,'directory');if(activate)s.put(value.name,'lastProfile');s.delete('book');s.delete('vault');t.oncomplete=()=>resolve();t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error)})}
async function removeLegacyQuickUnlocks(){const d=await db();await new Promise((resolve,reject)=>{const tx=d.transaction('state','readwrite'),store=tx.objectStore('state'),r=store.openCursor(IDBKeyRange.bound('quick-unlock:','quick-unlock:~'));r.onsuccess=()=>{const c=r.result;if(!c)return;c.delete();c.continue()};tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)})}
export async function profile(){await removeLegacyQuickUnlocks();const list=(await read('directory'))||[];const legacy=await read('vault');if(legacy&&!list.some(p=>p.name===legacy.name))list.push({name:legacy.name,url:legacy.url});await Promise.all(list.map(async p=>{
 const label=await read('profile-label:'+p.name);
 if(typeof label==='string')profileLabels.set(p.name,label)
}));const last=(await read('lastProfile'))||legacy?.name;return {list,last:list.find(p=>p.name===last)||list[0]||null}}
let lastAttempt=0,lastSuccess=0,pendingSince=0;
function emit(status,detail=''){lastStatus={status,detail,lastSuccess};window.dispatchEvent(new CustomEvent('sba-sync',{detail:lastStatus}))}
export function syncStatus(){return lastStatus}
function changed(){window.dispatchEvent(new Event('sba-book'))}
function serial(fn){const run=tail.then(fn,fn);tail=run.catch(()=>{});return run}
async function hold(){if(!navigator.locks)throw Error('این مرورگر از قفل امن دفتر پشتیبانی نمی‌کند؛ مرورگر را به‌روز کنید');return new Promise((resolve,reject)=>{
 // Wait for the browser to release exclusivity before switching profiles.
 const released=navigator.locks.request('sba-exclusive',{ifAvailable:true},lock=>{
  if(!lock)throw Error('دفتر در پنجره دیگری باز است');
  return new Promise(done=>{
   releaseLock=()=>{done();return released};
   resolve()
  })
 });
 released.catch(reject)})}
async function cleanDrafts(v,book){const prefix='attachment:'+v.name+':',keep=new Set(attachmentRefs(book).map(a=>prefix+a.id)),d=await db();await new Promise((resolve,reject)=>{const tx=d.transaction('state','readwrite'),store=tx.objectStore('state'),r=store.openCursor(IDBKeyRange.bound(prefix,prefix+'~'));r.onsuccess=()=>{const c=r.result;if(!c)return;if(!keep.has(c.key)&&!c.value.uploaded)c.delete();c.continue()};tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)})}
async function persist(book){const payload=await seal(session,book);await write({name:session.name,url:session.url,payload,...(session.device?{device:session.device}:{}),...(session.pausedUrl?{pausedUrl:session.pausedUrl}:{}),...(session.credentials?{credentials:session.credentials}:{})});current=book}
async function openVault(getSession,url,verification,mode='login'){if(session||opening||locking)throw Error('دفتر در حال باز یا بسته شدن است');opening=true;let held=false;try{await hold();held=true;if((await read(DEVICE_LOCK))?.generation!==gateGeneration)throw Error('ابتدا قفل برنامه را باز کنید.');const v=await getSession();const old=await read('vault');const local=(await read('vault:'+v.name))||(old?.name===v.name?old:null);v.url=endpoint(url);
 if(local?.url||local?.pausedUrl){
  const policy=await read(accessKey(v.name));
  if(matchesAccount(policy,local)&&policy.generation===(v.credentials?.generation||null))v.noAppLock=!!policy.device;
  else if(policy){await deleteFile(accessKey(v.name));await deleteFile('biometry:'+v.name)}
 }
 if(local?.pausedUrl){if(v.url)throw Error('همگام‌سازی این دفتر متوقف است');v.pausedUrl=local.pausedUrl}
 if(local?.device&&!v.device)throw Error('از گزینه باز کردن دفتر محلی استفاده کنید');
 if(mode==='register'&&local)throw Error('این نام کاربری روی دستگاه وجود دارد؛ از بخش ورود استفاده کنید');if(mode==='login'&&!local&&!v.url)throw Error('حساب محلی پیدا نشد؛ برای ساخت حساب جدید اقدام کنید');if(local&&(local.name!==v.name||(local.url&&local.url!==v.url)))throw Error('نام دفتر و آدرس ابری باید با تنظیم اولیه یکسان باشند');let book=local?await unseal(v,local.payload):null;if(!book){const legacy=await read('book');if(legacy&&!(await read('directory'))?.length&&!old)book=validateBook(legacy);else book=emptyBook();}if(v.url&&(!local||!local.url)){try{const r=await request(v,'GET');if(mode==='register')throw Error('این حساب از قبل وجود دارد؛ وارد شوید');book=mergeBooks(book,await unseal(v,r.payload))}catch(e){if(e.status!==404||!verification||mode!=='register')throw e;await request(v,'POST',{payload:await seal(v,book),record:v.credentials},verification)}}book=validateBook(seedDefaultAccounts(book));session=v;await loadCollection();lastAttempt=0;lastSuccess=0;pendingSince=0;await persist(book);await cleanDrafts(v,book);backupAttempt=0;backupFailure='';backupTimer=setInterval(()=>void autoBackup(),60000);document.addEventListener('visibilitychange',backupVisible);void autoBackup();if(link&&!link.paused){armCollection();void sync()}emit(v.url?'pending':'local');if(v.url){timer=setInterval(()=>autoSync(),300000);window.addEventListener('online',online);document.addEventListener('visibilitychange',visible);void sync()}return current}catch(e){session=undefined;current=undefined;if(held){await releaseLock?.();releaseLock=undefined}throw e}finally{opening=false}}
async function localVault(name){const old=await read('vault');return (await read('vault:'+name))||(old?.name===name?old:null)}
async function descriptor(name,url){if(!url||navigator.onLine===false)return null;try{return await credentialRequest(name,url)}catch(e){if(e.status===404||e.status>=500||!e.status)return null;throw e}}
async function resolveLogin(name,password,url,mode,code){
 name=canonicalName(name);url=endpoint(url);const local=await localVault(name);
 if(local&&local.url!==url)throw Error('این نام مربوط به دفتر دیگری است');
 if(mode==='register'){
  if(!url)return derive(name,password);
  const raw=crypto.getRandomValues(new Uint8Array(64));
  try{return await credentialSession(name,raw,await makeCredentials(name,password,code,raw))}
  finally{raw.fill(0)}
 }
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
 if(gateKey||v.device||v.noAppLock)return;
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
export async function unlock({name,password,url,verification,mode='login',code}){const book=await openVault(()=>resolveLogin(name,password,url,mode,code),url,verification,mode);await cacheGateAccount(session,password).catch(()=>{});await refreshDeviceSession().catch(()=>{try{clearDeviceActivity(session?.name)}catch{}});return book}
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
 if(local.pausedUrl)throw Error('ابتدا همگام‌سازی را ادامه دهید');
 validateNewPassword(newPassword);await revokeDeviceSession(v.name);
 await deleteFile('biometry:'+v.name);
 if(v.url)await deleteFile(accessKey(v.name));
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
  if(session===v){session=next;current=book;changed();
   if(v.url&&v.noAppLock)await saveDeviceAccess(next,material).catch(()=>{});
   else if(gateKey)await putFile(gateSlot(v.name),await gateAccount(await localVault(v.name),material,gateKey)).catch(()=>{})
  }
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
 }finally{material?.fill(0);if(held){await releaseLock?.();releaseLock=undefined}opening=false}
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
 }finally{material?.fill(0);if(held){await releaseLock?.();releaseLock=undefined}opening=false}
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
 }finally{material?.fill(0);nextMaterial?.fill(0);if(held){await releaseLock?.();releaseLock=undefined}opening=false}
}
export async function signOut(){
 const v=session;
 await lock();
 if(v?.noAppLock)await deleteFile(accessKey(v.name))
}
function autoSync(){if(!(session?.url||link&&!link.paused)||navigator.onLine===false)return;if(pendingSince&&Date.now()-pendingSince>=60000||Date.now()-lastAttempt>=300000)void sync()}
function visible(){if(document.visibilityState==='visible')autoSync()}
function online(){if(pendingSince||Date.now()-lastAttempt>=300000||lastStatus.status==='error')void sync()}
function schedule(){if(!pendingSince)pendingSince=Date.now();if(!flushTimer)flushTimer=setTimeout(()=>{flushTimer=undefined;if(navigator.onLine!==false)void sync()},60000)}
export async function load(){if(locking||!session||!current)throw Error('دفتر قفل است');return current}
export async function stageAttachment(name,data){return serial(async()=>{if(!session)throw Error('دفتر قفل است');const a=await makeAttachment(name,data);await putFile(attachmentKey(session,a.id),{payload:await sealAttachment(session,a,new Uint8Array(data)),uploaded:false});return a})}
export async function discardAttachment(id){return serial(async()=>{if(!session||!current||attachmentRefs(current).some(a=>a.id===id))return;const key=attachmentKey(session,id),row=await read(key);if(row&&!row.uploaded)await deleteFile(key)})}
async function getAttachment(v,a){const key=attachmentKey(v,a.id);let row=await read(key);if(!row){if(!v.url)throw Error('فایل پیوست روی این دستگاه موجود نیست');const r=await attachmentRequest(v,'GET',a.id);await unsealAttachment(v,a,r.payload);row={payload:r.payload,uploaded:true};await putFile(key,row)}return row}
export async function readAttachment(a){return serial(async()=>{if(!session)throw Error('دفتر قفل است');const row=await getAttachment(session,a);return unsealAttachment(session,a,row.payload)})}
async function uploadAttachments(v,book){for(const a of attachmentRefs(book)){const key=attachmentKey(v,a.id),row=await read(key);if(!row||row.uploaded)continue;await unsealAttachment(v,a,row.payload);try{await attachmentRequest(v,'PUT',a.id,row.payload)}catch(e){if(e.status!==409)throw e;const remote=await attachmentRequest(v,'GET',a.id);await unsealAttachment(v,a,remote.payload)}await putFile(key,{payload:row.payload,uploaded:true})}}
async function saveInside(book){if(!session)throw Error('دفتر قفل است');const next=mergeBooks(current,book);const known=new Set(attachmentRefs(current).map(a=>a.id));for(const a of attachmentRefs(next))if(!known.has(a.id)&&!await read(attachmentKey(session,a.id)))throw Error('فایل پیوست پیش از ثبت ذخیره نشده است');await persist(next);changed();queueCollection();if(session.url){emit('pending');schedule()}return current}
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
 if(smsId&&link&&!link.paused){
  const before=session?.name
  await refreshCollection()
  if(before!==session?.name||!link)throw Error('حساب مالی تغییر کرد.')
  const item=current.smsQueue?.find(a=>a.id===smsId&&!a.done)
  if(!item||!book.entries.some(e=>e.id===item.entryId))throw Error('این پیامک قبلاً بررسی شده است.')
  const v=await cloudSession(),member=activeMember()
  const r=await request(v,'GET'),doc=await unpack(v,r.payload)
  const target=doc.accounts.find(a=>a.id===member.id)
  if(!target||target.epoch!==member.epoch||!target.book.smsQueue?.some(a=>a.id===smsId&&!a.done))throw Error('این پیامک قبلاً بررسی شده است.')
  target.book=dismissSmsQueue(mergeBooks(target.book,book),[smsId])
  const local=await localCollection(link)
  await sendFiles(v,local.entries,doc,local.doc)
  await request(v,'PUT',{revision:r.revision,payload:await pack(v,doc)})
  await persist(target.book);changed();return current
 }
 if(smsId){if(!session)throw Error('دفتر قفل است');if(session.url)return cloudSmsReview(smsId,book);
 if(current.smsQueue){
  const item=current.smsQueue.find(a=>!a.done&&a.id===smsId);
  if(!item||!book.entries.some(e=>e.id===item.entryId)||current.entries.some(e=>e.id===item.entryId))throw Error('این پیامک قبلاً بررسی شده است');
  return saveInside(dismissSmsQueue(book,[smsId]))
 }
 const a=(await smsState(session)).pending.find(x=>x.id===smsId);if(!a||current.entries.some(e=>e.id===a.entryId)||!book.entries.some(e=>e.id===a.entryId))throw Error('این پیامک قبلاً بررسی شده است')}
 return saveInside(book)
})}
let syncing=false;
export async function sync(){
 if(locking||!session||syncing)return
 if(link&&!link.paused){
  syncing=true;clearTimeout(flushTimer);flushTimer=undefined;lastAttempt=Date.now()
  try{await serial(async()=>{if(!link||link.paused||locking)return;emit('syncing');await refreshCollection()})}
  catch(e){emit('error',syncErrorText(e))}finally{syncing=false}
  return
 }
 if(!session.url)return;syncing=true;clearTimeout(flushTimer);flushTimer=undefined;lastAttempt=Date.now();try{await serial(async()=>{if(!session?.url)return;emit('syncing');if(session.credentials){const d=await credentialRequest(session.name,session.url);if(d.credentials?.generation!==session.credentials.generation)throw Error('رمز دفتر تغییر کرده است؛ دوباره وارد شوید.')}await uploadAttachments(session,current);const next=await synchronize(session,current);await persist(next);changed();lastSuccess=Date.now();pendingSince=0;emit('synced')})}catch(e){emit('error',syncErrorText(e))}finally{syncing=false}}
async function buildBackup(){if(!session||!current)throw Error('دفتر قفل است');const files={};for(const a of attachmentRefs(current)){const row=await getAttachment(session,a);const data=await unsealAttachment(session,a,row.payload);data.fill(0);files[a.id]=row.payload}const out=JSON.stringify({format:'sba-encrypted-v1',name:session.name,payload:await seal(session,await withQueue(session,current)),files,...(session.credentials?{credentials:session.credentials}:{})});if(out.length>MAX_BACKUP)throw Error('حجم نسخه پشتیبان بیش از سقف مجاز است');return out}
export async function encryptedBackup(){if(session?.device)throw Error('برای خروجی مستقل، رمز فایل تعیین کنید');return serial(buildBackup)}
const backupPrefix=name=>'backup:'+name+':';
const backupIndex=name=>'backup-index:'+name;
async function backupRows(name){
 const cached=await read(backupIndex(name));if(Array.isArray(cached))return cached;
 const d=await db(),prefix=backupPrefix(name);return new Promise((resolve,reject)=>{const tx=d.transaction('state'),r=tx.objectStore('state').openCursor(IDBKeyRange.bound(prefix,prefix+'~')),rows=[];r.onsuccess=()=>{const c=r.result;if(!c)return;rows.push({id:String(c.key).slice(prefix.length),created:c.value.created,size:c.value.size});c.continue()};tx.oncomplete=()=>resolve(rows.sort((a,b)=>b.created-a.created||b.id.localeCompare(a.id)));tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)})
}
function notifyBackup(){window.dispatchEvent(new Event('moneybox-backup'))}
import {encodeFull,decodeFull,restoredCollection} from './full-backup.mjs'
const DEVICE_COPIES='moneybox:backups:v2'
const COPY_KEY='moneybox-backup-key-v2'
const identity=name=>'moneybox:identity:'+name
const copyKey=id=>DEVICE_COPIES+':'+id
const isFull=id=>typeof id==='string'&&/^full-[a-f0-9-]{36}$/.test(id)
async function deviceCopies(){return await read(DEVICE_COPIES)||[]}
async function backupKey(items){
 const wrapped=await read(COPY_KEY)
 if(!wrapped&&(!items||(await deviceCopies()).length))throw Error('کلید پشتیبان در دسترس نیست.')
 const raw=wrapped?await deviceMaterial(COPY_KEY,wrapped):crypto.getRandomValues(new Uint8Array(64))
 try{
  if(!wrapped)items.push([COPY_KEY,await wrapHere(COPY_KEY,raw)])
  return await sessionFromMaterial(COPY_KEY,raw)
 }finally{raw.fill(0)}
}
function localSource(collection){
 return {doc:collection.doc,bytes:async(id,a)=>{
  const v=collection.entries.get(id).v
  return unsealAttachment(v,a,(await getAttachment(v,a)).payload)
 }}
}
// WebKit can stall an IndexedDB write transaction when storing a Blob.
// Commit bounded byte records with their index in the same transaction.
const copyPartSize=1024*1024
function dropCopy(id){
 const start=copyKey(id)
 return [IDBKeyRange.bound(start,start+':~'),null]
}
async function stageBackup(collection,items){
 const key=await backupKey(items)
 const data=await encodeFull(localSource(collection),key)
 const rows=await deviceCopies(),retention=backupPreferences(session.name).retention
 const id='full-'+crypto.randomUUID()
 const row={id,created:Date.now(),size:data.size,names:collection.doc.accounts.map(a=>a.label)}
 const keyPrefix=copyKey(id)
 for(let pos=0;pos<data.size;pos+=copyPartSize){
  items.push([keyPrefix+':'+pos,await data.slice(pos,pos+copyPartSize).arrayBuffer()])
 }
 items.push([keyPrefix,{size:data.size,partSize:copyPartSize}],[DEVICE_COPIES,[row,...rows.slice(0,retention-1)]])
 for(const old of rows.slice(retention-1))items.push(dropCopy(old.id))
}
async function loadFull(id){
 guard()
 if(!isFull(id))throw Error('شناسه پشتیبان نامعتبر است.')
 const keyPrefix=copyKey(id),stored=await read(keyPrefix)
 if(!stored)throw Error('نسخه پشتیبان پیدا نشد.')
 if(stored instanceof Blob)return decodeFull(stored,await backupKey())
 const {size,partSize}=stored
 if(!Number.isSafeInteger(size)||size<=0||partSize!==copyPartSize)throw Error('نسخه پشتیبان نامعتبر است.')
 const parts=[]
 for(let pos=0;pos<size;pos+=partSize){
  const bytes=await read(keyPrefix+':'+pos)
  if(!(bytes instanceof ArrayBuffer)||bytes.byteLength!==Math.min(size-pos,partSize))throw Error('نسخه پشتیبان ناقص است.')
  parts.push(new Blob([bytes]))
 }
 return decodeFull(new Blob(parts),await backupKey())
}
export async function backupStatus(){
 if(!session||locking)throw Error('دفتر قفل است')
 const legacy=await backupRows(session.name)
 const complete=session.device?await deviceCopies():[]
 return {rows:[...complete,...legacy],error:backupFailure,running:backupRunning}
}
export async function createLocalBackup(force=true){
 if(!session||locking||backupRunning)return false
 if(!session.device)return singleLocalBackup(force)
 const v=session
 backupRunning=true;backupAttempt=Date.now();notifyBackup()
 try{
  return await serial(async()=>{
   if(session!==v||locking)return false
   const prefs=backupPreferences(v.name)
   if(!force&&(!prefs.enabled||!backupDue((await deviceCopies())[0]?.created,prefs.interval)))return false
   const items=[]
   await stageBackup(await localCollection(link),items)
   guard()
   await gateBatch(items,gateGeneration)
   backupFailure=''
   return true
  })
 }catch(e){
  backupFailure=e.name==='QuotaExceededError'?'فضای کافی برای ذخیره نسخه کامل وجود ندارد.':e.message||'پشتیبان‌گیری انجام نشد.'
  if(force)throw Error(backupFailure)
  return false
 }finally{backupRunning=false;notifyBackup()}
}
export async function deleteLocalBackup(id){
 if(!isFull(id))return deleteSingleBackup(id)
 return serial(async()=>{
  guard()
  const keep=(await deviceCopies()).filter(row=>row.id!==id)
  await gateBatch([dropCopy(id),[DEVICE_COPIES,keep]],gateGeneration)
  notifyBackup()
 })
}
export function exportFull(password,snapshot){
 return serial(async()=>{
  guard()
  if(!password||password.length<8)throw Error('رمز فایل باید حداقل ۸ کاراکتر باشد.')
  const source=snapshot?await loadFull(snapshot):localSource(await localCollection(link))
  const file=await encodeFull(source,await derive('backup-'+crypto.randomUUID(),password))
  guard()
  return file
 })
}
export function inspectFull(file,password){
 return serial(async()=>{
  guard()
  const source=await decodeFull(file,password)
  guard()
  return source.doc.accounts.map(a=>a.label)
 })
}
export function restoreFullFile(file,password,method){
 return serial(async()=>applyFull(await decodeFull(file,password),method))
}
async function applyFull(source,method){
 guard()
 const before=await localCollection(link)
 const next=restoredCollection(before.doc,source.doc,method)
 // Check sync limits before writing anything, including while paused.
 if(link)await pack(await cloudSession(),next)
 const items=[],directory=[],targets=new Map()
 const incoming=new Map(source.doc.accounts.map(a=>[a.id,a]))
 const resets={...link?.resets}
 for(const a of next.accounts){
  const prev=before.entries.get(a.id)
  if(!incoming.has(a.id)){
   directory.push({name:prev.v.name,url:''})
   targets.set(a.id,prev.v)
   continue
  }
  let v=prev?.v
  if(!v){
   const name='local-'+crypto.randomUUID(),raw=crypto.getRandomValues(new Uint8Array(64))
   try{v={...await sessionFromMaterial(name,raw),device:await wrapHere(name,raw),url:''}}
   finally{raw.fill(0)}
  }
  for(const f of attachmentRefs(incoming.get(a.id).book)){
   const bytes=await source.bytes(a.id,f)
   try{
    const key=attachmentKey(v,f.id),existing=await read(key)
    if(existing)(await unsealAttachment(v,f,existing.payload)).fill(0)
    else items.push([key,{payload:await sealAttachment(v,f,bytes),uploaded:false}])
   }finally{bytes.fill(0)}
  }
  attachmentRefs(a.book)
  const payload=await seal(v,a.book)
  if(payload.ct.length>30000000)throw Error('حجم اطلاعات حساب بیش از حد مجاز است.')
  items.push(['vault:'+v.name,{name:v.name,url:'',device:v.device,payload}],
    ['profile-label:'+v.name,a.label],[identity(v.name),a.id])
  if(method==='replace'){items.push([smsKey(v),null]);resets[a.id]=a.epoch}
  directory.push({name:v.name,url:''})
  targets.set(a.id,v)
 }
 const removed=[...before.entries].filter(([id])=>!targets.has(id)).map(([,row])=>row.v.name)
 const active=next.accounts.find(a=>targets.get(a.id).name===session.name)||next.accounts[0]
 const selected=targets.get(active.id)
 items.push(['directory',directory],['lastProfile',selected.name])
 // Keep the previous membership as the sync base, including removed accounts.
 const state=link&&{...link,resets,members:link.members.map(m=>({...m,name:targets.get(m.id)?.name||m.name}))}
 if(state)items.push([LINK,state])
 // Safety copy, retention and all restored accounts commit together or not at all.
 await stageBackup(before,items)
 guard()
 await gateBatch(items,gateGeneration,removed)
 session=selected;current=active.book
 removed.forEach(clearProfilePreferences)
 for(const a of next.accounts)profileLabels.set(targets.get(a.id).name,a.label)
 if(state)publishLink(state)
 backupFailure=''
 changed();notifyBackup();queueCollection()
}

async function singleLocalBackup(force=true){if(!session||locking||backupRunning)return false;const v=session;backupRunning=true;backupAttempt=Date.now();notifyBackup();try{return await serial(async()=>{if(session!==v||locking)return false;const prefs=backupPreferences(v.name),rows=await backupRows(v.name);if(!force&&(!prefs.enabled||!backupDue(rows[0]?.created,prefs.interval)))return false;const data=await buildBackup(),created=Date.now(),id=created+'-'+crypto.randomUUID(),prefix=backupPrefix(v.name),d=await db();await new Promise((resolve,reject)=>{const tx=d.transaction('state','readwrite'),store=tx.objectStore('state');const size=new TextEncoder().encode(data).length;store.put({created,size,data},prefix+id);store.put([{id,created,size},...rows.slice(0,prefs.retention-1)],backupIndex(v.name));for(const row of rows.slice(prefs.retention-1))store.delete(prefix+row.id);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)});backupFailure='';return true})}catch(e){backupFailure=e?.message||'پشتیبان‌گیری انجام نشد';if(force)throw e;return false}finally{backupRunning=false;notifyBackup()}}
async function autoBackup(){if(!session||locking||backupRunning||document.visibilityState==='hidden'||Date.now()-backupAttempt<60000)return;const prefs=backupPreferences(session.name);if(!prefs.enabled)return;try{const rows=session.device?await deviceCopies():await backupRows(session.name);if(backupDue(rows[0]?.created,prefs.interval))await createLocalBackup(false)}catch(e){backupFailure=e?.message||'پشتیبان‌گیری انجام نشد';notifyBackup()}}
function backupVisible(){if(document.visibilityState==='visible')void autoBackup()}
export async function readLocalBackup(id){return serial(async()=>{if(!session||locking||typeof id!=='string'||!/^\d+-[a-f0-9-]{36}$/.test(id))throw Error('نسخه پشتیبان نامعتبر است');const row=await read(backupPrefix(session.name)+id);if(!row)throw Error('نسخه پشتیبان پیدا نشد');if(!session.credentials)return row.data;const file=JSON.parse(row.data);if(file.name!==session.name)throw Error('نسخه پشتیبان نامعتبر است');return JSON.stringify({...file,credentials:session.credentials})})}
async function deleteSingleBackup(id){return serial(async()=>{if(!session||locking||typeof id!=='string'||!/^\d+-[a-f0-9-]{36}$/.test(id))throw Error('نسخه پشتیبان نامعتبر است');const name=session.name,rows=await backupRows(name),d=await db();await new Promise((resolve,reject)=>{const tx=d.transaction('state','readwrite'),store=tx.objectStore('state');store.delete(backupPrefix(name)+id);store.put(rows.filter(row=>row.id!==id),backupIndex(name));tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)});notifyBackup()})}

export async function importBackup(file,method='merge'){return serial(async()=>{if(!session)throw Error('دفتر قفل است');if(file.format!=='sba-encrypted-v1'||file.name!==session.name)throw Error('نسخه پشتیبان متعلق به این دفتر نیست');const book=await unseal(session,file.payload);const refs=attachmentRefs(book);for(const a of refs){const payload=file.files?.[a.id];if(payload)await unsealAttachment(session,a,payload);else{const local=await read(attachmentKey(session,a.id));if(!local)throw Error('نسخه پشتیبان فاقد پیوست است');await unsealAttachment(session,a,local.payload)}}for(const a of refs){const payload=file.files?.[a.id],key=attachmentKey(session,a.id);if(payload&&!await read(key))await putFile(key,{payload,uploaded:false})}return restoreBook(book,method)})}
export function lock(){const name=session?.name;clearDeviceActivity(name);locking=true;clearInterval(backupTimer);document.removeEventListener('visibilitychange',backupVisible);clearInterval(timer);clearTimeout(flushTimer);flushTimer=undefined;window.removeEventListener('online',online);document.removeEventListener('visibilitychange',visible);return serial(async()=>{clearInterval(timer);clearTimeout(flushTimer);flushTimer=undefined;session=undefined;current=undefined;link=undefined;archives=[];try{if(name)await deleteFile(resumeKey(name))}finally{await releaseLock?.();releaseLock=undefined;locking=false}})}

// Separate encrypted device-only inbox; never included in book, sync, or backups.
const smsEnc=new TextEncoder(),smsDec=new TextDecoder();
const smsB64=b=>btoa(String.fromCharCode(...new Uint8Array(b)));
const smsUn64=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
const smsKey=v=>'sms-inbox:'+v.name;
const smsAad=v=>smsEnc.encode('moneybox-local-sms-v1:'+v.id);
async function smsState(v){const row=await read(smsKey(v));if(!row)return {pending:[],seen:[]};for(const key of [v.key,v.legacyKey].filter(Boolean)){try{const x=JSON.parse(smsDec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:smsUn64(row.iv),additionalData:smsAad(v)},key,smsUn64(row.ct))));if(Array.isArray(x.pending)&&Array.isArray(x.seen))return x}catch{}}throw Error('صف محلی پیامک قابل باز شدن نیست')}
async function writeSmsState(v,x){const iv=crypto.getRandomValues(new Uint8Array(12)),ct=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:smsAad(v)},v.key,smsEnc.encode(JSON.stringify(x)));let b='';const bytes=new Uint8Array(ct);for(let i=0;i<bytes.length;i+=8192)b+=String.fromCharCode(...bytes.subarray(i,i+8192));await putFile(smsKey(v),{iv:smsB64(iv),ct:btoa(b)});window.dispatchEvent(new Event('moneybox-sms'))}
async function migrateCloudSms(){
 if(!await read(smsKey(session)))return;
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
export async function smsInbox(owner){return serial(async()=>{if(!session||locking||session.name!==owner)throw Error('برنامه قفل است');if(session.url||current.smsQueue||link){await migrateCloudSms();return (current.smsQueue||[]).filter(a=>!a.done).sort((a,b)=>b.receivedAt-a.receivedAt)}const x=await smsState(session);const pending=x.pending.filter(a=>!current.entries.some(e=>e.id===a.entryId));if(pending.length!==x.pending.length)await writeSmsState(session,{...x,pending});return pending})}
export async function addSmsCandidates(owner,candidates,{details=false}={}){return serial(async()=>{
 if(!session||locking||session.name!==owner)throw Error('برنامه قفل است');
 if(session.url||current.smsQueue||link)return cloudSmsAdd(candidates,details);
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
export async function removeSmsCandidate(owner,id){return removeSmsCandidates(owner,[id])}

// Dismiss only the selected pending rows. Persist encrypted tombstones locally first;
// merging them later prevents an old cloud/device copy from reintroducing them.
// Posting an actual accounting entry still requires cloudSmsReview's online check.
export async function removeSmsCandidates(owner,ids){return serial(async()=>{
 if(!session||locking||session.name!==owner)throw Error('برنامه قفل است');
 const selected=new Set(ids);
 if(!selected.size)return;
 if(!session.url&&!current.smsQueue){const x=await smsState(session);const pending=x.pending.filter(a=>!selected.has(a.id));if(pending.length!==x.pending.length)await writeSmsState(session,{...x,pending});return}
 await migrateCloudSms();
 const next=dismissSmsQueue(current,selected);
 if(next!==current)await saveInside(next);
})}

// A same-origin cloud session or local notification secret can publish the device's
// opaque alarm times. The encrypted ledger never goes through this endpoint.
export async function updateReminderPush(device,body){
 const v=session;if(!v||locking)throw Error('دفتر قفل است');
 if(!v.url){
  const key='push-local:'+v.name;
  let secret=await read(key);
  if(!secret){secret=randomId();await putFile(key,secret)}
  const response=await fetch('/api/v1/reminder-push/local/'+device,{method:'PUT',headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store',signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error('ثبت اعلان محلی ممکن نشد. اتصال و تنظیمات سرویس را بررسی کنید.');
  return response.json()
 }
 if(v.url!==location.origin)throw Error('نشانی سرویس اعلان درست نیست');
 if(!/^[a-f0-9]{32}$/.test(device))throw Error('شناسه دستگاه نامعتبر');
 const r=await fetch(v.url+'/api/v1/vault/'+v.id+'/reminder-push/'+device,{method:'PUT',headers:{Authorization:'Bearer '+v.token,'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store',signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error('همگام‌سازی اعلان وب انجام نشد ('+r.status+')');return r.json();
}

// Device-only vault. Non-extractable local key; never include this envelope in exports.
const randomId=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
const deviceParams=(name,iv)=>({name:'AES-GCM',iv,additionalData:smsEnc.encode('moneybox-device:'+name)});
async function wrapDeviceMaterial(name,material){
 const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 const iv=crypto.getRandomValues(new Uint8Array(12));
 return {key,iv,cipher:await crypto.subtle.encrypt(deviceParams(name,iv),key,material)}
}
const deviceMaterial=async(name,d)=>new Uint8Array(await crypto.subtle.decrypt(deviceParams(name,d.iv),d.protected?gateKey:d.key,d.cipher));
export const isAutomatic=()=>!!(session?.device||session?.noAppLock);
const unencryptedLegacyId=':legacy-book:';
export async function exportProfiles(){
 const p=await profile();
 if(p.list.length||!await read('book'))return p;
 const last={name:unencryptedLegacyId,url:''};
 return {list:[last],last}
}
export async function deviceProfile(name){return name===unencryptedLegacyId||!!(await localVault(name))?.device}
export function connection(){
 const v=session;
 return {name:v?.name,cloud:!!v?.url,paused:!!v?.pausedUrl,automatic:!!v?.device};
}
// Safari migration must not open the editor, sync, seed accounts or refresh login tokens.
export async function openForExport(name,password){
 if(session||opening||locking)throw Error('دفتر در حال استفاده است');
 opening=true;let held=false,material;
 try{
  await hold();held=true;
  if(name===unencryptedLegacyId){
   const book=validateBook(await read('book'));
   material=crypto.getRandomValues(new Uint8Array(64));
   const temporary=await sessionFromMaterial('local-'+crypto.randomUUID(),material);
   session={...temporary,device:true,url:''};current=book;return
  }
  const local=await localVault(name);
  if(!local)throw Error('دفتر روی این دستگاه پیدا نشد');
  material=local.device?await deviceMaterial(name,local.device):local.credentials?
   await openCredentials(name,local.credentials,'password',password):await deriveMaterial(name,password);
  const v=await credentialSession(name,material,local.credentials);
  v.device=local.device;v.url=local.url;
  const book=await unseal(v,local.payload);
  session=v;current=book;
 }catch(e){if(held){await releaseLock?.();releaseLock=undefined}throw e}
 finally{material?.fill(0);opening=false}
}
const profileLabels=new Map();
export const profileTitle=id=>profileLabels.get(id);
async function checkedProfileLabel(title,except){
 const label=title.trim().normalize('NFC');
 if(!label||label.length>40||/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(label))throw Error('نام حساب معتبر نیست.');
 const known=(await profile()).list.filter(p=>p.name!==except).flatMap(p=>[p.name.toLowerCase(),profileTitle(p.name)?.toLowerCase()]);
 if(['moneybox','اطلاعات من','اطلاعات بازیابی‌شده',...known].includes(label.toLowerCase()))throw Error('این نام قبلاً استفاده شده است.');
 return label
}
export function renameDeviceProfile(name,title){
 const active=session;
 return serial(async()=>{
  const label=await checkedProfileLabel(title,name);
  if(!active||session!==active||locking||!await localVault(name))throw Error('حساب در دسترس نیست.');
  await putFile('profile-label:'+name,label);
  profileLabels.set(name,label);queueCollection();
  window.dispatchEvent(new Event('mb-profile-label'))
 })
}
export function createDeviceProfile(title){
 const active=session;
 return serial(async()=>{
  const label=await checkedProfileLabel(title);
  const name='local-'+crypto.randomUUID(), bytes=crypto.getRandomValues(new Uint8Array(64));
  try{
   if(!active||session!==active||locking||(await read(DEVICE_LOCK))?.generation!==gateGeneration)throw Error('ابتدا قفل برنامه را باز کنید.');
   const device=gateKey?await gateWrap(name,bytes,gateKey):await wrapDeviceMaterial(name,bytes);
   const v=await sessionFromMaterial(name,bytes);
   const payload=await seal(v,validateBook(seedDefaultAccounts(emptyBook())));
   if(session!==active||locking)throw Error('ابتدا قفل برنامه را باز کنید.');
   await write({name,url:'',device,payload},[{key:'profile-label:'+name,row:label}]);
   profileLabels.set(name,label);queueCollection();
   return {name,url:''}
  }finally{bytes.fill(0)}
 })
}
// Remove only an inactive account on this device. The remote vault and other
// profiles are never changed. All IndexedDB keys are removed atomically.
export async function profileDetails(name) {
 const row=await localVault(name);
 return {cloud:!!(row?.url||row?.pausedUrl),paused:!!row?.pausedUrl};
}
function deleteProfileData(store,name){
 for(const key of [identity(name),'vault:'+name,'profile-label:'+name,'biometry:'+name,accessKey(name),resumeKey(name),gateSlot(name),backupIndex(name),smsKey({name})])store.delete(key)
 for(const prefix of [attachmentKey({name},''),backupPrefix(name)]){
  store.delete(IDBKeyRange.bound(prefix,prefix+'~'))
 }
}
function clearProfilePreferences(name){
  profileLabels.delete(name);clearDeviceActivity(name)
  for(const key of ['moneybox-security:'+name,'moneybox-backup:'+name,'mb-file-export:'+name,'mb-first-backup-check:'+name,'mb-first-backup-check:'+name+':remind','mb-first-backup-check:'+name+':later'])try{localStorage.removeItem(key)}catch{}
}
export function removeDeviceProfile(name){
 const active=session;
 return serial(async()=>{
  if(!active||session!==active||locking||name===active.name)throw Error('ابتدا حساب دیگری را باز کنید.');
  const p=await profile(),target=await localVault(name);
  if(!target||!p.list.some(x=>x.name===name)||p.list.length<2)throw Error('حساب در دسترس نیست.');
  const next=p.list.filter(x=>x.name!==name),d=await db();
  if(session!==active||locking)throw Error('برنامه قفل است');
  await new Promise((resolve,reject)=>{
   const tx=d.transaction('state','readwrite'),store=tx.objectStore('state');
   deleteProfileData(store,name)
   const legacy=store.get('vault');
   legacy.onsuccess=()=>{if(legacy.result?.name===name)store.delete('vault')};
   store.put(next,'directory');store.put(active.name,'lastProfile');
   tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)
  });
  clearProfilePreferences(name);queueCollection();
  window.dispatchEvent(new Event('mb-profile-label'));
 })
}
// Authenticate a separate cloud account while the current account stays open.
// Only after success may the caller switch; no data from the active book is merged.
export function stageCloudLogin({name,password,url}){
 const active=session;
 return serial(async()=>{
  name=canonicalName(name);url=endpoint(url);
  if(!active||session!==active||locking)throw Error('برنامه قفل است');
  if(name===active.name)throw Error('این حساب هم‌اکنون باز است.');
  if(!url||navigator.onLine===false)throw Error('اتصال به اینترنت لازم است.');
  const local=await localVault(name);
  if(local&&(local.url!==url||local.pausedUrl))throw Error('این حساب روی دستگاه وجود دارد؛ از بخش حساب‌های من آن را باز کنید.');
  const target=await resolveLogin(name,password,url,'login');target.url=url;
  let book=await unseal(target,(await request(target,'GET')).payload);
  if(local)book=mergeBooks(book,await unseal(target,local.payload));
  const payload=await seal(target,book);
  if(session!==active||locking)throw Error('برنامه قفل است');
  await write({name,url,payload,...(target.credentials?{credentials:target.credentials}:{})},[],false);
  return {name,url,openRestored:async()=>{
   const value=await openVault(()=>Promise.resolve(target),url,'','login');
   await cacheGateAccount(session,password).catch(()=>{});
   await refreshDeviceSession().catch(()=>{});
   return value
  }}
 })
}
export async function openPersonal(name){
 const create=!name;
 name=name||'local-'+crypto.randomUUID();
 return openVault(async()=>{
  let device,material;
  if(create){
   if((await profile()).list.length)throw Error('دفتر قبلی موجود است. ابتدا آن را باز کنید.');
   material=crypto.getRandomValues(new Uint8Array(64));
   device=await wrapDeviceMaterial(name,material);
  }else{
   device=(await localVault(name))?.device;
   if(!device)throw Error('دفتر محلی به رمز نیاز دارد');
   material=await deviceMaterial(name,device)
  }
  try{return {...await sessionFromMaterial(name,material),device}}finally{material.fill(0)}
 },'','',create?'register':'login')
}
export async function firstRun(){
 const p=await profile();
 if(p.last)return p;
 await openPersonal();
 return {...await profile(),started:true}
}
export async function protectPersonal(password,code){
 return serial(async()=>{
  const v=session;if(!v?.device||locking)throw Error('دفتر محلی باز نیست');
  const bytes=await deviceMaterial(v.name,v.device);
  try{await commitCredentialRotation(v,await localVault(v.name),bytes,password,code)}finally{bytes.fill(0)}
 })
}
export const personalLockActive=()=>!!session&&!session.device&&!session.url&&!session.pausedUrl&&!!session.credentials&&/^local-[0-9a-f-]{36}$/.test(session.name);
export async function removePersonalLock(password){
 return serial(async()=>{
  if(!personalLockActive()||locking)throw Error('این گزینه فقط برای دفتر شخصی است.');
  const v=session;
  const bytes=await openCredentials(v.name,v.credentials,'password',password);
  try{
   const next=await sessionFromMaterial(v.name,bytes);
   if(next.token!==v.token)throw Error('رمز معتبر نیست');
   const local=await localVault(v.name);
   await unseal(next,local.payload);
   next.device=await wrapDeviceMaterial(v.name,bytes);next.url='';
   if(locking||session!==v)throw Error('ابتدا دفتر را باز کنید');
   await revokeDeviceSession(v.name);
   await deleteFile('biometry:'+v.name);
   await write({name:v.name,url:'',payload:local.payload,device:next.device});
   session=next;
  }finally{bytes.fill(0)}
 })
}
export async function biometricRecord(name){return read('biometry:'+name)}
export async function setBiometric(name,record){
 if(name===DEVICE_LOCK?(!gateKey||!session||locking):(session?.name!==name||locking||session.device))throw Error('ابتدا قفل برنامه را فعال کنید');
 if(!record)return deleteFile('biometry:'+name);
 return putFile('biometry:'+name,record)
}
async function withQueue(v,book){
 const local=await smsState(v);
 if(!local.pending.length&&!local.seen.length)return book;
 const rows=new Map(local.seen.map(id=>[id,{id,done:true}]));
 for(const a of local.pending)rows.set(a.id,{...cleanCandidate(a),entryId:smsEntryId(a.id)});
 return validateBook({...book,smsQueue:mergeSmsQueue(book.smsQueue,[...rows.values()],book.entries)})
}
async function rekeyFiles(from,to,book,source){
 const files={};
 for(const a of attachmentRefs(book)){
  const payload=source?source[a.id]:(await getAttachment(from,a)).payload;
  const bytes=await unsealAttachment(from,a,payload);
  try{files[a.id]=await sealAttachment(to,a,bytes)}finally{bytes.fill(0)}
 }
 return files
}
export async function portableBackup(password,snapshot){
 if(!password||password.length<8)throw Error('رمز فایل باید حداقل ۸ کاراکتر باشد.');
 const raw=snapshot?await readLocalBackup(snapshot):null;
 return serial(async()=>{
  const v=session;if(!v||locking)throw Error('دفتر قفل است');
  const data=raw?JSON.parse(raw):null;
  const book=data?await unseal(v,data.payload):await withQueue(v,current);
  const target=await derive('backup-'+crypto.randomUUID(),password);
  const files=await rekeyFiles(v,target,book,data?.files);
  const out=JSON.stringify({name:target.name,format:'sba-encrypted-v1',payload:await seal(target,book),files});
  if(out.length>MAX_BACKUP)throw Error('حجم نسخه پشتیبان بیش از سقف مجاز است');
  return out
 })
}
async function stageFiles(target,files,book){
 const rows=[];
 for(const a of attachmentRefs(book)){
  const key=attachmentKey(target,a.id),old=await read(key);
  if(old){(await unsealAttachment(target,a,old.payload)).fill(0);continue}
  rows.push({key,row:{payload:files[a.id],uploaded:false}})
 }
 return rows
}
export async function mergePortable(file,password,code=false,method='merge'){
 if(file?.format!=='sba-encrypted-v1'||!file.name)throw Error('فایل پشتیبان نامعتبر است');
 if(!await createLocalBackup(true))throw Error('پشتیبان‌گیری در جریان است. دوباره تلاش کنید.');
 return serial(async()=>{
  const v=session;if(!v||locking)throw Error('دفتر قفل است');
  const material=file.credentials?await openCredentials(file.name,file.credentials,code?'recovery':'password',password):await deriveMaterial(file.name,password);
  try{
   const from=await sessionFromMaterial(file.name,material),incoming=await unseal(from,file.payload);
   const merged=method==='replace'?incoming:mergeBooks(await withQueue(v,current),incoming);
   const rows=await stageFiles(v,await rekeyFiles(from,v,incoming,file.files),incoming);
   if(locking||session!==v)throw Error('دفتر قفل است');
   return restoreBook(merged,method,rows)
  }finally{material.fill(0)}
 })
}
// Keep the source profile intact. The destination is activated only after staging
// a verified, encrypted copy of the merged ledger and all local attachments.
export async function connectBook({name,password,url,verification,create,merge,chooseMerge,code}){
 name=canonicalName(name);url=endpoint(url);
 if(!url||navigator.onLine===false)throw Error('اتصال به اینترنت لازم است');
 if(!session||session.url||session.pausedUrl||locking)throw Error('ابتدا دفتر محلی را باز کنید');
 const original=session;
 if(!create&&chooseMerge){
  const check=await resolveLogin(name,password,url,'login');check.url=url;
  await unseal(check,(await request(check,'GET')).payload);
  merge=await needsMerge()?await chooseMerge():false;
  if(merge==null)return null
 }
 if(!original||original!==session||locking)throw Error('برنامه قفل است');
 if(merge&&!await createLocalBackup(true))throw Error('پشتیبان‌گیری در جریان است. دوباره تلاش کنید.');
 return serial(async()=>{
  const source=session;if(!source||source!==original||locking)throw Error('برنامه قفل است');
  const existing=await localVault(name);
  if(existing&&(existing.url!==url||create))throw Error('این نام در دستگاه وجود دارد. نام دیگری انتخاب کنید یا حساب را از «حساب‌های من» باز کنید.');
  const target=await resolveLogin(name,password,url,create?'register':'login',code);
  target.url=url;
  let book=emptyBook();
  if(create){
   if(!verification||!merge)throw Error('تأیید ساخت حساب لازم است');
  }else{
   book=await unseal(target,(await request(target,'GET')).payload);
   if(existing)book=mergeBooks(book,await unseal(target,existing.payload))
  }
  let rows=[];
  if(merge){
   const incoming=await withQueue(source,current);
   book=mergeBooks(book,incoming);
   rows=await stageFiles(target,await rekeyFiles(source,target,incoming),incoming)
  }
  const payload=await seal(target,book);
  if(payload.ct.length>690000)throw Error('حجم دفتر بیش از ظرفیت همگام‌سازی است');
  if(locking||session!==source)throw Error('دفتر قفل است');
  if(create)await request(target,'POST',{payload:await seal(target,emptyBook()),record:target.credentials},verification);
  await write({name,url,payload,...(target.credentials?{credentials:target.credentials}:{})},rows);
  // No background sync until the selected account has been opened successfully.
  return name
 })
}
export async function pauseCloud(){
 return serial(async()=>{
  const v=session;if(!v?.url||locking)throw Error('دفتر ابری باز نیست');
  for(const a of attachmentRefs(current))await getAttachment(v,a);
  await revokeDeviceSession(v.name);
  const copy={...v,pausedUrl:v.url,url:''};
  await write({name:v.name,url:'',pausedUrl:v.url,payload:await seal(v,current),credentials:v.credentials});
  clearInterval(timer);clearTimeout(flushTimer);flushTimer=undefined;
  window.removeEventListener('online',online);document.removeEventListener('visibilitychange',visible);
  session=copy;emit('local')
 })
}
export async function continueCloud(){
 return serial(async()=>{
  const v=session;if(!v?.pausedUrl||locking)throw Error('دفتر متوقف‌شده پیدا نشد');
  const remote={...v,url:v.pausedUrl};
  const remoteInfo=await descriptor(v.name,remote.url);
  if(remoteInfo&&(remoteInfo.credentials?.generation||null)!==(v.credentials?.generation||null))throw Error('رمز حساب ابری تغییر کرده است. پیش از ورود مجدد، خروجی پشتیبان بگیرید.');
  const merged=mergeBooks(await withQueue(v,current),await unseal(remote,(await request(remote,'GET')).payload));
  await write({name:v.name,url:remote.url,payload:await seal(v,merged),credentials:v.credentials});
  delete remote.pausedUrl;
  session=remote;current=merged;changed();emit('pending');
  timer=setInterval(()=>autoSync(),300000);window.addEventListener('online',online);
  document.addEventListener('visibilitychange',visible);void sync();
  return remote.url
 })
}

async function remoteStorage(v,path,method='GET',revision,payload){
 if(!v?.url||locking)throw Error('دفتر ابری در دسترس نیست');
 const r=await fetch(v.url+'/api/v1/vault/'+v.id+'/'+path,{method,headers:{Authorization:'Bearer '+v.token,...(revision?{'Content-Type':'application/json'}:{})},body:revision?JSON.stringify({revision,payload}):undefined,cache:'no-store',signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error(r.status===409?'نسخهٔ دفتر تغییر کرد. دوباره همگام کنید.':r.status===401?'اطلاعات ورود ابری نامعتبر است؛ دوباره وارد شوید.':r.status===404?'حساب یا نسخهٔ ابری پیدا نشد.':'سرویس ابری در دسترس نیست ('+r.status+')');
 return r.json()
}
export async function historyList(){return (await remoteStorage(session,'history')).dates}
export async function historySave(){
 const v=session;
 await sync();
 return serial(async()=>{
  if(session!==v||lastStatus.status!=='synced')throw Error('ابتدا دفتر را همگام کنید');
  const r=await request(v,'GET');
  const remote=await unseal(v,r.payload);
  if(!equalBooks(remote,current))throw Error('تغییرات تازه‌ای وجود دارد. دوباره همگام کنید.');
  await remoteStorage(v,'history','POST',r.revision)
 })
}
export async function historyRestore(date){
 if(!await createLocalBackup(true))throw Error('پشتیبان‌گیری در جریان است');
 return serial(async()=>{
  const v=session;
  const r=await remoteStorage(v,'history/'+date);
  const old=await unseal(v,r.payload);
  for(const a of attachmentRefs(old))await getAttachment(v,a);
  return saveInside(old)
 })
}
export async function deleteCloud(password){
 const v=session;if(!v?.url||locking)throw Error('دفتر ابری باز نیست');
 await verifyRecoveryCredential({mode:'change',name:v.name,secret:password});
 if(!await createLocalBackup(true))throw Error('پشتیبان‌گیری در جریان است');
 return serial(async()=>{
  if(v!==session||locking)throw Error('دفتر تغییر کرد');
  const remote=await request(v,'GET');
  const book=mergeBooks(await withQueue(v,current),await unseal(v,remote.payload));
  for(const a of attachmentRefs(book)){const f=await getAttachment(v,a);(await unsealAttachment(v,a,f.payload)).fill(0)}
  await revokeDeviceSession(v.name);
  const local={name:v.name,url:'',payload:await seal(v,book),credentials:v.credentials};
  await write({...local,pausedUrl:v.url});
  session={...v,url:'',pausedUrl:v.url};current=book;emit('local');changed();
  try{await remoteStorage(v,'erase','POST',remote.revision)}
  catch(e){throw Error('حذف سرور تأیید نشد. دفتر محلی حفظ و همگام‌سازی متوقف شد.')}
  await deleteFile(accessKey(v.name));await deleteFile("biometry:"+v.name);await write(local);delete session.pausedUrl;delete session.noAppLock
 })
}

// Device-only access policy for a synced account. Never included in backups or sync.
const accessKey = name => 'app-access-v1:'+name;
function matchesAccount(policy, local) {
 return !!policy && !!local && policy.url === (local.url || local.pausedUrl) &&
   policy.generation === (local.credentials?.generation || null);
}
export async function appAccess(name) {
 const local=await localVault(name);
 if(!local?.url&&!local?.pausedUrl)return local?.device?'auto':'local';
 const policy=await read(accessKey(name));
 return !matchesAccount(policy,local)?'account':policy.device?'auto':'app';
}
async function accessMaterial(local,secret,automatic=false) {
 const policy=await read(accessKey(local.name));
 if(matchesAccount(policy,local)){
   if(policy.device && automatic)return deviceMaterial(local.name,policy.device);
   if(policy.record)return openCredentials(local.name,policy.record,'password',secret);
 }
 if(automatic)throw Error('با رمز حساب وارد شوید.');
 return local.credentials?openCredentials(local.name,local.credentials,'password',secret):deriveMaterial(local.name,secret);
}
export async function verifyAppSecret(name,secret){
 if(name===DEVICE_LOCK){if(!gateKey||!session||locking)throw Error('برنامه قفل است');const bytes=await openCredentials(name,await read(DEVICE_LOCK),'password',secret);bytes.fill(0);return}
 return serial(async()=>{
  const v=session;
  if(locking||v?.name!==name)throw Error('برنامه قفل است');
  const local=await localVault(name);
  const bytes=await accessMaterial(local,secret);
  try{
   const check=await credentialSession(name,bytes,local.credentials);
   if(check.token!==v.token)throw Error('رمز اشتباه است.');
   await unseal(check,local.payload);
   if(locking||session!==v)throw Error('برنامه قفل است');
  }finally{bytes.fill(0)}
 })
}
export async function setCloudAppLock(currentSecret,nextSecret){
 return serial(async()=>{
  const v=session;
  if(locking||!(v?.url||v?.pausedUrl))throw Error('حساب در دسترس نیست.');
  const local=await localVault(v.name);
  const bytes=await accessMaterial(local,currentSecret);
  try{
   const check=await credentialSession(v.name,bytes,local.credentials);
   if(check.token!==v.token)throw Error('رمز اشتباه است.');
   await unseal(check,local.payload);
   const policy={url:local.url||local.pausedUrl,generation:local.credentials?.generation||null};
   if(nextSecret===null)policy.device=await wrapDeviceMaterial(v.name,bytes);
   else policy.record=await makeAppCredentials(v.name,nextSecret,bytes);
   if(locking||session!==v)throw Error('برنامه قفل است');
   await revokeDeviceSession(v.name);
   await deleteFile('biometry:'+v.name);
   await putFile(accessKey(v.name),policy);
   v.noAppLock=!!policy.device;
  }finally{bytes.fill(0)}
 })
}
export async function openWithAppLock(name,url,password,automatic=false){
 name=canonicalName(name);url=endpoint(url);
 const book=await openVault(async()=>{
  const local=await localVault(name);
  if(!local||local.url!==url||!(local.url||local.pausedUrl))throw Error('حساب در دسترس نیست.');
  if(automatic&&url&&navigator.onLine!==false){
   const remote=await descriptor(name,url);
   if(remote&&(remote.credentials?.generation||null)!==(local.credentials?.generation||null)){
    await deleteFile(accessKey(name));
    throw Error('رمز عبور حساب ابری تغییر کرده است. دوباره وارد شوید.')
   }
  }
  const bytes=await accessMaterial(local,password,automatic);
  try{
   const v=await credentialSession(name,bytes,local.credentials);
   v.noAppLock=automatic;
   return v
  }finally{bytes.fill(0)}
 },url,'','login');
 if(!automatic&&gateKey){
  const local=await localVault(name),bytes=await accessMaterial(local,password);
  try{await putFile(gateSlot(name),await gateAccount(local,bytes,gateKey))}finally{bytes.fill(0)}
 }
 if(!automatic)await refreshDeviceSession().catch(()=>clearDeviceActivity(name));
 return book;
}

// The device credential never enters the vault, sync payload or portable backup.
// Enrolment and removal rewrap all auto-open keys in one IndexedDB transaction.
export const DEVICE_LOCK = ':moneybox-device-lock-v1:';
const gateSlot = name => DEVICE_LOCK + 'account:' + name;
let gateKey,gateGeneration;
export const gateOpen = () => !!gateKey;
export async function gateEnabled(){return !!await read(DEVICE_LOCK)}
const importGate = bytes => crypto.subtle.importKey('raw',bytes.subarray(0,32),'AES-GCM',false,['encrypt','decrypt']);
async function gateWrap(name,bytes,key){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 return {protected:true,iv,cipher:await crypto.subtle.encrypt(deviceParams(name,iv),key,bytes)}
}
export async function enterDevice(secret){
 const record=await read(DEVICE_LOCK);
 const bytes=await openCredentials(DEVICE_LOCK,record,'password',secret);
 try{
  const key=await importGate(bytes);
  if((await read(DEVICE_LOCK))?.generation!==record.generation)throw Error('رمز برنامه تغییر کرد.');
  gateKey=key;gateGeneration=record.generation
 }finally{bytes.fill(0)}
}
export function leaveDevice(){gateKey=undefined;gateGeneration=undefined}
async function gateBatch(items,expected,removed=[]){
 const database=await db();
 await new Promise((resolve,reject)=>{
  const tx=database.transaction('state','readwrite'),store=tx.objectStore('state');
  const check=store.get(DEVICE_LOCK);
  check.onsuccess=()=>{
   if(check.result?.generation!==expected){tx.abort();return}
   try{
    for(const name of removed)deleteProfileData(store,name)
    for(const [id,data] of items)data==null?store.delete(id):store.put(data,id)
   }catch{tx.abort()}
  };
  tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('تنظیمات قفل تغییر کرده است.'));
 })
}
const binding=local=>JSON.stringify([local.name,local.url||local.pausedUrl||'',local.credentials?.generation||null]);
async function gateAccount(local,bytes,key){
 return {binding:binding(local),wrapped:await gateWrap(binding(local),bytes,key)}
}
async function saveDeviceAccess(v,bytes){
 const device=gateKey?await gateWrap(v.name,bytes,gateKey):await wrapDeviceMaterial(v.name,bytes);
 if(session!==v||locking||(await read(DEVICE_LOCK))?.generation!==gateGeneration)return;
 await putFile(accessKey(v.name),{url:v.url||v.pausedUrl,generation:v.credentials?.generation||null,device});
 v.noAppLock=true
}
async function cacheGateAccount(v,password){
 if(!v||v.device||!password||(!gateKey&&!v.url&&!v.pausedUrl))return;
 const local=await localVault(v.name);
 const bytes=local.credentials?await openCredentials(v.name,local.credentials,'password',password):await deriveMaterial(v.name,password);
 try{
  if((await sessionFromMaterial(v.name,bytes)).token!==v.token)throw Error('رمز حساب معتبر نیست.');
  if(local.url||local.pausedUrl){
   // Never replace a separately configured legacy PIN without its owner opting in.
   const previous=await read(accessKey(v.name));
   if(!matchesAccount(previous,local)||!previous.record){
    await saveDeviceAccess(v,bytes);
    return
   }
  }
  if(!gateKey)return;
  const row=await gateAccount(local,bytes,gateKey);
  if(session===v&&gateKey&&!locking)await putFile(gateSlot(v.name),row)
 }finally{bytes.fill(0)}
}
export async function openKnownAccount(name,url){
 if(!gateKey)return false;
 const local=await localVault(name),row=await read(gateSlot(name));
 if(!local||local.url!==url||!row||row.binding!==binding(local))return false;
 try{
  await openVault(async()=>{
   const bytes=await deviceMaterial(binding(local),row.wrapped);
   try{
    if(url&&navigator.onLine!==false){
     const remote=await descriptor(name,url);
     if(remote&&(remote.credentials?.generation||null)!==(local.credentials?.generation||null))throw Error('رمز حساب تغییر کرده است.');
    }
    return await credentialSession(name,bytes,local.credentials)
   }finally{bytes.fill(0)}
  },url,'','login');
  return true
 }catch{return false}
}
export function configureDevice({secret,password,code,accountPassword,recover=false}){
 return serial(async()=>{
  const active=session,previous=await read(DEVICE_LOCK);
  if(locking||(!recover&&!active)||(recover&&(!previous||!password||active)))throw Error('امکان تغییر قفل وجود ندارد.');
  if(!recover&&previous?.generation!==gateGeneration)throw Error('برنامه را دوباره باز کنید.');
  if(!previous&&(!password||gateKey))throw Error('رمز برنامه را وارد کنید.');
  const bytes=previous?await openCredentials(DEVICE_LOCK,previous,recover?'recovery':'password',secret):crypto.getRandomValues(new Uint8Array(64));
  try{
   const key=await importGate(bytes);
   const next=password?await makeCredentials(DEVICE_LOCK,password,code,bytes):null;
   const items=[[DEVICE_LOCK,next],['biometry:'+DEVICE_LOCK,null]];
   let activeDevice;
   if(!previous||!next){
    const copyDevice=await read(COPY_KEY)
    if(copyDevice){
     const raw=await deviceMaterial(COPY_KEY,copyDevice)
     try{items.push([COPY_KEY,next?await gateWrap(COPY_KEY,raw,key):await wrapDeviceMaterial(COPY_KEY,raw)])}
     finally{raw.fill(0)}
    }
    const profiles=(await profile()).list
    const saved=await read(OLD)||[]
    const state=await read(LINK)
    if(state){
     const keyName=LINK+state.name,raw=await deviceMaterial(keyName,state.device)
     try{items.push([LINK,{...state,device:next?await gateWrap(keyName,raw,key):await wrapDeviceMaterial(keyName,raw)}])}finally{raw.fill(0)}
    }
    for(const p of [...profiles,...saved.flatMap(a=>a.rows)]){
     const local=await localVault(p.name);
     if(!local)throw Error('اطلاعات حساب در دسترس نیست.');
     const access=await read(accessKey(p.name));
     items.push([resumeKey(p.name),null],[gateSlot(p.name),null]);
     const d=local.device||access?.device;
     if(d){
      const raw=await deviceMaterial(p.name,d);
      try{
       const device=next?await gateWrap(p.name,raw,key):await wrapDeviceMaterial(p.name,raw);
       if(local.device){
        items.push(['vault:'+p.name,{...local,device}]);
        if(p.name===active.name)activeDevice=device
       }else items.push([accessKey(p.name),{...access,device}])
      }finally{raw.fill(0)}
     }else if(next&&active.name===p.name){
      const raw=await accessMaterial(local,accountPassword);
      try{
       if((await sessionFromMaterial(p.name,raw)).token!==active.token)throw Error('رمز حساب درست نیست.');
       items.push([gateSlot(p.name),await gateAccount(local,raw,key)])
      }finally{raw.fill(0)}
     }
    }
   }
   if(locking||session!==active)throw Error('برنامه قفل است.');
   await gateBatch(items,previous?.generation);
   if(activeDevice)active.device=activeDevice;
   if(link)link=await read(LINK);
   gateKey=next&&!recover?key:undefined;gateGeneration=gateKey?next.generation:undefined;
   window.dispatchEvent(new Event('mb-lock-policy'))
  }finally{bytes.fill(0)}
 })
}
export async function needsMerge(){
 const book=await withQueue(session,current);
 return !equalBooks(book,seedDefaultAccounts(validateBook(emptyBook())))||!!book.smsQueue?.length
}
// Restore a separate profile without signing out or writing over an existing vault.
export async function restoreSeparate(file,secret,byCode,newPassword){
 const active=session;
 if(!active||locking)throw Error('برنامه قفل است.');
 return serial(async()=>{
  if(!active||active!==session||locking)throw Error('برنامه قفل است.');
  if(file?.format!=='sba-encrypted-v1'||typeof file.name!=='string')throw Error('فایل معتبر نیست.');
  const name=canonicalName(file.name);
  if(!/^[a-z0-9._-]{3,64}$/.test(name)||name!==file.name)throw Error('نام حساب معتبر نیست.');
  if(await localVault(name)||(await profile()).list.some(p=>p.name===name))throw Error('این حساب قبلاً روی دستگاه وجود دارد. از بازیابی در حساب فعلی استفاده کنید.');
  let credentials=file.credentials;
  if(byCode&&!credentials?.recovery)throw Error('این فایل کد بازیابی ندارد.');
  const bytes=credentials?await openCredentials(name,credentials,byCode?'recovery':'password',secret):await deriveMaterial(name,secret);
  try{
   const v=await sessionFromMaterial(name,bytes),book=await unseal(v,file.payload),rows=[];
   for(const a of attachmentRefs(book)){
    const payload=file.files?.[a.id];if(!payload)throw Error('پیوست پیدا نشد.');
    const data=await unsealAttachment(v,a,payload);data.fill(0);
    rows.push({key:attachmentKey(v,a.id),row:{payload,uploaded:false}})
   }
   if(session.device){
    const targetName='local-'+crypto.randomUUID(),material=crypto.getRandomValues(new Uint8Array(64))
    try{
     const target=await sessionFromMaterial(targetName,material),device=await wrapHere(targetName,material)
     const files=await stageFiles(target,await rekeyFiles(v,target,book,file.files),book)
     let title='بازیابی '+new Date().toLocaleString('fa-IR')+' '+targetName.slice(-4)
     if(!/^(backup|local)-/.test(name)&&name.length<=40){
      const known=(await profile()).list.map(p=>(profileTitle(p.name)||'MONEYBOX').toLowerCase())
      if(!known.includes(name.toLowerCase()))title=name
     }
     guard()
     await write({name:targetName,url:'',device,payload:await seal(target,book)},[...files,{key:'profile-label:'+targetName,row:title}])
     profileLabels.set(targetName,title);queueCollection();return {name:targetName,url:''}
    }finally{material.fill(0)}
   }
   if(byCode)credentials=await makeCredentials(name,newPassword,secret,bytes);
   const target={name,url:'',payload:file.payload,...(credentials?{credentials}:{})};
   if(gateKey)rows.push({key:gateSlot(name),row:await gateAccount(target,bytes,gateKey)});
   if(active!==session||locking)throw Error('برنامه قفل است.');
   await write(target,rows);
   const restored=await credentialSession(name,bytes,credentials);
   return {name,url:'',openRestored:()=>openVault(async()=>restored,'','','login')}
  }finally{bytes.fill(0)}
 })
}

// A single authenticated collection per installation. The cloud key is wrapped
// by the same device policy as the individual, independently encrypted ledgers.
import {checkWorkspace,reconcile,pack,unpack} from './workspace.mjs'
const LINK='moneybox:collection:1', OLD='moneybox:previous:1', REMOVED='moneybox:removed'
let link,archives=[],remoteRemoved=false
export function workspaceSync(){
 return {username:link?.name||'',active:!!link&&!link.paused,paused:!!link?.paused,last:link?.last||0,removed:remoteRemoved}
}
export function archivedAccounts(){return archives.map(({created,rows})=>({created,names:rows.map(r=>r.label)}))}
function publishLink(next){
 link=next
 window.dispatchEvent(new Event('mb-collection'))
}
export async function acknowledgeRemoval(){await deleteFile(REMOVED);remoteRemoved=false}
function guard(){
 if(!session||locking||!session.device)throw Error('ابتدا حساب مالی این دستگاه را باز کنید.')
}
const wrapHere=(name,raw)=>gateKey?gateWrap(name,raw,gateKey):wrapDeviceMaterial(name,raw)
async function loadCollection(){
 archives=await read(OLD)||[]
 remoteRemoved=!!await read(REMOVED)
 link=await read(LINK)
 if(link&&!session.device)throw Error('ابتدا از حساب کاربری خارج شوید.')
}
async function cloudSession(state=link){
 guard()
 if(!state)throw Error('وارد حساب کاربری شوید.')
 const raw=await deviceMaterial(LINK+state.name,state.device)
 try{return {...await sessionFromMaterial(state.name,raw),url:state.url}}finally{raw.fill(0)}
}
async function localEntry(name){
 const row=await localVault(name)
 if(!row?.device||row.url||row.pausedUrl)throw Error('یک حساب قدیمی با رمز جداگانه روی دستگاه وجود دارد. ابتدا پشتیبان آن را به یک حساب محلی منتقل کنید.')
 const raw=await deviceMaterial(name,row.device)
 try{
  const v={...await sessionFromMaterial(name,raw),device:row.device,url:''}
  const book=await withQueue(v,await unseal(v,row.payload))
  return {v,book,label:profileTitle(name)||'MONEYBOX'}
 }finally{raw.fill(0)}
}
async function localCollection(state){
 const rows=await profile(),entries=new Map(),accounts=[]
 for(const {name} of rows.list){
  const row=await localEntry(name),base=state?.members.find(m=>m.name===name)
  const id=base?.id||await read(identity(name))||name.slice(6)
  entries.set(id,row)
  accounts.push({id,epoch:state?.resets?.[id]||base?.epoch||id,label:row.label,book:row.book})
 }
 return {doc:checkWorkspace({format:'moneybox-collection-v1',accounts}),entries}
}
async function stageCollection(doc,entries,cloud,state,extra=[]){
 const items=[...extra],members=[],directory=[]
 let selected
 for(const a of doc.accounts){
  const prev=entries.get(a.id)
  let v=prev?.v
  if(!v){
   const name='local-'+crypto.randomUUID(),raw=crypto.getRandomValues(new Uint8Array(64))
   try{v={...await sessionFromMaterial(name,raw),url:'',device:await wrapHere(name,raw)}}finally{raw.fill(0)}
  }
  for(const file of attachmentRefs(a.book)){
   const key=attachmentKey(v,file.id)
   if(prev&&await read(key))continue
   const response=await attachmentRequest(cloud,'GET',file.id)
   const bytes=await unsealAttachment(cloud,file,response.payload)
   try{items.push([key,{payload:await sealAttachment(v,file,bytes),uploaded:false}])}finally{bytes.fill(0)}
  }
  const name=v.name
  if(!prev||!equalBooks(prev.book,a.book)||!equalBooks(await unseal(v,(await localVault(name)).payload),a.book)){
   items.push(['vault:'+name,{name,url:'',device:v.device,payload:await seal(v,a.book)}])
  }
  if(!prev||prev.label!==a.label)items.push(['profile-label:'+name,a.label])
  items.push([smsKey(v),null])
  items.push([identity(name),a.id])
  members.push({name,id:a.id,label:a.label,epoch:a.epoch})
  directory.push({name,url:''})
  if(!selected||name===session.name)selected={v,book:a.book}
 }
 const next={...state,members,last:Date.now(),resets:{},pendingFiles:false}
 items.push([LINK,next],['directory',directory],['lastProfile',selected.v.name],[REMOVED,null])
 return async()=>{
  guard()
  const switched=session.name!==selected.v.name
  await gateBatch(items,gateGeneration)
  const old=items.find(([k])=>k===OLD)
  if(old)archives=old[1]
  remoteRemoved=false
  for(const member of members)profileLabels.set(member.name,member.label)
  if(switched)session=selected.v
  current=selected.book;lastSuccess=next.last;pendingSince=0
  publishLink(next);changed();emit('synced')
  window.dispatchEvent(new Event('mb-profile-label'))
  if(switched)window.dispatchEvent(new CustomEvent('mb-current-account',{detail:session.name}))
 }
}
async function sendFiles(v,entries,doc,known){
 const present=new Set(known?.accounts.flatMap(a=>attachmentRefs(a.book).map(f=>f.id)))
 for(const a of doc.accounts)for(const f of attachmentRefs(a.book)){
  if(present.has(f.id))continue
  const from=entries.get(a.id)?.v
  if(!from)throw Error('پیوست حساب روی دستگاه پیدا نشد.')
  const bytes=await unsealAttachment(from,f,(await getAttachment(from,f)).payload)
  try{
   try{await attachmentRequest(v,'PUT',f.id,await sealAttachment(v,f,bytes))}
   catch(e){
    if(e.status!==409)throw e
    const saved=await attachmentRequest(v,'GET',f.id)
    ;(await unsealAttachment(v,f,saved.payload)).fill(0)
   }
  }finally{bytes.fill(0)}
  present.add(f.id)
 }
}
function armCollection(){
 clearInterval(timer)
 timer=setInterval(autoSync,300000)
 window.addEventListener('online',online);document.addEventListener('visibilitychange',visible)
}
async function credentialsFor(name,url,secret,kind='password'){
 let d
 try{d=await credentialRequest(name,url)}catch(e){if(e.status===404)throw Error('حساب کاربری پیدا نشد.');throw e}
 if(!d.credentials)throw Error('حساب کاربری پیدا نشد.')
 return remoteCredentialMaterial(name,url,d.credentials,kind,secret)
}
function archiveRows(rows){
 return [...rows.values()].map(({v,label})=>({name:v.name,label}))
}
export function connectWorkspace({name,password,url,create,code,verification}){
 return serial(async()=>{
  guard()
  if(link)throw Error('ابتدا از حساب کاربری فعلی خارج شوید.')
  name=canonicalName(name);url=endpoint(url)
  if(!url||navigator.onLine===false)throw Error('اتصال به اینترنت لازم است.')
  const auth=create?{material:crypto.getRandomValues(new Uint8Array(64))}:await credentialsFor(name,url,password)
  const raw=auth.material
  try{
   const v={...await sessionFromMaterial(name,raw),url}
   const state={name,url,device:await wrapHere(LINK+name,raw),paused:false,members:[]}
   if(create){
    if(!verification||password.length<8)throw Error('رمز عبور و تأیید امنیتی را بررسی کنید.')
    const record=await makeCredentials(name,password,code,raw)
    const {entries,doc}=await localCollection()
    const payload=await pack(v,doc)
    const commit=await stageCollection(doc,entries,v,state)
    guard()
    try{await request(v,'POST',{record,payload},verification)}
    catch(e){if(e.status===409)throw Error('این نام کاربری قبلاً ثبت شده است.');throw e}
    // Remember the authenticated registration before sending any large files.
    const pending={...state,pendingFiles:true,members:doc.accounts.map(({id,epoch,label})=>({id,epoch,label,name:entries.get(id).v.name}))}
    await gateBatch([[LINK,pending]],gateGeneration)
    publishLink(pending);armCollection()
    await sendFiles(v,entries,doc)
    await commit()
   }else{
    const remote=await request(v,'GET')
    const doc=await unpack(v,remote.payload)
    const previous=await localCollection()
    for(const {book,v:from} of previous.entries.values())for(const f of attachmentRefs(book)){
      const row=await getAttachment(from,f);(await unsealAttachment(from,f,row.payload)).fill(0)
    }
    const prior=[{created:Date.now(),rows:archiveRows(previous.entries)},...archives]
    const commit=await stageCollection(doc,new Map(),v,state,[[OLD,prior]])
    await commit();armCollection()
   }
  }finally{raw.fill(0)}
 })
}
async function forgetLink(removed=false){
 guard()
 const live=new Set((await profile()).list.map(p=>p.name))
 const identities=link.members.filter(m=>live.has(m.name)).map(m=>[identity(m.name),m.id])
 await gateBatch([...identities,[LINK,null],[REMOVED,removed||null]],gateGeneration)
 clearInterval(timer);clearTimeout(flushTimer);flushTimer=undefined
 window.removeEventListener('online',online);document.removeEventListener('visibilitychange',visible)
 remoteRemoved=removed;publishLink(null);emit('local')
}
async function refreshCollection(resume=false){
 guard()
 if(!link||link.paused&&!resume)throw Error('همگام‌سازی فعال نیست.')
 const v=await cloudSession()
 const local=await localCollection(link)
 for(let i=0;i<4;i++){
  let remote
  try{remote=await request(v,'GET')}
  catch(e){
   if(e.vaultMissing){await forgetLink(true);return}
   if(e.status===401)throw Error('رمز حساب کاربری تغییر کرده است. از حساب خارج شوید و دوباره وارد شوید.')
   throw e
  }
  const doc=await unpack(v,remote.payload)
  const next=reconcile(local.doc,doc,link.members)
  const extra=[]
  // Keep data displaced by a remote reset or deletion in a device-only archive.
  const lost=local.doc.accounts.filter(a=>!next.accounts.some(b=>a.id===b.id&&a.epoch===b.epoch))
  const staged=new Map(local.entries)
  if(lost.length){
   extra.push([OLD,[{created:Date.now(),rows:archiveRows(lost.map(a=>local.entries.get(a.id)))},...archives]])
   for(const a of lost)staged.delete(a.id)
  }
  const commit=await stageCollection(next,staged,v,{...link,paused:false},extra)
  await sendFiles(v,local.entries,next,link.pendingFiles?null:doc)
  guard()
  if(JSON.stringify(next)!==JSON.stringify(doc)){
   try{await request(v,'PUT',{revision:remote.revision,payload:await pack(v,next)})}
   catch(e){if(e.status===409)continue;throw e}
  }
  await commit()
  return {v,doc:next}
 }
 throw Error('اطلاعات در دستگاه دیگری تغییر کرد. دوباره تلاش کنید.')
}
export function workspaceAction(action,password){
 return serial(async()=>{
  guard()
  if(!link)throw Error('حساب کاربری متصل نیست.')
  if(action==='disconnect')return forgetLink()
  if(action==='pause'){
   const next={...link,paused:true}
   await gateBatch([[LINK,next]],gateGeneration);publishLink(next);emit('local');return
  }
  if(action==='resume'||action==='sync'){
   await refreshCollection(action==='resume');return
  }
  if(action!=='delete')throw Error('درخواست نامعتبر است.')
  const v=await cloudSession(),auth=await credentialsFor(v.name,v.url,password)
  try{
   if((await sessionFromMaterial(v.name,auth.material)).token!==v.token)throw Error('دوباره وارد حساب کاربری شوید.')
   const remote=await request(v,'GET')
   await unpack(v,remote.payload)
   guard()
   await remoteStorage(v,'erase','POST',remote.revision)
   await forgetLink()
  }finally{auth.material.fill(0)}
 })
}
export function updateWorkspaceSecret({mode,name,url,secret,password,code}){
 return serial(async()=>{
  guard()
  const recover=mode==='recover'
  if(!recover){name=link.name;url=link.url}
  name=canonicalName(name);url=endpoint(url)
  const {record,material}=await credentialsFor(name,url,secret,recover?'recovery':'password')
  const raw=rotateMaterial(material)
  try{
   const v={...await sessionFromMaterial(name,material),url}
   if(!recover&&(await cloudSession()).token!==v.token)throw Error('دوباره وارد حساب کاربری شوید.')
   const remote=await request(v,'GET')
   const doc=await unpack(v,remote.payload)
   const next=await sessionFromMaterial(name,raw)
   const updated=await makeCredentials(name,mode==='replace'?secret:password,code,raw)
   const payload=await pack(next,doc)
   const state=recover?null:{...link,device:await wrapHere(LINK+name,raw)}
   guard()
   await credentialRequest(name,url,'PUT',v.token,{expectedGeneration:record.generation,expectedRevision:remote.revision,record:updated,newToken:next.token,payload})
   if(state){await gateBatch([[LINK,state]],gateGeneration);publishLink(state)}
  }finally{material.fill(0);raw.fill(0)}
 })
}
function activeMember(){
 const a=link?.members.find(m=>m.name===session?.name)
 if(!a)throw Error('ابتدا همگام‌سازی را انجام دهید.')
 return a
}
const historyPath=m=>'history/'+m.id.replaceAll('-','')
async function cloudCopy(v,id){
 if(!/^\d{13}$/.test(String(id)))throw Error('شناسه نسخه نامعتبر است.')
 const r=await remoteStorage(v,'history/'+id)
 const doc=await unpack(v,r.payload)
 return {doc,bytes:async(_,f)=>unsealAttachment(v,f,(await attachmentRequest(v,'GET',f.id)).payload)}
}
// Bind a delete to the same device profile and cloud history that supplied the row.
export function deleteHistoryEntry(date, kind) {
 const owner = session, state = link
 return serial(async () => {
  if (!owner || owner !== session || state !== link || locking || !/^\d{13}$/.test(String(date)))
   throw Error('فهرست نسخه‌های ابری را دوباره باز کنید.')
  let vault, path = 'history'
  if (kind === 'standalone' && !state && owner.url) {
   vault = owner
  } else if (state && !state.paused && (kind === 'collection' || kind === 'member')) {
   if (kind === 'member') path = historyPath(activeMember())
   vault = await cloudSession(state)
  } else throw Error('همگام‌سازی فعال نیست.')
  const {revision} = await request(vault,'GET')
  if (owner !== session || state !== link || locking || !Number.isSafeInteger(revision) || revision < 1)
   throw Error('فهرست نسخه‌های ابری را دوباره باز کنید.')
  const result = await remoteStorage(vault, path + '/' + date, 'DELETE', revision)
  if (result?.deleted !== true) throw Error('حذف نسخه ابری تأیید نشد.')
 })
}
export function collectionHistory(save=false){
 return serial(async()=>{
  if(!link||link.paused)throw Error('ابتدا همگام‌سازی را روشن کنید.')
  if(save)await refreshCollection()
  const v=await cloudSession()
  if(save){
   const remote=await request(v,'GET')
   const doc=await unpack(v,remote.payload)
   const local=await localCollection(link)
   if(local.doc.accounts.length!==doc.accounts.length||local.doc.accounts.some(a=>
    !doc.accounts.some(b=>a.id===b.id&&a.label===b.label&&a.epoch===b.epoch&&equalBooks(a.book,b.book))))throw Error('حساب‌ها تغییر کرده‌اند. دوباره همگام کنید.')
   await remoteStorage(v,'history','POST',remote.revision)
  }
  // Read encrypted titles in pairs to bound network and memory use.
  const dates=(await remoteStorage(v,'history')).dates
  const rows=[]
  for(let i=0;i<dates.length;i+=2){
   const pair=await Promise.all(dates.slice(i,i+2).map(async date=>{
    const {doc}=await cloudCopy(v,date)
    return {date:Number(date),names:doc.accounts.map(a=>a.label)}
   }))
   rows.push(...pair)
  }
  const member=link.members.find(m=>m.name===session.name)
  if(member){
   for(const date of (await remoteStorage(v,historyPath(member))).dates)
    rows.push({date:Number(date),legacy:true})
  }
  return rows
 })
}
async function restoreBook(book,method,rows=[]){
 if(method==='merge'){
  for(const row of rows)await putFile(row.key,row.row)
  return saveInside(book)
 }
 if(method!=='replace'||session.url||session.pausedUrl)throw Error('جایگزینی برای این حساب قدیمی امکان‌پذیر نیست.')
 const items=rows.map(({key,row})=>[key,row])
 const v=session
 const next=validateBook(book)
 const local=await localVault(v.name)
 items.push(['vault:'+v.name,{...local,payload:await seal(v,next)}],[smsKey(v),null])
 let state
 if(link){
  const m=link.members.find(m=>m.name===v.name)
  if(m){
   state={...link,resets:{...link.resets,[m.id]:crypto.randomUUID()}}
   items.push([LINK,state])
  }
 }
 if(locking)throw Error('برنامه قفل است.')
 await gateBatch(items,gateGeneration)
 if(state)publishLink(state)
 current=next;changed();queueCollection()
 return current
}
export async function restoreSnapshot(source,id,method){
 const v=session
 if(!v||locking)throw Error('برنامه قفل است.')
 if(source==='local'&&isFull(id))return serial(async()=>applyFull(await loadFull(id),method))
 if(source==='collection')return serial(async()=>{
  if(!link||link.paused||v!==session)throw Error('همگام‌سازی فعال نیست.')
  return applyFull(await cloudCopy(await cloudSession(),id),method)
 })
 // Read before the safety copy can evict the oldest snapshot.
 const file=source==='local'?JSON.parse(await readLocalBackup(id)):null
 if(session!==v||!await createLocalBackup(true))throw Error('پشتیبان‌گیری در جریان است. دوباره تلاش کنید.')
 if(source==='local'){
  if(session!==v)throw Error('حساب مالی تغییر کرد.')
  return importBackup(file,method)
 }
 return serial(async()=>{
  if(!link||link.paused||v!==session||!/^\d{13}$/.test(id))throw Error('نسخه در دسترس نیست.')
  const member=activeMember(),cloud=await cloudSession()
  const r=await remoteStorage(cloud,historyPath(member)+'/'+id)
  const book=(await unpack(cloud,r.payload)).accounts.find(a=>a.id===member.id)?.book
  if(!book)throw Error('حساب در این نسخه پیدا نشد.')
  const rows=await stageFiles(v,await rekeyRemote(cloud,v,book),book)
  return restoreBook(book,method,rows)
 })
}
async function rekeyRemote(v,to,book){
 const source={}
 for(const a of attachmentRefs(book))source[a.id]=(await attachmentRequest(v,'GET',a.id)).payload
 return rekeyFiles(v,to,book,source)
}
function queueCollection(){
 if(link&&!link.paused){emit('pending');schedule()}
}
// A displaced group owns separate device vaults. Check every reference in
// the same transaction as the removal, even when the display names match.
export function deleteArchive(created){
 const active=session,group=archives.find(a=>a.created===created)
 return serial(async()=>{
  guard()
  if(!group||session!==active||!archives.includes(group))throw Error('نسخه پشتیبان در دسترس نیست.')
  const names=group.rows.map(row=>row.name)
  const next=archives.filter(a=>a!==group)
  const d=await db()
  await new Promise((resolve,reject)=>{
   const tx=d.transaction('state','readwrite'),store=tx.objectStore('state')
   const saved=store.get(OLD),directory=store.get('directory'),legacy=store.get('vault')
   const linked=store.get(LINK),gate=store.get(DEVICE_LOCK)
   gate.onsuccess=()=>{
    const keep=new Set([active.name,legacy.result?.name,...(directory.result||[]).map(r=>r.name),
     ...(linked.result?.members||[]).map(r=>r.name),...next.flatMap(a=>a.rows.map(r=>r.name))])
    if(locking||session!==active||gate.result?.generation!==gateGeneration||
       JSON.stringify(saved.result)!==JSON.stringify(archives)||next.some(a=>a.created===created)||
       names.some(name=>!/^local-[0-9a-f-]{36}$/.test(name)||keep.has(name))){
     tx.abort();return
    }
    for(const name of names)deleteProfileData(store,name)
    if(next.length)store.put(next,OLD)
    else store.delete(OLD)
   }
   tx.oncomplete=resolve
   tx.onabort=()=>reject(tx.error||Error('وضعیت حساب‌ها تغییر کرده است. برنامه را دوباره باز کنید.'))
  })
  archives=next
  names.forEach(clearProfilePreferences)
  notifyBackup()
 })
}
// Preserve pre-login vaults under their original device encryption. Exports
// contain only password-encrypted portable backups, never device keys.
export function exportArchive(created,password){
 return serial(async()=>{
  guard()
  const group=archives.find(x=>x.created===created)
  if(!group||password.length<8)throw Error('رمز فایل باید حداقل ۸ کاراکتر باشد.')
  if(group.rows.length>100)throw Error('بیش از ۱۰۰ حساب در این مجموعه وجود دارد.')
  const files=[]
  for(const {name,label} of group.rows){
   const {v,book}=await localEntry(name)
   const target=await derive('backup-'+crypto.randomUUID(),password)
   files.push({name:target.name,payload:await seal(target,{...book,archiveLabel:label}),files:await rekeyFiles(v,target,book)})
  }
  const data=JSON.stringify({format:'moneybox-archive-v1',accounts:files})
  if(new TextEncoder().encode(data).length>MAX_BACKUP)throw Error('حجم فایل از سقف مجاز بیشتر است.')
  return data
 })
}
export function restoreArchive(file,password){
 return serial(async()=>{
  guard()
  if(file?.format!=='moneybox-archive-v1'||!Array.isArray(file.accounts)||!file.accounts.length||file.accounts.length>100)throw Error('فایل نامعتبر است.')
  const {list}=await profile(),items=[]
  const names=new Set(list.map(p=>(profileTitle(p.name)||'MONEYBOX').toLowerCase()))
  for(const entry of file.accounts){
   const from=await derive(entry.name,password),book=await unseal(from,entry.payload)
   const {archiveLabel}=book
   delete book.archiveLabel
   const original=String(archiveLabel||'حساب').replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,32)||'حساب'
   let label=original,i=1
   while(names.has(label.toLowerCase()))label=original+' '+(++i)
   names.add(label.toLowerCase())
   const name='local-'+crypto.randomUUID(),raw=crypto.getRandomValues(new Uint8Array(64))
   try{
    const v=await sessionFromMaterial(name,raw),device=await wrapHere(name,raw)
    items.push(['vault:'+name,{name,url:'',device,payload:await seal(v,book)}],['profile-label:'+name,label])
    const files=await rekeyFiles(from,v,book,entry.files)
    for(const f of await stageFiles(v,files,book))items.push([f.key,f.row])
    list.push({name,url:''})
   }finally{raw.fill(0)}
  }
  guard();await gateBatch([...items,['directory',list]],gateGeneration);queueCollection()
 })
}
