// Device profile keys are local. Only opaque account IDs and encrypted books cross devices.
import {validateBook} from './core.mjs'
import {mergeBooks} from './vault.mjs'

const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/
export function checkWorkspace(doc){
 if(doc?.format!=='moneybox-collection-v1'||!Array.isArray(doc.accounts)||!doc.accounts.length)
   throw Error('ساختار حساب‌های مالی نامعتبر است.')
 const ids=new Set(),labels=new Set()
 for(const a of doc.accounts){
  if(!a||!uuid.test(a.id)||!uuid.test(a.epoch)||ids.has(a.id)||typeof a.label!=='string'||!a.label.trim()||a.label.length>64||/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(a.label))
    throw Error('شناسه یا نام حساب مالی نامعتبر است.')
  const title=a.label.trim().normalize('NFC').toLowerCase()
  if(labels.has(title))throw Error('دو حساب مالی هم‌نام هستند. نام یکی از آن‌ها را تغییر دهید.')
  ids.add(a.id);labels.add(title);validateBook(a.book)
 }
 return doc
}
export function reconcile(local,remote,base){
 checkWorkspace(local);checkWorkspace(remote)
 const map=rows=>new Map(rows.map(a=>[a.id,a]))
 const old=map(base),mine=map(local.accounts),others=map(remote.accounts)
 const accounts=[]
 for(const id of new Set([...others.keys(),...mine.keys()])){
  const a=mine.get(id),b=others.get(id),prev=old.get(id)
  if(!a||!b){
   // An account absent from one side is deleted only if both sides previously knew it.
   if(!prev)accounts.push(a||b)
   continue
  }
  if(a.epoch!==b.epoch){
   if(!prev||a.epoch!==prev.epoch&&b.epoch!==prev.epoch)throw Error('حساب در دو دستگاه جایگزین شده است. ابتدا یک فایل پشتیبان ذخیره کنید.')
   accounts.push(a.epoch===prev.epoch?b:a)
   continue
  }
  if(prev&&prev.label!==a.label&&prev.label!==b.label&&a.label!==b.label)
   throw Error('نام این حساب در دو دستگاه تغییر کرده است. نام یکسانی انتخاب کنید.')
  accounts.push({id,epoch:b.epoch,label:prev&&a.label!==prev.label?a.label:b.label,book:mergeBooks(a.book,b.book)})
 }
 if(!accounts.length)throw Error('حذف هم‌زمان در دو دستگاه، همه حساب‌ها را حذف می‌کند. ابتدا یک حساب بسازید.')
 return checkWorkspace({format:remote.format,accounts})
}

const enc=new TextEncoder()
const aad=v=>enc.encode('moneybox-collection-v1:'+v.id)
async function transform(bytes,stream){
 const reader=new Blob([bytes]).stream().pipeThrough(stream).getReader()
 let total=0;const chunks=[]
 for(;;){
  const {done,value}=await reader.read()
  if(done)break
  total+=value.length
  if(total>24_000_000){await reader.cancel();throw Error('مجموع اطلاعات حساب‌ها بیش از حد مجاز است.')}
  chunks.push(value)
 }
 return new Uint8Array(await new Blob(chunks).arrayBuffer())
}
function base64(bytes){
 let s=''
 for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192))
 return btoa(s)
}
export async function pack(v,doc){
 const plain=enc.encode(JSON.stringify(checkWorkspace(doc)))
 if(plain.length>24_000_000)throw Error('حجم اطلاعات بیش از حد مجاز است.')
 const bytes=typeof CompressionStream==='function'?await transform(plain,new CompressionStream('gzip')):plain
 const iv=crypto.getRandomValues(new Uint8Array(12))
 const ct=base64(new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(v)},v.key,bytes)))
 if(ct.length>690000)throw Error('حجم اطلاعات حساب‌ها از سقف همگام‌سازی بیشتر است. فایل پشتیبان ذخیره کنید.')
 return {v:1,iv:base64(iv),ct}
}
export async function unpack(v,p){
 if(p?.v!==1||typeof p.ct!=='string'||p.ct.length>690000||p.iv?.length!==16)throw Error('اطلاعات دریافتی نامعتبر است.')
 const bytes=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0))
 const params={name:'AES-GCM',iv:bytes(p.iv),additionalData:aad(v)}
 let data
 for(const key of [v.key,v.legacyKey].filter(Boolean)){
  try{data=new Uint8Array(await crypto.subtle.decrypt(params,key,bytes(p.ct)));break}catch{}
 }
 if(!data)throw Error('باز کردن اطلاعات حساب کاربری ممکن نشد.')
 if(data[0]===31)data=await transform(data,new DecompressionStream('gzip'))
 return checkWorkspace(JSON.parse(new TextDecoder().decode(data)))
}
