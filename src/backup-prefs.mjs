export const backupIntervals=[1,6,12,24,168],backupRetention=[3,5,7,10]
const key='moneybox:device-backup:v2'
export const reminderKey='mb:device-backup-check'
export const exportKey='mb:device-file-export'
const clean=p=>({enabled:p.enabled!==false,interval:backupIntervals.includes(p.interval)?p.interval:24,retention:backupRetention.includes(p.retention)?p.retention:7})
export function backupPreferences(name){
 try{
  const saved=localStorage.getItem(key)
  if(saved)return clean(JSON.parse(saved))
  const old=localStorage.getItem('moneybox-backup:'+name)
  const prefs=clean(JSON.parse(old||'{}'))
  if(name){
   for(const suffix of ['',':remind',':later']){
    const value=localStorage.getItem('mb-first-backup-check:'+name+suffix)
    if(value&&!localStorage.getItem(reminderKey+suffix))localStorage.setItem(reminderKey+suffix,value)
   }
   localStorage.setItem(key,JSON.stringify(prefs))
  }
  return prefs
 }catch{return clean({})}
}
export function updateBackupPreferences(name,p){
 const prefs=clean({...p,enabled:p.enabled===true})
 localStorage.setItem(key,JSON.stringify(prefs))
 return prefs
}
export const backupDue=(last,interval,now=Date.now())=>!last||now-last>=interval*3600000
