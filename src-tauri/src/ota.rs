use std::{borrow::Cow,collections::HashMap,fs::{self,File,OpenOptions},io::{Read,Write},path::{Path,PathBuf},sync::{Arc,Mutex},time::Duration};
use base64::{engine::general_purpose::STANDARD as B64,Engine};
use flate2::read::GzDecoder;
use rsa::{RsaPublicKey,pkcs8::DecodePublicKey,pkcs1v15::{VerifyingKey,Signature},signature::Verifier,sha2::Sha256};
use serde::Deserialize;
use serde_json::{json,Value};
use tauri::{Assets,Context,State,Wry,utils::assets::{AssetKey,AssetsIter,CspHash}};

const TRUST:&str=include_str!("../../native/ota-public-key.txt");
const URL:&str="https://speedbox-accounting.fc25.workers.dev/ota/release.json";
const MAX_WIRE:usize=24*1024*1024;
const MAX_PLAIN:usize=48*1024*1024;
const ABI:u32=1;
#[derive(Clone,Deserialize,PartialEq,Eq)]
struct Meta{abi:u32,sequence:u64,#[serde(rename="sourceEpoch")] source_epoch:u64,version:String,build:String,ocr:String,#[serde(rename="nativeFingerprint")] native_fingerprint:String}
#[derive(Deserialize)]
struct Wire{payload:String,signature:String}
#[derive(Deserialize)]
struct Package{#[serde(flatten)] meta:Meta,files:HashMap<String,String>}
struct Bundle{meta:Meta,files:HashMap<String,Vec<u8>>}
type Result<T>=std::result::Result<T,Box<dyn std::error::Error+Send+Sync>>;
fn key()->Result<RsaPublicKey>{Ok(RsaPublicKey::from_public_key_der(&B64.decode(TRUST.trim())?)?)}
fn bounded(mut r:impl Read,limit:usize)->Result<Vec<u8>>{let mut b=Vec::new();r.by_ref().take(limit as u64+1).read_to_end(&mut b)?;if b.len()>limit{return Err("oversize".into())}Ok(b)}
fn valid_path(p:&str)->bool{!p.is_empty()&&p.len()<=240&&p.bytes().all(|c|c.is_ascii_alphanumeric()||b"._/-".contains(&c))&&p.split('/').all(|c|!c.is_empty()&&c!="."&&c!="..")&&!p.starts_with("ocr/")&&!p.starts_with("ota/")&&p!="sw.js"&&p!="_headers"}
fn decode(wire:&[u8])->Result<Bundle>{
 if wire.len()>MAX_WIRE{return Err("oversize".into())}
 let e:Wire=serde_json::from_slice(wire)?;let payload=B64.decode(e.payload)?;
 let sig=Signature::try_from(B64.decode(e.signature)?.as_slice())?;
 VerifyingKey::<Sha256>::new(key()?).verify(&payload,&sig)?;
 let plain=bounded(GzDecoder::new(payload.as_slice()),MAX_PLAIN)?;
 let p:Package=serde_json::from_slice(&plain)?;
 if p.meta.sequence==0||p.meta.source_epoch==0||p.files.len()<2||p.files.len()>4000{return Err("metadata".into())}
 let mut files=HashMap::new();let mut size=0;
 for (name,data) in p.files{if !valid_path(&name){return Err("path".into())}let bytes=B64.decode(data)?;size+=bytes.len();if size>MAX_PLAIN{return Err("oversize".into())}files.insert(name,bytes);}
 if !files.contains_key("index.html"){return Err("index missing".into())}
 let m:Meta=serde_json::from_slice(files.get("ui-build.json").ok_or("metadata missing")?)?;
 if m!=p.meta{return Err("metadata mismatch".into())}
 Ok(Bundle{meta:p.meta,files})
}
fn compatible(m:&Meta,base:&Meta)->bool{m.abi==ABI&&base.abi==ABI&&m.ocr==base.ocr&&m.native_fingerprint==base.native_fingerprint&&m.source_epoch>=base.source_epoch&&m.sequence>base.sequence}
fn write_atomic(path:&Path,data:&[u8])->Result<()>{let tmp=path.with_extension("tmp");let mut f=File::create(&tmp)?;f.write_all(data)?;f.sync_all()?;drop(f);fs::rename(tmp,path)?;Ok(())}
fn read_bundle(path:&Path,base:&Meta)->Option<Bundle>{let data=bounded(File::open(path).ok()?,MAX_WIRE).ok()?;let b=decode(&data).ok()?;compatible(&b.meta,base).then_some(b)}
struct Empty;
impl Assets<Wry> for Empty{
 fn get(&self,_:&AssetKey)->Option<Cow<'_,[u8]>>{None}
 fn iter(&self)->Box<AssetsIter<'_>>{Box::new(std::iter::empty())}
 fn csp_hashes(&self,_:&AssetKey)->Box<dyn Iterator<Item=CspHash<'_>>+'_>{Box::new(std::iter::empty())}
}
struct LiveAssets{bundle:Bundle,embedded:Box<dyn Assets<Wry>>}
impl Assets<Wry> for LiveAssets{
 fn get(&self,k:&AssetKey)->Option<Cow<'_,[u8]>>{let p=k.as_ref().trim_start_matches('/');if p.starts_with("ocr/"){return self.embedded.get(k)}self.bundle.files.get(p).map(|v|Cow::Borrowed(v.as_slice()))}
 fn iter(&self)->Box<AssetsIter<'_>>{self.embedded.iter()}
 fn csp_hashes(&self,_:&AssetKey)->Box<dyn Iterator<Item=CspHash<'_>>+'_>{Box::new(std::iter::empty())}
}
pub(crate) struct Inner{dir:Option<PathBuf>,base:Meta,active:Meta,trial:bool,pending:Option<Meta>,status:String,_lock:Option<File>}
pub(crate) type OtaState=Arc<Mutex<Inner>>;
fn info(i:&Inner)->Value{json!({"state":i.status,"version":i.active.version,"build":i.active.build,"pending":i.pending.as_ref().map(|m|&m.build),"nativeVersion":env!("CARGO_PKG_VERSION")})}
pub fn prepare(context:&mut Context<Wry>)->OtaState{
 let baseline=context.assets().get(&AssetKey::from("ui-build.json")).and_then(|b|serde_json::from_slice::<Meta>(&b).ok()).unwrap_or(Meta{abi:0,sequence:0,source_epoch:0,version:env!("CARGO_PKG_VERSION").into(),build:"dev".into(),ocr:String::new(),native_fingerprint:String::new()});
 let mut i=Inner{dir:None,base:baseline.clone(),active:baseline,trial:false,pending:None,status:"unconfigured".into(),_lock:None};
 if key().is_err()||i.base.abi!=ABI{return Arc::new(Mutex::new(i))}
 let dir=match std::env::var_os("LOCALAPPDATA"){Some(p)=>PathBuf::from(p).join("ir.speedbox.accounting").join("ota-v1"),None=>return Arc::new(Mutex::new(i))};
 if fs::create_dir_all(&dir).is_err(){return Arc::new(Mutex::new(i))}
 let lock=match OpenOptions::new().create(true).read(true).write(true).open(dir.join("lock")){Ok(f)=>f,Err(_)=>return Arc::new(Mutex::new(i))};
 if fs2::FileExt::try_lock_exclusive(&lock).is_err(){return Arc::new(Mutex::new(i))}
 i._lock=Some(lock);i.dir=Some(dir.clone());i.status="current".into();
 // A trial that never acknowledged a rendered UI must not replace the known-good bundle.
 if dir.join("trial").exists(){let _=fs::remove_file(dir.join("pending.json"));let _=fs::remove_file(dir.join("trial"));}
 let mut selected=None;
 if let Some(b)=read_bundle(&dir.join("pending.json"),&i.base){
  let good=read_bundle(&dir.join("good.json"),&i.base);
  if good.as_ref().map_or(true,|g|b.meta.sequence>g.meta.sequence)&&write_atomic(&dir.join("trial"),b.meta.build.as_bytes()).is_ok(){i.trial=true;selected=Some(b)}
 }
 if selected.is_none(){selected=read_bundle(&dir.join("good.json"),&i.base);}
 if let Some(b)=selected{i.active=b.meta.clone();let embedded=context.set_assets(Box::new(Empty));context.set_assets(Box::new(LiveAssets{bundle:b,embedded}));}
 Arc::new(Mutex::new(i))
}
#[tauri::command]
pub fn ota_healthy(build:String,state:State<'_,OtaState>)->std::result::Result<(),String>{
 let mut i=state.lock().map_err(|_|"OTA lock".to_string())?;
 if i.base.abi==0{return Ok(())}if i.active.build!=build{return Err("OTA build mismatch".into())}
 if i.trial{
  let dir=i.dir.clone().ok_or("OTA path")?;
  fs::rename(dir.join("pending.json"),dir.join("good.json")).map_err(|e|e.to_string())?;
  fs::remove_file(dir.join("trial")).map_err(|e|e.to_string())?;
  i.trial=false;
 }Ok(())
}
#[tauri::command]
pub fn ota_status(state:State<'_,OtaState>)->Value{match state.try_lock(){Ok(i)=>info(&i),Err(_)=>json!({"state":"checking","nativeVersion":env!("CARGO_PKG_VERSION")})}}
fn download()->Result<Vec<u8>>{let client=reqwest::blocking::Client::builder().redirect(reqwest::redirect::Policy::none()).connect_timeout(Duration::from_secs(8)).timeout(Duration::from_secs(75)).build()?;let response=client.get(URL).header("Cache-Control","no-cache").send()?;if !response.status().is_success(){return Err("download".into())}bounded(response,MAX_WIRE)}
fn check(i:&mut Inner)->Value{
 let dir=match i.dir.clone(){Some(d)=>d,None=>return info(i)};
 if i.trial{return info(i)}
 let result=(||->Result<()>{
  let wire=match download(){Ok(w)=>w,Err(_)=>{i.status=if i.pending.is_some(){"ready"}else{"offline"}.into();return Ok(())}};
  let b=match decode(&wire){Ok(b)=>b,Err(_)=>{i.status=if i.pending.is_some(){"ready"}else{"rejected"}.into();return Ok(())}};
  if b.meta.abi!=ABI||b.meta.ocr!=i.base.ocr||b.meta.native_fingerprint!=i.base.native_fingerprint||b.meta.source_epoch<i.active.source_epoch{i.status=if i.pending.is_some(){"ready"}else{"incompatible"}.into();return Ok(())}
  let seen=fs::read_to_string(dir.join("seen")).ok().and_then(|s|s.parse::<u64>().ok()).unwrap_or(0);
  if b.meta.sequence<=i.active.sequence.max(i.base.sequence).max(seen){i.status=if i.pending.is_some(){"ready"}else{"current"}.into();return Ok(())}
  write_atomic(&dir.join("seen"),b.meta.sequence.to_string().as_bytes())?;
  write_atomic(&dir.join("pending.json"),&wire)?;
  i.pending=Some(b.meta);i.status="ready".into();Ok(())
 })();
 if result.is_err(){i.status=if i.pending.is_some(){"ready"}else{"rejected"}.into()}
 info(i)
}
#[tauri::command]
pub async fn ota_check(state:State<'_,OtaState>)->std::result::Result<Value,String>{let state=state.inner().clone();tauri::async_runtime::spawn_blocking(move||{let mut i=state.lock().map_err(|_|"OTA lock".to_string())?;Ok(check(&mut i))}).await.map_err(|e|e.to_string())?}
#[cfg(test)]
mod tests{use super::*;#[test]fn paths_are_confined(){for p in ["../x","/x","a/../x","a\\x","ocr/x","ota/x","sw.js","a//x"]{assert!(!valid_path(p))}assert!(valid_path("assets/main-123.js"));}}
