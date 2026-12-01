// Local background-lock preference. No alternate authentication or credential storage.
export const lockDelays=[0,30,60,300,900,-1];
export function securityPreferences(name){try{const p=JSON.parse(localStorage.getItem('moneybox-security:'+name)||'{}');return {delay:lockDelays.includes(p.delay)?p.delay:0}}catch{return {delay:0}}}
export function updateSecurityPreferences(name,p){const clean={delay:lockDelays.includes(p.delay)?p.delay:0};localStorage.setItem('moneybox-security:'+name,JSON.stringify(clean));return clean}
