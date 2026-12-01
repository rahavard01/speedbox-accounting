// Remove only the bridge installed by the retired MONEYBOX device-unlock feature.
import {readFile,writeFile,rm} from 'node:fs/promises';
const dir='android/app/src/main/java/ir/speedbox/accounting';
const activity=dir+'/MainActivity.java';
try{const original=await readFile(activity,'utf8');const clean=original.replace(/^[ \t]*registerPlugin\(MoneyboxSecurity\.class\);[ \t]*\r?\n/gm,'');if(clean!==original)await writeFile(activity,clean)}catch(e){if(e.code!=='ENOENT')throw e}
await rm(dir+'/MoneyboxSecurity.java',{force:true});
const manifest='android/app/src/main/AndroidManifest.xml';
try{const original=await readFile(manifest,'utf8');const clean=original.replace(/^[ \t]*<uses-permission android:name="android.permission.USE_BIOMETRIC" \/>[ \t]*\r?\n/gm,'');if(clean!==original)await writeFile(manifest,clean)}catch(e){if(e.code!=='ENOENT')throw e}
