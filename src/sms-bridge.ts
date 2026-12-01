import {Capacitor,registerPlugin} from '@capacitor/core';
export const androidSms=Capacitor.isNativePlatform()&&Capacitor.getPlatform()==='android';
export const iosSms=!Capacitor.isNativePlatform()&&!('__TAURI_INTERNALS__' in window)&&(/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
export const smsMobile=androidSms||iosSms;
export const smsNative=registerPlugin('MoneyboxSms');

// Public MONEYBOX Shortcut, local-file workflow. No device pairing or data in URL.
export const shortcutInstallUrl='https://www.icloud.com/shortcuts/73641f95c3474223b1eafeda39b89116';
try{for(const key of Object.keys(localStorage))if(key.startsWith('moneybox-sms-token:'))localStorage.removeItem(key)}catch{}
