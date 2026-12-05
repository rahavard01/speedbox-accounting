import {cleanCandidate} from './bank-sms.mjs';
const validId=id=>typeof id==='string'&&/^[a-f0-9]{64}$/.test(id);
export function smsEntryId(id){if(!validId(id))throw Error('شناسه پیامک نامعتبر');return 'sms:'+id}
export function validateSmsQueue(book){
 if(book.smsQueue===undefined)return book;
 if(!Array.isArray(book.smsQueue)||book.smsQueue.length>100000)throw Error('صف پیامک نامعتبر است');
 const ids=new Set();
 for(const x of book.smsQueue){
  if(!x||!validId(x.id)||ids.has(x.id))throw Error('شناسه پیامک نامعتبر است');ids.add(x.id);
  if(x.done===true){if(Object.keys(x).some(k=>!['id','done'].includes(k)))throw Error('تاریخچه پیامک نامعتبر است');continue}
  const a=cleanCandidate(x,Date.UTC(2100,0,1));
  if(Object.keys(x).some(k=>!['id','kind','amount','receivedAt','account','source','entryId'].includes(k))||x.entryId!==smsEntryId(x.id)||a.account!==x.account||a.source!==x.source)throw Error('صف پیامک نامعتبر است');
 }
 return book
}
export function mergeSmsQueue(a=[],b=[],entries=[]){
 const out=new Map(),posted=new Set(entries.map(e=>e.id));
 for(const x of [...a,...b]){
  const old=out.get(x.id);
  if(x.done||old?.done||posted.has(smsEntryId(x.id))){out.set(x.id,{id:x.id,done:true});continue}
  if(old&&(old.kind!==x.kind||old.amount!==x.amount||old.receivedAt!==x.receivedAt))throw Error('تداخل اطلاعات تراکنش پیامک');
  if(!old||(!old.account&&x.account)||old.account&&x.account&&x.account<old.account)out.set(x.id,x)
 }
 return [...out.values()].sort((a,b)=>a.id.localeCompare(b.id))
}

// Dismiss pending candidates without modifying posted entries or forgetting fingerprints.
export function dismissSmsQueue(book,ids){
 const selected=new Set(ids),queue=book.smsQueue||[];
 const done=queue.filter(row=>!row.done&&selected.has(row.id)).map(row=>({id:row.id,done:true}));
 if(!done.length)return book;
 return {...book,smsQueue:mergeSmsQueue(queue,done,book.entries)}
}
