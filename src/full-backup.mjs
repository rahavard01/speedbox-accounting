// One authenticated index, then bounded, individually encrypted JSON records.
// A Blob keeps attachments out of a single, potentially very large JS string.
import {emptyBook} from './core.mjs'
import {seal,unseal,derive,mergeBooks,equalBooks} from './vault.mjs'
import {attachmentRefs,sealAttachment,unsealAttachment} from './attachments.mjs'
import {checkWorkspace} from './workspace.mjs'

const format='moneybox-full-v2'
const prefix='{"format":"'+format+'","records":[\n'
const invalid=()=>{throw Error('نسخه پشتیبان ناقص یا نامعتبر است.')}
export async function fullFile(file){
 return (await file.slice(0,prefix.length).text())===prefix
}
const scope=(key,nonce,id)=>({...key,id:key.id+':'+format+':'+nonce+':'+id})
export async function encodeFull(source,key){
 const {accounts}=checkWorkspace(source.doc)
 const nonce=crypto.randomUUID()
 const manifest={format,nonce,accounts:accounts.map(({id,epoch,label})=>({id,epoch,label}))}
 const header=await seal(key,{...emptyBook(),manifest})
 const parts=[prefix,JSON.stringify({name:key.name,header})]
 function append(item){
  const line=JSON.stringify(item)
  if(line.length>30001000)throw Error('حجم اطلاعات یک حساب بیش از حد مجاز است.')
  parts.push(',\n',new Blob([line]))
 }
 for(const {id,book} of accounts){
  const target=scope(key,nonce,id)
  const payload=await seal(target,book)
  if(payload.ct.length>30000000)throw Error('حجم اطلاعات یک حساب بیش از حد مجاز است.')
  append(payload)
  for(const a of attachmentRefs(book)){
   const data=await source.bytes(id,a)
   try{append(await sealAttachment(target,a,data))}finally{data.fill(0)}
  }
 }
 return new Blob([...parts,'\n]}'],{type:'application/json'})
}

// Index lines by byte offsets. Only read an attachment when needed.
async function offsets(file){
 if(!await fullFile(file)||await file.slice(-3).text()!=='\n]}')invalid()
 const rows=[]
 let start=prefix.length
 for(let pos=start;pos<file.size-3;pos+=1048576){
  const chunk=new Uint8Array(await file.slice(pos,Math.min(pos+1048576,file.size-3)).arrayBuffer())
  for(let i=chunk.indexOf(10);i!==-1;i=chunk.indexOf(10,i+1)){
   if(pos+i-start<24||rows.length>=1000000)invalid()
   rows.push(file.slice(start,pos+i))
   start=pos+i+1
  }
  if(pos+chunk.length-start>30001001)invalid()
 }
 rows.push(file.slice(start,file.size-3))
 return async index=>{
  const part=rows[index]
  if(index===-1)return rows.length
  if(!part||part.size>30001001)invalid()
  const line=await part.text()
  const last=index===rows.length-1
  if(!last&&!line.endsWith(','))invalid()
  try{return JSON.parse(last?line:line.slice(0,-1))}catch{invalid()}
 }
}
export async function decodeFull(file,secret){
 const record=await offsets(file)
 const {name,header}=await record(0)
 if(typeof secret==='string'&&!/^backup-[a-f0-9-]{36}$/.test(name))invalid()
 const key=typeof secret==='string'?await derive(name,secret):secret
 if(!key||key.name!==name)invalid()
 const {manifest}=await unseal(key,header)
 if(manifest?.format!==format||!Array.isArray(manifest.accounts))invalid()
 const accounts=[],files=new Map()
 let i=1
 for(const {id,epoch,label} of manifest.accounts){
  const v=scope(key,manifest.nonce,id)
  const book=await unseal(v,await record(i++))
  accounts.push({id,epoch,label,book})
  for(const a of attachmentRefs(book))files.set(id+':'+a.id,{v,index:i++})
 }
 if(i!==await record(-1))invalid()
 const doc=checkWorkspace({format:'moneybox-collection-v1',accounts})
 return {doc,bytes:async(id,a)=>{
  const ref=files.get(id+':'+a.id)
  if(!ref)invalid()
  return unsealAttachment(ref.v,a,await record(ref.index))
 }}
}

// Same titles are not proof that two financial accounts are the same.
export function restoredCollection(current,saved,method){
 checkWorkspace(current);checkWorkspace(saved)
 if(method==='replace')return {...saved,accounts:saved.accounts.map(a=>({...a,epoch:crypto.randomUUID()}))}
 if(method!=='merge')invalid()
 const accounts=new Map(current.accounts.map(a=>[a.id,a]))
 const names=new Set(current.accounts.map(a=>a.label.normalize('NFC').toLowerCase()))
 for(const a of saved.accounts){
  const old=accounts.get(a.id)
  if(old){
   if(!equalBooks(old.book,a.book))accounts.set(a.id,{...old,book:mergeBooks(old.book,a.book)})
   continue
  }
  let label=a.label,n=1
  while(names.has(label.normalize('NFC').toLowerCase()))label=a.label.slice(0,55)+' ('+(++n)+')'
  names.add(label.normalize('NFC').toLowerCase())
  accounts.set(a.id,{...a,label})
 }
 return checkWorkspace({...current,accounts:[...accounts.values()]})
}
