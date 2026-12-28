package ir.speedbox.accounting;

import android.content.Context;
import android.content.res.AssetManager;
import android.util.AtomicFile;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.Iterator;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.zip.GZIPInputStream;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

/** Keeps the Capacitor local origin unchanged. Never loads remote URLs into the native WebView. */
@CapacitorPlugin(name="MoneyboxOta")
public final class MoneyboxOta extends Plugin {
 private static final String URL_STRING="https://web.money-box.workers.dev/ota/release.json";
 private static final int ABI=2,MAX_WIRE=24*1024*1024,MAX_PLAIN=48*1024*1024;
 private static final AtomicBoolean checking=new AtomicBoolean(false);
 private static volatile JSONObject base,active,pending;
 private static volatile String status="unconfigured",webPath=null;
 private static File root;
 private static boolean prepared=false;private static volatile boolean trial=false;
 private static byte[] read(InputStream input,int limit)throws IOException{
  try(InputStream in=input;ByteArrayOutputStream out=new ByteArrayOutputStream()){byte[] b=new byte[32768];int n;while((n=in.read(b))!=-1){if(out.size()+n>limit)throw new IOException("size");out.write(b,0,n);}return out.toByteArray();}
 }
 private static JSONObject json(byte[] b)throws Exception{return new JSONObject(new String(b,StandardCharsets.UTF_8));}
 private static boolean validPath(String p){if(p.length()==0||p.length()>240||!p.matches("[A-Za-z0-9._/-]+")||p.startsWith("ocr/")||p.startsWith("ota/")||p.equals("sw.js")||p.equals("_headers"))return false;for(String part:p.split("/",-1))if(part.isEmpty()||part.equals(".")||part.equals(".."))return false;return true;}
 private static JSONObject decode(byte[] wire)throws Exception{
  if(wire.length>MAX_WIRE)throw new IOException("size");
  JSONObject e=json(wire);byte[] payload=Base64.decode(e.getString("payload"),Base64.DEFAULT);
  // Integrity only: the fixed HTTPS endpoint is the trust boundary.
  byte[] digest=MessageDigest.getInstance("SHA-256").digest(payload);
  StringBuilder hex=new StringBuilder(64);for(byte b:digest)hex.append(Character.forDigit((b>>>4)&15,16)).append(Character.forDigit(b&15,16));
  if(!hex.toString().equals(e.getString("sha256")))throw new IOException("checksum");
  JSONObject p=json(read(new GZIPInputStream(new ByteArrayInputStream(payload)),MAX_PLAIN));JSONObject files=p.getJSONObject("files");if(p.getLong("sequence")<=0||p.getLong("sourceEpoch")<=0||files.length()<2||files.length()>4000||!files.has("index.html")||!files.has("ui-build.json"))throw new IOException("metadata");
  long size=0;for(Iterator<String> it=files.keys();it.hasNext();){String name=it.next();if(!validPath(name))throw new SecurityException("path");size+=Base64.decode(files.getString(name),Base64.DEFAULT).length;if(size>MAX_PLAIN)throw new IOException("size");}
  JSONObject m=json(Base64.decode(files.getString("ui-build.json"),Base64.DEFAULT));
  for(String name:new String[]{"abi","sequence","sourceEpoch","version","build","ocr","nativeFingerprint"})if(!p.get(name).toString().equals(m.get(name).toString()))throw new IOException("metadata mismatch");
  return p;
 }
 private static boolean compatible(JSONObject m){return base!=null&&base.optInt("abi")==ABI&&m.optInt("abi")==ABI&&m.optString("ocr").equals(base.optString("ocr"))&&m.optString("nativeFingerprint").equals(base.optString("nativeFingerprint"))&&m.optLong("sourceEpoch")>=base.optLong("sourceEpoch")&&m.optLong("sequence")>base.optLong("sequence");}
 private static File file(String name){return new File(root,name);}
 private static JSONObject load(String name){try{JSONObject p=decode(read(new FileInputStream(file(name)),MAX_WIRE));return compatible(p)?p:null;}catch(Exception e){return null;}}
 private static void write(File dest,byte[] bytes)throws IOException{
  AtomicFile a=new AtomicFile(dest);FileOutputStream stream=a.startWrite();try{stream.write(bytes);a.finishWrite(stream);}catch(Exception e){a.failWrite(stream);throw new IOException(e);}
 }
 private static void mkdir(File f)throws IOException{if(!f.isDirectory()&&!f.mkdirs())throw new IOException("directory");}
 private static void delete(File f){if(f.isDirectory()){File[] list=f.listFiles();if(list!=null)for(File c:list)delete(c);}f.delete();}
 private static void copyAssets(AssetManager assets,String src,File dst)throws IOException{
  String[] list=assets.list(src);if(list!=null&&list.length>0){mkdir(dst);for(String child:list)copyAssets(assets,src+"/"+child,new File(dst,child));return;}
  mkdir(dst.getParentFile());try(InputStream in=assets.open(src);FileOutputStream out=new FileOutputStream(dst)){byte[] b=new byte[32768];int n;while((n=in.read(b))!=-1)out.write(b,0,n);}
 }
 private static String extract(Context context,JSONObject p)throws Exception{
  File target=file("web-"+p.getLong("sequence")),complete=new File(target,".complete");JSONObject files=p.getJSONObject("files");
  if(complete.isFile()){
   boolean match=true;for(Iterator<String> it=files.keys();it.hasNext();){String name=it.next();File f=new File(target,name);byte[] expected=Base64.decode(files.getString(name),Base64.DEFAULT);if(!f.isFile()||f.length()!=expected.length||!Arrays.equals(expected,read(new FileInputStream(f),MAX_PLAIN))){match=false;break;}}
   if(match&&new File(target,"ocr/worker.min.js").isFile())return target.getAbsolutePath();
  }
  delete(target);mkdir(target);
  for(Iterator<String> it=files.keys();it.hasNext();){String name=it.next();File dst=new File(target,name);mkdir(dst.getParentFile());try(FileOutputStream out=new FileOutputStream(dst)){out.write(Base64.decode(files.getString(name),Base64.DEFAULT));}}
  copyAssets(context.getAssets(),"public/ocr",new File(target,"ocr"));write(complete,new byte[]{1});return target.getAbsolutePath();
 }
 private static JSONObject meta(JSONObject p)throws Exception{JSONObject m=new JSONObject();for(String n:new String[]{"abi","sequence","sourceEpoch","version","build","ocr","nativeFingerprint"})m.put(n,p.get(n));return m;}
 private static void cleanup(String keep){File[] files=root.listFiles();if(files!=null)for(File f:files)if(f.isDirectory()&&f.getName().startsWith("web-")&&!f.getAbsolutePath().equals(keep))delete(f);}
 /** Called before BridgeActivity.onCreate; uses a verified local directory only. */
 public static synchronized String prepare(Context c){
  if(prepared)return webPath;prepared=true;
  // Do not honor arbitrary paths persisted by the WebView plugin.
  c.getSharedPreferences("CapWebViewSettings",Context.MODE_PRIVATE).edit().remove("serverBasePath").commit();
  try{
   base=json(read(c.getAssets().open("public/ui-build.json"),65536));active=base;
   if(base.optInt("abi")!=ABI)return null;
   root=new File(c.getNoBackupFilesDir(),"moneybox-ota-v2");mkdir(root);status="current";
   if(file("trial").exists()){delete(file("pending.json"));delete(file("trial"));}
   JSONObject good=load("good.json"),candidate=load("pending.json");
   if(candidate!=null&&(good==null||candidate.optLong("sequence")>good.optLong("sequence"))){
    try{String path=extract(c,candidate);write(file("trial"),candidate.getString("build").getBytes(StandardCharsets.UTF_8));active=meta(candidate);trial=true;webPath=path;return path;}catch(Exception failed){delete(file("pending.json"));delete(file("trial"));}
   }
   if(good!=null){webPath=extract(c,good);active=meta(good);}
   cleanup(webPath);return webPath;
  }catch(Exception e){status="rejected";webPath=null;active=base;trial=false;return null;}
 }
 private static JSObject info(){JSObject r=new JSObject();r.put("state",checking.get()?"checking":status);r.put("nativeVersion",OtaBuild.NATIVE_VERSION);if(active!=null){r.put("version",active.optString("version"));r.put("build",active.optString("build"));}if(pending!=null)r.put("pending",pending.optString("build"));return r;}
 @PluginMethod public void openInstaller(PluginCall call){
  String platform=call.getString("platform");
  if(!"android".equals(platform)&&!"windows".equals(platform)){call.reject("Invalid platform");return;}
  android.net.Uri uri=android.net.Uri.parse("https://web.money-box.workers.dev/api/v1/download/"+platform);
  try{
   getActivity().startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW,uri));
   call.resolve();
  }catch(RuntimeException e){call.reject("Cannot open browser");}
 }
 @PluginMethod public void healthy(PluginCall call){
  synchronized(MoneyboxOta.class){try{
   if(active==null||!active.getString("build").equals(call.getString("build"))){call.reject("OTA build mismatch");return;}
   if(trial){if(!file("pending.json").renameTo(file("good.json")))throw new IOException("promotion");delete(file("trial"));trial=false;cleanup(webPath);}
   call.resolve();
  }catch(Exception e){call.reject("OTA startup confirmation failed");}}
 }
 @PluginMethod public void status(PluginCall call){call.resolve(info());}
 private static byte[] download()throws Exception{
  HttpsURLConnection c=(HttpsURLConnection)new URL(URL_STRING).openConnection();c.setInstanceFollowRedirects(false);c.setConnectTimeout(8000);c.setReadTimeout(30000);c.setRequestProperty("Cache-Control","no-cache");
  try{if(c.getResponseCode()!=200)throw new IOException("download");return read(c.getInputStream(),MAX_WIRE);}finally{c.disconnect();}
 }
 @PluginMethod public void check(PluginCall call){
  if(root==null||trial||!checking.compareAndSet(false,true)){call.resolve(info());return;}
  new Thread(()->{
   try{
    byte[] wire;try{wire=download();}catch(Exception e){status=pending==null?"offline":"ready";return;}
    JSONObject p;try{p=decode(wire);}catch(Exception e){status=pending==null?"rejected":"ready";return;}
    if(p.optInt("abi")!=ABI||!p.optString("ocr").equals(base.optString("ocr"))||!p.optString("nativeFingerprint").equals(base.optString("nativeFingerprint"))||p.optLong("sourceEpoch")<active.optLong("sourceEpoch")){status=pending==null?"incompatible":"ready";return;}
    long seen=0;try{seen=Long.parseLong(new String(read(new FileInputStream(file("seen")),100),StandardCharsets.UTF_8));}catch(Exception ignored){}
    if(p.optLong("sequence")<=Math.max(seen,Math.max(base.optLong("sequence"),active.optLong("sequence")))){status=pending==null?"current":"ready";return;}
    write(file("seen"),Long.toString(p.getLong("sequence")).getBytes(StandardCharsets.UTF_8));write(file("pending.json"),wire);pending=meta(p);status="ready";
   }catch(Exception e){status=pending==null?"rejected":"ready";}finally{checking.set(false);call.resolve(info());}
  },"moneybox-ota").start();
 }
}
