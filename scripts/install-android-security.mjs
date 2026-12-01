import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
const dir='android/app/src/main/java/ir/speedbox/accounting';
await mkdir(dir,{recursive:true});
await copyFile('native/android/MoneyboxSecurity.java',dir+'/MoneyboxSecurity.java');
const activity=dir+'/MainActivity.java';
let source=await readFile(activity,'utf8');
if(!source.includes('registerPlugin(MoneyboxSecurity.class)')){
 if(source.includes('super.onCreate(savedInstanceState);')){
  source=source.replace('super.onCreate(savedInstanceState);','registerPlugin(MoneyboxSecurity.class);\n        super.onCreate(savedInstanceState);');
 }else{
  const match=/class MainActivity extends BridgeActivity\s*\{/.exec(source);
  if(!match)throw Error('Unsupported MainActivity template');
  source=source.replace(match[0],match[0]+'\n    @Override public void onCreate(android.os.Bundle savedInstanceState) {\n        registerPlugin(MoneyboxSecurity.class);\n        super.onCreate(savedInstanceState);\n    }\n');
 }
 await writeFile(activity,source);
}
const manifest='android/app/src/main/AndroidManifest.xml';
let xml=await readFile(manifest,'utf8');
if(!xml.includes('android.permission.USE_BIOMETRIC')){
 if(!xml.includes('</manifest>'))throw Error('Unsupported Android manifest');
 xml=xml.replace('</manifest>','    <uses-permission android:name="android.permission.USE_BIOMETRIC" />\n</manifest>');
 await writeFile(manifest,xml);
}
