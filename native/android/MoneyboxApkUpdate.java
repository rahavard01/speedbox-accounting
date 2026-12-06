package ir.speedbox.accounting;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.util.AtomicFile;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.concurrent.atomic.AtomicBoolean;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

/** Official APK upgrades. No installation without a user action and Android's confirmation. */
@CapacitorPlugin(name="MoneyboxApkUpdate")
public final class MoneyboxApkUpdate extends Plugin {
 public static final class UpdateProvider extends FileProvider {}
 private static final String REPO="https://github.com/rahavard01/speedbox-accounting/releases/";
 private static final String PIN="9413c778f916b0145380798521be6e02f26a1a549087754e18fb6e60904317de";
 private static final long MAX_APK=256L*1024*1024;
 private static final int MAX_META=65536;
 private static final AtomicBoolean checking=new AtomicBoolean();
 private static volatile String state="idle",version="";
 private static volatile int progress=0;
 private static volatile Manifest ready;
 private static final class Manifest {
  final String version,url,sha,nativeFingerprint,ocr;
  final long code,size;
  Manifest(JSONObject j)throws Exception{
   version=j.getString("version");code=j.getLong("versionCode");size=j.getLong("size");sha=j.getString("sha256");
   nativeFingerprint=j.getString("nativeFingerprint");ocr=j.getString("ocr");url=j.getString("url");
   String tag=j.getString("tag");
   if(!version.matches("(0|[1-9][0-9]{0,2})\\.(0|[1-9][0-9]{0,2})\\.(0|[1-9][0-9]{0,2})"))throw new IOException("version");
   String[] v=version.split("\\.");long expected=Long.parseLong(v[0])*1000000+Long.parseLong(v[1])*1000+Long.parseLong(v[2]);
   if(code!=expected||code<=0||size<=0||size>MAX_APK||!sha.matches("[a-f0-9]{64}")||!nativeFingerprint.matches("[a-f0-9]{64}")||!ocr.matches("[a-f0-9]{64}")||!tag.matches("v"+version.replace(".","\\.")+"-build\\.[1-9][0-9]*\\.[1-9][0-9]*")||!url.equals(REPO+"download/"+tag+"/MONEYBOX-Android-"+version+".apk"))throw new IOException("manifest");
  }
 }
 private static byte[] read(InputStream input,int max)throws IOException{
  try(InputStream in=input;ByteArrayOutputStream out=new ByteArrayOutputStream()){byte[] b=new byte[16384];int n;while((n=in.read(b))!=-1){if(out.size()+n>max)throw new IOException("metadata size");out.write(b,0,n);}return out.toByteArray();}
 }
 private static JSONObject json(byte[] bytes)throws Exception{return new JSONObject(new String(bytes,StandardCharsets.UTF_8));}
 private static String hex(byte[] b){StringBuilder s=new StringBuilder();for(byte x:b)s.append(Character.forDigit((x>>>4)&15,16)).append(Character.forDigit(x&15,16));return s.toString();}
 private static boolean allowed(URL u){
  String h=u.getHost();
  return "https".equals(u.getProtocol())&&u.getUserInfo()==null&&(u.getPort()==-1||u.getPort()==443)&&("github.com".equals(h)||"release-assets.githubusercontent.com".equals(h)||"objects.githubusercontent.com".equals(h)||"github-releases.githubusercontent.com".equals(h));
 }
 private static HttpsURLConnection connect(String address)throws Exception{
  URL u=new URL(address);
  for(int i=0;i<6;i++){
   if(!allowed(u))throw new SecurityException("update host");
   HttpsURLConnection c=(HttpsURLConnection)u.openConnection();
   c.setInstanceFollowRedirects(false);c.setConnectTimeout(10000);c.setReadTimeout(30000);c.setRequestProperty("User-Agent","MONEYBOX-Android-Updater/1");c.setRequestProperty("Cache-Control","no-cache");c.setRequestProperty("Accept-Encoding","identity");
   try{
    int code=c.getResponseCode();
    if(code==200)return c;
    if(code==301||code==302||code==303||code==307||code==308){String location=c.getHeaderField("Location");if(location==null)throw new IOException("redirect");u=new URL(u,location);c.disconnect();continue;}
    throw new IOException("HTTP "+code);
   }catch(Exception e){c.disconnect();throw e;}
  }
  throw new IOException("redirect limit");
 }
 private static byte[] fetch(String address)throws Exception{HttpsURLConnection c=connect(address);try{return read(c.getInputStream(),MAX_META);}finally{c.disconnect();}}
 private static File directory(Context c)throws IOException{File d=new File(c.getCacheDir(),"moneybox-apk-update");if(!d.isDirectory()&&!d.mkdirs())throw new IOException("directory");return d;}
 private static File apk(Context c)throws IOException{return new File(directory(c),"update.apk");}
 private static File metadata(Context c)throws IOException{return new File(directory(c),"release.json");}
 private static void save(File path,byte[] b)throws IOException{AtomicFile f=new AtomicFile(path);FileOutputStream out=f.startWrite();try{out.write(b);f.finishWrite(out);}catch(IOException e){f.failWrite(out);throw e;}}
 private static long code(PackageInfo p){return Build.VERSION.SDK_INT>=28?p.getLongVersionCode():p.versionCode;}
 private static boolean pinned(PackageInfo p)throws Exception{
  Signature[] signatures=Build.VERSION.SDK_INT>=28?(p.signingInfo==null?null:p.signingInfo.getApkContentsSigners()):p.signatures;
  return signatures!=null&&signatures.length==1&&PIN.equals(hex(MessageDigest.getInstance("SHA-256").digest(signatures[0].toByteArray())));
 }
 private static int flags(){return Build.VERSION.SDK_INT>=28?PackageManager.GET_SIGNING_CERTIFICATES:PackageManager.GET_SIGNATURES;}
 private static PackageInfo installed(Context c)throws Exception{return c.getPackageManager().getPackageInfo(c.getPackageName(),flags());}
 private static boolean needs(Context c,Manifest m)throws Exception{
  PackageInfo current=installed(c);
  if(m.code<=code(current))return false;
  if(!pinned(current))throw new SecurityException("installed certificate");
  JSONObject base=json(read(c.getAssets().open("public/ui-build.json"),MAX_META));
  return !m.nativeFingerprint.equals(base.getString("nativeFingerprint"))||!m.ocr.equals(base.getString("ocr"));
 }
 private static void verify(Context c,File f,Manifest m)throws Exception{
  if(!f.isFile()||f.length()!=m.size)throw new IOException("APK size");
  MessageDigest digest=MessageDigest.getInstance("SHA-256");
  try(InputStream in=new FileInputStream(f)){byte[] b=new byte[65536];int n;while((n=in.read(b))!=-1)digest.update(b,0,n);}
  if(!m.sha.equals(hex(digest.digest())))throw new SecurityException("APK checksum");
  PackageInfo candidate=c.getPackageManager().getPackageArchiveInfo(f.getAbsolutePath(),flags());
  if(candidate==null||!c.getPackageName().equals(candidate.packageName)||!m.version.equals(candidate.versionName)||code(candidate)!=m.code||!pinned(candidate)||!needs(c,m))throw new SecurityException("APK identity");
 }
 private static void download(Context c,Manifest m)throws Exception{
  File part=new File(directory(c),"staging.apk");
  HttpsURLConnection connection=connect(m.url);
  try{
   long announced=connection.getContentLengthLong();if(announced>=0&&announced!=m.size)throw new IOException("length");
   try(InputStream in=connection.getInputStream();FileOutputStream out=new FileOutputStream(part)){
    byte[] b=new byte[65536];long total=0;int n;long deadline=System.currentTimeMillis()+300000;
    while((n=in.read(b))!=-1){total+=n;if(total>m.size||System.currentTimeMillis()>deadline)throw new IOException("download limit");out.write(b,0,n);progress=(int)(total*100/m.size);}
    out.getFD().sync();
   }
   verify(c,part,m); // Android's archive parser may require the .apk extension; use a .apk staging name below.
   File dest=apk(c);if(!part.renameTo(dest))throw new IOException("commit");
  }finally{connection.disconnect();part.delete();}
 }
 private static synchronized JSObject info(){JSObject r=new JSObject();r.put("state",state);r.put("version",version);r.put("progress",progress);return r;}
 private static void check(Context c)throws Exception{
  // Recover a previously verified pending download, including after a process restart.
  Manifest saved=null;
  try{saved=new Manifest(json(read(new FileInputStream(metadata(c)),MAX_META)));verify(c,apk(c),saved);ready=saved;version=saved.version;state="ready";}catch(Exception ignored){ready=null;apk(c).delete();metadata(c).delete();}
  byte[] wire;
  try{wire=fetch(REPO+"latest/download/android-update.json");}catch(Exception e){if(ready!=null)return;throw e;}
  Manifest m=new Manifest(json(wire));
  if(!needs(c,m)){ready=null;apk(c).delete();metadata(c).delete();version="";state="current";return;}
  if(ready!=null&&ready.code>=m.code){state="ready";return;}
  version=m.version;state="downloading";progress=0;download(c,m);save(metadata(c),wire);ready=m;state="ready";progress=100;
 }
 @PluginMethod public void status(PluginCall call){call.resolve(info());}
 @PluginMethod public void check(PluginCall call){
  if(!checking.compareAndSet(false,true)){call.resolve(info());return;}
  state="checking";
  Context c=getContext().getApplicationContext();
  new Thread(()->{try{check(c);}catch(Exception e){state=ready==null?"offline":"ready";if(ready!=null)version=ready.version;}finally{checking.set(false);call.resolve(info());}},"moneybox-apk-check").start();
 }
 @PluginMethod public void install(PluginCall call){
  if(!checking.compareAndSet(false,true)){call.resolve(info());return;}
  Context c=getContext().getApplicationContext();
  new Thread(()->{
   try{
    Manifest m=ready;if(m==null)throw new IOException("no update");
    File f=apk(c);verify(c,f,m);
    if(Build.VERSION.SDK_INT>=26&&!c.getPackageManager().canRequestPackageInstalls()){
     getActivity().runOnUiThread(()->{try{getActivity().startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+c.getPackageName())));JSObject result=info();result.put("permission",true);call.resolve(result);}catch(Exception e){call.reject("Cannot open install permission");}finally{checking.set(false);}});return;
    }
    Uri uri=FileProvider.getUriForFile(c,c.getPackageName()+".apkupdate",f);
    Intent intent=new Intent(Intent.ACTION_VIEW);intent.setDataAndType(uri,"application/vnd.android.package-archive");intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
    getActivity().runOnUiThread(()->{try{getActivity().startActivity(intent);call.resolve(info());}catch(Exception e){call.reject("Cannot open Android installer");}finally{checking.set(false);}});
   }catch(Exception e){checking.set(false);call.reject("APK validation or installation failed");}
  },"moneybox-apk-install").start();
 }
}
