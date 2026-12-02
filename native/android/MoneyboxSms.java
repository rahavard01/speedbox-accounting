package ir.speedbox.accounting;

import android.Manifest;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.AtomicFile;
import java.io.File;
import java.io.FileOutputStream;
import android.content.pm.PackageManager;
import android.provider.Telephony;
import android.telephony.SmsMessage;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.JSArray;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.PermissionState;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONArray;
import org.json.JSONObject;

@CapacitorPlugin(name="MoneyboxSms", permissions={@Permission(alias="sms",strings={Manifest.permission.RECEIVE_SMS})})
public class MoneyboxSms extends Plugin {
    @PluginMethod public void status(PluginCall call) {
        try {
            String owner=Store.owner(call.getString("owner"));
            JSONObject config=Store.read(getContext(),"config");
            boolean own=owner.equals(config.optString("owner"));
            JSObject out=new JSObject();
            out.put("granted",getPermissionState("sms")==PermissionState.GRANTED);
            out.put("enabled",own&&config.optBoolean("enabled"));
            out.put("rules",own?config.optJSONArray("rules"):new JSONArray());
            call.resolve(out);
        } catch(Exception e){call.reject("تنظیمات پیامک در دسترس نیست");}
    }
    @PluginMethod public void requestPermission(PluginCall call) {
        if(getPermissionState("sms")==PermissionState.GRANTED) permissionResult(call);
        else requestPermissionForAlias("sms",call,"permissionResult");
    }
    @PermissionCallback private void permissionResult(PluginCall call) {
        JSObject out=new JSObject();out.put("granted",getPermissionState("sms")==PermissionState.GRANTED);call.resolve(out);
    }
    @PluginMethod public void configure(PluginCall call) {
        try{
            String owner=Store.owner(call.getString("owner"));
            boolean enabled=Boolean.TRUE.equals(call.getBoolean("enabled",false));
            if(enabled&&getPermissionState("sms")!=PermissionState.GRANTED){call.reject("مجوز دریافت پیامک داده نشده است");return;}
            JSArray input=call.getArray("rules");JSONArray rules=new JSONArray();
            if(input!=null)for(int i=0;i<input.length();i++){
                JSONObject r=input.getJSONObject(i);
                String sender=Store.sender(r.optString("sender")),account=r.optString("account"),unit="IRR";
                if(!unit.isEmpty()&&!unit.equals("IRR")&&!unit.equals("IRT"))throw new IllegalArgumentException();
                if(sender.isEmpty()||account.isEmpty()||account.length()>128||rules.length()>=30)throw new IllegalArgumentException();
                for(int j=0;j<rules.length();j++)if(sender.equals(rules.getJSONObject(j).getString("sender")))throw new IllegalArgumentException();
                rules.put(new JSONObject().put("sender",sender).put("account",account).put("unit",unit));
            }
            
            synchronized(Store.class){JSONObject old=Store.read(getContext(),"config");
            if(!enabled&&!owner.equals(old.optString("owner"))){call.resolve();return;}
            Store.write(getContext(),"config",new JSONObject().put("owner",owner).put("enabled",enabled).put("rules",rules));}
            call.resolve();
        }catch(Exception e){call.reject("ذخیره تنظیمات پیامک انجام نشد");}
    }
    @PluginMethod public void pending(PluginCall call) {
        try{String owner=Store.owner(call.getString("owner"));JSObject out=new JSObject();
            synchronized(Store.class){out.put("rows",Store.rows(getContext(),owner));}call.resolve(out);
        }catch(Exception e){call.reject("صف پیامک در دسترس نیست");}
    }
    @PluginMethod public void ack(PluginCall call) {
        try{String owner=Store.owner(call.getString("owner"));JSArray ids=call.getArray("ids");if(ids==null||ids.length()>300)throw new IllegalArgumentException();
            synchronized(Store.class){JSONArray rows=Store.rows(getContext(),owner),keep=new JSONArray();
                for(int i=0;i<rows.length();i++){JSONObject row=rows.getJSONObject(i);boolean remove=false;for(int j=0;j<ids.length();j++)if(row.getString("id").equals(ids.getString(j)))remove=true;if(!remove)keep.put(row);}
                Store.writeRows(getContext(),owner,keep);}
            call.resolve();
        }catch(Exception e){call.reject("به‌روزرسانی صف پیامک انجام نشد");}
    }
    public static class Receiver extends BroadcastReceiver {
        @Override public void onReceive(Context context,Intent intent) {
            if(intent==null||!Telephony.Sms.Intents.SMS_RECEIVED_ACTION.equals(intent.getAction()))return;
            try{synchronized(Store.class){
                JSONObject config=Store.read(context,"config");if(!config.optBoolean("enabled"))return;
                String owner=Store.owner(config.optString("owner"));
                SmsMessage[] parts=Telephony.Sms.Intents.getMessagesFromIntent(intent);if(parts==null||parts.length==0)return;
                String sender=Store.sender(parts[0].getOriginatingAddress());if(sender.isEmpty())return;
                JSONArray rules=config.optJSONArray("rules");if(rules==null)return;String account="",unit="";
                for(int i=0;i<rules.length();i++){JSONObject r=rules.getJSONObject(i);if(sender.equals(r.getString("sender"))){account=r.getString("account");unit="IRR";break;}}
                if(account.isEmpty())return;
                StringBuilder body=new StringBuilder();for(SmsMessage part:parts){if(!sender.equals(Store.sender(part.getOriginatingAddress())))return;body.append(part.getMessageBody());if(body.length()>4000)return;}
                JSONObject parsed=Store.parse(body.toString(),unit);if(parsed==null)return;
                long timestamp=parts[0].getTimestampMillis();if(timestamp<=0||timestamp>System.currentTimeMillis()+300000L)return;
                String id=Store.hash(sender+"\n"+Store.normalize(body.toString()).trim()+"\n"+timestamp);
                JSONArray rows=Store.rows(context,owner);if(rows.length()>=300)return;
                for(int i=0;i<rows.length();i++)if(id.equals(rows.getJSONObject(i).getString("id")))return;
                parsed.put("id",id).put("account",account).put("source","android").put("receivedAt",timestamp);
                rows.put(parsed);Store.writeRows(context,owner,rows);
            }}catch(Exception ignored){/* Never log message text, sender or banking data. */}
        }
    }
    static final class Store {
        static String normalize(String s){if(s==null)return "";StringBuilder out=new StringBuilder();for(char c:s.toCharArray()){
            if(c>='۰'&&c<='۹')c=(char)('0'+c-'۰');else if(c>='٠'&&c<='٩')c=(char)('0'+c-'٠');else if(c=='ي')c='ی';else if(c=='ك')c='ک';
            else if(c=='\u200c'||c=='\u200e'||c=='\u200f'||c>='\u202a'&&c<='\u202e'||c>='\u2066'&&c<='\u2069')c=' ';out.append(c);}return out.toString();}
        static String sender(String s){s=normalize(s).trim().toLowerCase(Locale.ROOT).replaceAll("[\\s()-]","");if(s.matches("(?:\\+98|0098|98)9\\d{9}"))s="0"+s.substring(s.length()-10);return s.matches("[a-z0-9+._-]{2,40}")?s:"";}
        static String owner(String s){if(s==null||!s.matches("[a-z0-9._-]{3,64}"))throw new IllegalArgumentException();return s;}
        static String hash(String s)throws Exception{byte[] bytes=MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8));StringBuilder out=new StringBuilder();for(byte b:bytes)out.append(String.format(Locale.ROOT,"%02x",b&255));return out.toString();}
        static boolean has(String pattern,String text){return Pattern.compile(pattern,Pattern.CASE_INSENSITIVE|Pattern.UNICODE_CASE).matcher(text).find();}
        static JSONObject parse(String raw,String defaultUnit)throws Exception{
            String body=normalize(raw);if(body.length()>4000||has(SmsPatterns.SENSITIVE,body)||has(SmsPatterns.BANKEXCLUDED,body))return null;
            Matcher match=Pattern.compile(SmsPatterns.MONEY,Pattern.CASE_INSENSITIVE|Pattern.UNICODE_CASE).matcher(body);
            JSONObject result=null;boolean explicit=false;while(match.find()){
                String prefix=body.substring(Math.max(0,match.start()-38),match.start()).replaceFirst("(?s)^.*[\\r\\n؛;]","");
                if(has(SmsPatterns.BALANCE,prefix))continue;
                explicit=true;
                String value=match.group(1).trim();if(!value.matches("(?:\\d+|\\d{1,3}(?:[,٬،. ]\\d{3})+)"))continue;
                long number;try{number=Long.parseLong(value.replaceAll("[,٬،. ]",""));}catch(NumberFormatException e){continue;}
                boolean rial=match.group(2).matches("(?i)ریال|IRR|rial");if(number<=0||number>9007199254740991L||rial&&number%10!=0)continue;
                boolean inc=has(SmsPatterns.INCOME,prefix),exp=has(SmsPatterns.EXPENSE,prefix);
                String signed=match.group().trim();boolean plus=signed.startsWith("+"),minus=signed.startsWith("-")||signed.startsWith("−");
                if(inc&&exp||plus&&exp||minus&&inc)continue;
                String kind=plus||inc?"income":minus||exp?"expense":"";
                if(kind.isEmpty()){boolean ai=has(SmsPatterns.INCOME,body),ae=has(SmsPatterns.EXPENSE,body);if(ai!=ae)kind=ai?"income":"expense";}
                if(kind.isEmpty())continue;if(result!=null)return null;
                result=new JSONObject().put("kind",kind).put("amount",rial?number/10:number);
            }
            Matcher plain=Pattern.compile(SmsPatterns.NOUNIT,Pattern.CASE_INSENSITIVE|Pattern.UNICODE_CASE).matcher(body);
            boolean found=plain.find();
            if(explicit&&result!=null&&!found)return result;
            if(explicit&&found)return null;
            if(!("IRR".equals(defaultUnit)||"IRT".equals(defaultUnit)))return null;
            if(!found)return extended(body,defaultUnit);
            String label=plain.group(1),sign=plain.group(2)!=null?plain.group(2):plain.group(3),value=plain.group(4).trim();
            if(plain.find()||!value.matches("(?:\\d+|\\d{1,3}(?:[,٬،. ]\\d{3})+)"))return null;
            long number;try{number=Long.parseLong(value.replaceAll("[,٬،. ]",""));}catch(NumberFormatException e){return null;}
            boolean rial="IRR".equals(defaultUnit);if(number<=0||number>9007199254740991L||rial&&number%10!=0)return null;
            String direction=label==null?"":(has(SmsPatterns.INCOME,label)?"income":"expense");
            String signed=sign==null?"":("+".equals(sign)?"income":"expense");
            if(!direction.isEmpty()&&!signed.isEmpty()&&!direction.equals(signed))return null;
            return new JSONObject().put("kind",direction.isEmpty()?signed:direction).put("amount",rial?number/10:number);
        }
        static JSONObject extended(String body,String defaultUnit)throws Exception{
            String[] patterns={SmsPatterns.BANKINCOME,SmsPatterns.BANKEXPENSE,SmsPatterns.BANKSEPARATEINCOME,SmsPatterns.BANKSEPARATEEXPENSE,SmsPatterns.BANKBLUEINCOME,SmsPatterns.BANKTRANSFERINCOME,SmsPatterns.BANKREPAIDINCOME,SmsPatterns.BANKBLUEEXPENSE,SmsPatterns.BANKSIGNEDPREFIX,SmsPatterns.BANKACCOUNTSIGNED,SmsPatterns.BANKSIGNEDSUFFIX};
            String[] kinds={"income","expense","income","expense","income","income","income","expense","","",""};
            JSONObject result=null;int matchIndex=-1;
            for(int i=0;i<patterns.length;i++){
                Matcher m=Pattern.compile(patterns[i],Pattern.CASE_INSENSITIVE|Pattern.UNICODE_CASE).matcher(body);
                while(m.find()){
                    String kind=kinds[i],value=m.group(i==8||i==9?2:1),unit=m.group(i>=8?3:2);
                    if(i>=8)kind="+".equals(m.group(i==10?2:1))?"income":"expense";
                    if(!value.matches("(?:\\d+|\\d{1,3}(?:[,٬،.]\\d{3})+)"))return null;
                    long n;try{n=Long.parseLong(value.replaceAll("[,٬،.]",""));}catch(NumberFormatException e){return null;}
                    boolean rial=unit==null?"IRR".equals(defaultUnit):unit.matches("(?i)ریال|IRR|rial");
                    if(n<=0||n>9007199254740991L||rial&&n%10!=0)return null;
                    long a=rial?n/10:n;
                    if(result!=null&&(matchIndex!=m.start()||!kind.equals(result.getString("kind"))||a!=result.getLong("amount")))return null;
                    matchIndex=m.start();
                    result=new JSONObject().put("kind",kind).put("amount",a);
                }
            }
            return result;
        }
        static AtomicFile file(Context c,String name){return new AtomicFile(new File(c.getNoBackupFilesDir(),"moneybox-sms-"+name));}
        static SecretKey key()throws Exception{
            String alias="moneybox.sms.local.v1";KeyStore store=KeyStore.getInstance("AndroidKeyStore");store.load(null);
            if(store.containsAlias(alias))return (SecretKey)store.getKey(alias,null);
            KeyGenerator gen=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
            gen.init(new KeyGenParameterSpec.Builder(alias,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT).setKeySize(256).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());return gen.generateKey();
        }
        static JSONObject read(Context c,String name)throws Exception{
            AtomicFile f=file(c,name);if(!f.getBaseFile().exists())return new JSONObject();String data=new String(f.readFully(),StandardCharsets.UTF_8);
            String[] parts=data.split(":",2);if(parts.length!=2)throw new IllegalArgumentException();
            Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,Base64.decode(parts[0],Base64.NO_WRAP)));
            cipher.updateAAD(name.getBytes(StandardCharsets.UTF_8));return new JSONObject(new String(cipher.doFinal(Base64.decode(parts[1],Base64.NO_WRAP)),StandardCharsets.UTF_8));
        }
        static void write(Context c,String name,JSONObject value)throws Exception{
            Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.ENCRYPT_MODE,key());cipher.updateAAD(name.getBytes(StandardCharsets.UTF_8));
            String data=Base64.encodeToString(cipher.getIV(),Base64.NO_WRAP)+":"+Base64.encodeToString(cipher.doFinal(value.toString().getBytes(StandardCharsets.UTF_8)),Base64.NO_WRAP);
            AtomicFile f=file(c,name);FileOutputStream stream=f.startWrite();try{stream.write(data.getBytes(StandardCharsets.UTF_8));f.finishWrite(stream);}catch(Exception e){f.failWrite(stream);throw e;}
        }
        static JSONArray rows(Context c,String owner)throws Exception{JSONArray rows=read(c,"queue-"+hash(owner)).optJSONArray("rows");return rows==null?new JSONArray():rows;}
        static void writeRows(Context c,String owner,JSONArray rows)throws Exception{write(c,"queue-"+hash(owner),new JSONObject().put("rows",rows));}
    }
}
