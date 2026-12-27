import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {smsPatterns} from '../src/bank-sms.mjs';
const dir='android/app/src/main/java/ir/speedbox/accounting';
await mkdir(dir,{recursive:true});
await copyFile('native/android/MoneyboxSms.java',dir+'/MoneyboxSms.java');
const constants='package ir.speedbox.accounting;\nfinal class SmsPatterns {\n'+Object.entries(smsPatterns).map(([k,v])=>' static final String '+k.toUpperCase()+' = '+JSON.stringify(v)+';').join('\n')+'\n}\n';
await writeFile(dir+'/SmsPatterns.java',constants);
const activity=dir+'/MainActivity.java';
let source=await readFile(activity,'utf8');
if(!source.includes('registerPlugin(MoneyboxSms.class)')){
 if(source.includes('super.onCreate(savedInstanceState);'))source=source.replace('super.onCreate(savedInstanceState);','registerPlugin(MoneyboxSms.class);\n        super.onCreate(savedInstanceState);');
 else{const match=/class MainActivity extends BridgeActivity\s*\{/.exec(source);if(!match)throw Error('Unsupported MainActivity template');source=source.replace(match[0],match[0]+'\n    @Override public void onCreate(android.os.Bundle savedInstanceState) {\n        registerPlugin(MoneyboxSms.class);\n        super.onCreate(savedInstanceState);\n    }\n')}
 await writeFile(activity,source);
}
const manifest='android/app/src/main/AndroidManifest.xml';
let xml=await readFile(manifest,'utf8');
if(!xml.includes('android.permission.RECEIVE_SMS'))xml=xml.replace('</manifest>','    <uses-permission android:name="android.permission.RECEIVE_SMS" />\n</manifest>');
if(!xml.includes('MoneyboxSms$Receiver'))xml=xml.replace('</application>','    <receiver android:name=".MoneyboxSms$Receiver" android:exported="true" android:permission="android.permission.BROADCAST_SMS">\n        <intent-filter><action android:name="android.provider.Telephony.SMS_RECEIVED" /></intent-filter>\n    </receiver>\n</application>');
if(!xml.includes('MoneyboxSms$Receiver')||!xml.includes('android.permission.RECEIVE_SMS'))throw Error('SMS manifest patch failed');
await writeFile(manifest,xml);

// Native OTA loader must be installed before Capacitor creates the WebView.
await copyFile('native/android/MoneyboxOta.java',dir+'/MoneyboxOta.java');
const nativeVersion=JSON.parse(await readFile('src-tauri/tauri.conf.json','utf8')).version;
const [major,minor,patch]=nativeVersion.split('.').map(Number);const versionCode=major*1000000+minor*1000+patch;
const gradle='android/app/build.gradle';let gradleText=await readFile(gradle,'utf8');gradleText=gradleText.replace(/\bversionCode\s+\d+/, 'versionCode '+versionCode).replace(/\bversionName\s+["'][^"']+["']/, 'versionName "'+nativeVersion+'"');if(!gradleText.includes('versionCode '+versionCode)||!gradleText.includes('versionName "'+nativeVersion+'"'))throw Error('Android version patch failed');await writeFile(gradle,gradleText);
await writeFile(dir+'/OtaBuild.java','package ir.speedbox.accounting;\nfinal class OtaBuild { static final String NATIVE_VERSION = '+JSON.stringify(nativeVersion)+'; }\n');
source=await readFile(activity,'utf8');
if(!source.includes('registerPlugin(MoneyboxOta.class)')){
 const marker='super.onCreate(savedInstanceState);';if(!source.includes(marker))throw Error('Unsupported MainActivity OTA template');
 source=source.replace(marker,'registerPlugin(MoneyboxOta.class);\n        String otaPath = MoneyboxOta.prepare(this);\n        if (otaPath != null) bridgeBuilder.setServerPath(new com.getcapacitor.ServerPath(com.getcapacitor.ServerPath.PathType.BASE_PATH, otaPath));\n        super.onCreate(savedInstanceState);');await writeFile(activity,source);
}

 // Official APK updates: private cache, narrow FileProvider grant, user-approved install.
await copyFile('native/android/MoneyboxApkUpdate.java',dir+'/MoneyboxApkUpdate.java');
source=await readFile(activity,'utf8');
if(!source.includes('registerPlugin(MoneyboxApkUpdate.class)')){
 const marker='registerPlugin(MoneyboxOta.class);';if(!source.includes(marker))throw Error('Missing OTA registration');
 source=source.replace(marker,marker+'\n        registerPlugin(MoneyboxApkUpdate.class);');await writeFile(activity,source);
}
xml=await readFile(manifest,'utf8');
if(!xml.includes('android.permission.REQUEST_INSTALL_PACKAGES'))xml=xml.replace('</manifest>','    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />\n</manifest>');
if(!xml.includes('MoneyboxApkUpdate$UpdateProvider'))xml=xml.replace('</application>','    <provider android:name=".MoneyboxApkUpdate$UpdateProvider" android:authorities="${applicationId}.apkupdate" android:exported="false" android:grantUriPermissions="true">\n        <meta-data android:name="android.support.FILE_PROVIDER_PATHS" android:resource="@xml/moneybox_apk_paths" />\n    </provider>\n</application>');
if(!xml.includes('MoneyboxApkUpdate$UpdateProvider')||!xml.includes('android.permission.REQUEST_INSTALL_PACKAGES'))throw Error('APK update manifest patch failed');
await writeFile(manifest,xml);
await mkdir('android/app/src/main/res/xml',{recursive:true});
await writeFile('android/app/src/main/res/xml/moneybox_apk_paths.xml','<?xml version="1.0" encoding="utf-8"?><paths xmlns:android="http://schemas.android.com/apk/res/android"><cache-path name="moneybox_update" path="moneybox-apk-update/" /></paths>');

 
// Native local reminder scheduler. No financial text is stored outside the vault.
await copyFile('native/android/MoneyboxReminders.java',dir+'/MoneyboxReminders.java');
source=await readFile(activity,'utf8');
if(!source.includes('registerPlugin(MoneyboxReminders.class)')){
 const marker='registerPlugin(MoneyboxOta.class);';if(!source.includes(marker))throw Error('Missing OTA registration');
 source=source.replace(marker,marker+'\n        registerPlugin(MoneyboxReminders.class);');await writeFile(activity,source);
}
xml=await readFile(manifest,'utf8');
for(const permission of ['POST_NOTIFICATIONS','RECEIVE_BOOT_COMPLETED','SCHEDULE_EXACT_ALARM'])if(!xml.includes('android.permission.'+permission))xml=xml.replace('</manifest>','    <uses-permission android:name="android.permission.'+permission+'" />\n</manifest>');
if(!xml.includes('MoneyboxReminders$AlarmReceiver'))xml=xml.replace('</application>','    <receiver android:name=".MoneyboxReminders$AlarmReceiver" android:exported="false" />\n    <receiver android:name=".MoneyboxReminders$BootReceiver" android:exported="true"><intent-filter><action android:name="android.intent.action.BOOT_COMPLETED"/><action android:name="android.intent.action.MY_PACKAGE_REPLACED"/><action android:name="android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED"/></intent-filter></receiver>\n</application>');
await writeFile(manifest,xml);

await copyFile('native/android/LedgerUnlock.java',dir+'/LedgerUnlock.java');
const currentActivity=await readFile(activity,'utf8');
if(!currentActivity.includes('registerPlugin(LedgerUnlock.class)')){
 if(!currentActivity.includes('super.onCreate(savedInstanceState);'))throw Error('Missing activity hook');
 await writeFile(activity,currentActivity.replace('super.onCreate(savedInstanceState);','registerPlugin(LedgerUnlock.class);\n        super.onCreate(savedInstanceState);'));
}
const unlockManifest=await readFile(manifest,'utf8');
if(!unlockManifest.includes('android.permission.USE_BIOMETRIC'))await writeFile(manifest,unlockManifest.replace('</manifest>','    <uses-permission android:name="android.permission.USE_BIOMETRIC" />\n</manifest>'));
