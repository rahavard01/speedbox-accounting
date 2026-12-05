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
const otaTrust=(await readFile('native/ota-public-key.txt','utf8')).trim();
await writeFile(dir+'/OtaTrust.java','package ir.speedbox.accounting;\nfinal class OtaTrust { static final String KEY = '+JSON.stringify(otaTrust)+'; }\n');
source=await readFile(activity,'utf8');
if(!source.includes('registerPlugin(MoneyboxOta.class)')){
 const marker='super.onCreate(savedInstanceState);';if(!source.includes(marker))throw Error('Unsupported MainActivity OTA template');
 source=source.replace(marker,'registerPlugin(MoneyboxOta.class);\n        String otaPath = MoneyboxOta.prepare(this);\n        if (otaPath != null) bridgeBuilder.setServerPath(new com.getcapacitor.ServerPath(com.getcapacitor.ServerPath.PathType.BASE_PATH, otaPath));\n        super.onCreate(savedInstanceState);');await writeFile(activity,source);
}
