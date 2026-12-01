import {Capacitor,registerPlugin} from '@capacitor/core';
export const androidSms=Capacitor.isNativePlatform()&&Capacitor.getPlatform()==='android';
export const iosSms=!Capacitor.isNativePlatform()&&!('__TAURI_INTERNALS__' in window)&&(/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
export const smsMobile=androidSms||iosSms;
export const smsNative=registerPlugin('MoneyboxSms');
export function shortcutToken(name){return localStorage.getItem('moneybox-sms-token:'+name)||''}
export function newShortcutToken(name){const token=Array.from(crypto.getRandomValues(new Uint8Array(24)),n=>n.toString(16).padStart(2,'0')).join('');localStorage.setItem('moneybox-sms-token:'+name,token);return token}
let inbound=[];
export function captureSmsFragment(){if(!iosSms||!location.hash.startsWith('#moneybox-sms='))return;const hash=location.hash;history.replaceState(null,'',location.pathname+location.search);try{if(hash.length>2048)throw Error();const x=JSON.parse(decodeURIComponent(hash.slice(14)));if(inbound.length<30)inbound.push(x)}catch{}window.dispatchEvent(new Event('moneybox-sms-inbound'))}
export function takeSmsFragments(){const x=inbound;inbound=[];return x}
if(iosSms){captureSmsFragment();window.addEventListener('hashchange',captureSmsFragment)}
