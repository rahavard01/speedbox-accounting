import {Capacitor,registerPlugin} from '@capacitor/core';
export const androidSms=Capacitor.isNativePlatform()&&Capacitor.getPlatform()==='android';
export const iosSms=!Capacitor.isNativePlatform()&&!('__TAURI_INTERNALS__' in window)&&(/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
export const smsMobile=androidSms||iosSms;
export const smsNative=registerPlugin('MoneyboxSms');

// Public MONEYBOX Shortcut, local clipboard workflow. No device pairing or data in URL.
export const shortcutInstallUrl='https://www.icloud.com/shortcuts/d5ea6fb97d6b47ce9da615e32b357b37';
try{for(const key of Object.keys(localStorage))if(key.startsWith('moneybox-sms-token:'))localStorage.removeItem(key)}catch{}
