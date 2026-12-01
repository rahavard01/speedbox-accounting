export const backupIntervals=[1,6,12,24,168],backupRetention=[3,5,7,10];
export function backupPreferences(name){try{const p=JSON.parse(localStorage.getItem('moneybox-backup:'+name)||'{}');return {enabled:p.enabled!==false,interval:backupIntervals.includes(p.interval)?p.interval:24,retention:backupRetention.includes(p.retention)?p.retention:7}}catch{return {enabled:true,interval:24,retention:7}}}
export function updateBackupPreferences(name,p){const clean={enabled:p.enabled===true,interval:backupIntervals.includes(p.interval)?p.interval:24,retention:backupRetention.includes(p.retention)?p.retention:7};localStorage.setItem('moneybox-backup:'+name,JSON.stringify(clean));return clean}
export const backupDue=(last,interval,now=Date.now())=>!last||now-last>=interval*3600000;
