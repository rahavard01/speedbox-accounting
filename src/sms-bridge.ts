import {Capacitor,registerPlugin} from '@capacitor/core';
export const androidSms=Capacitor.isNativePlatform()&&Capacitor.getPlatform()==='android';
export const iosSms=!Capacitor.isNativePlatform()&&!('__TAURI_INTERNALS__' in window)&&(/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
export const smsMobile=androidSms||iosSms;
export const smsNative=registerPlugin('MoneyboxSms');

// A public iCloud Shortcut link will be set after the shared Shortcut is created and reviewed.
export const shortcutInstallUrl='';
try{for(const key of Object.keys(localStorage))if(key.startsWith('moneybox-sms-token:'))localStorage.removeItem(key)}catch{}
