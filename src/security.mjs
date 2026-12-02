// Local background-lock preference. No alternate authentication or credential storage.
export const lockDelays=[0,30,60,300,900,-1];
export function securityPreferences(name){try{const p=JSON.parse(localStorage.getItem('moneybox-security:'+name)||'{}');return {delay:lockDelays.includes(p.delay)?p.delay:0}}catch{return {delay:0}}}
export function updateSecurityPreferences(name,p){const clean={delay:lockDelays.includes(p.delay)?p.delay:0};localStorage.setItem('moneybox-security:'+name,JSON.stringify(clean));return clean}

const activityKey=name=>'moneybox-device-activity-v2:'+name;
export function markDeviceActivity(name,now=Date.now()){if(!name)return;localStorage.setItem(activityKey(name),String(now))}
export function clearDeviceActivity(name){if(!name)return;try{localStorage.removeItem(activityKey(name))}catch{}}
export function resumeAllowed(name,now=Date.now()){try{const delay=securityPreferences(name).delay,raw=localStorage.getItem(activityKey(name)),last=Number(raw);return delay!==0&&!!raw&&Number.isSafeInteger(last)&&last>0&&last<=now&&(delay<0||now-last<delay*1000)}catch{return false}}
