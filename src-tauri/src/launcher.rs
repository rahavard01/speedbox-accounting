//! Stable Windows launcher: the installed executable remains in place and launches
//! a signed, versioned application binary (or itself as the installed baseline).
//! No installer runs for launcher-aware updates. Account storage is not migrated.
use crate::native_update::{self, BUILD, PUBLIC_KEY};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{fs::{self, File, OpenOptions}, io::{Read, Write}, path::{Path, PathBuf}, process::{Child, Command, ExitStatus}, sync::{Arc, atomic::{AtomicBool, Ordering}}, thread, time::{Duration, Instant, SystemTime, UNIX_EPOCH}};

const REPO: &str = "https://github.com/rahavard01/speedbox-accounting/releases/";
const CHILD: &str = "--moneybox-launcher-child";
const ROOT_ENV: &str = "MONEYBOX_LAUNCHER_ROOT";
const HEALTH_ENV: &str = "MONEYBOX_LAUNCHER_HEALTH";
const EXE_ENV: &str = "MONEYBOX_LAUNCHER_EXE";
const MAX_BINARY: usize = 128 * 1024 * 1024;
const MAX_JSON: usize = 64 * 1024;
type Result<T> = std::result::Result<T, String>;

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
struct Version([u64; 5]);
impl Version {
    fn parse(s: &str) -> Option<Self> {
        if s.len() > 80 { return None; }
        let (v,b)=s.split_once("+build.")?;
        let parts: Vec<_>=v.split('.').chain(b.split('.')).collect();
        if v.split('.').count()!=3 || b.split('.').count()!=2 {return None;}
        let mut numbers=[0;5];
        for (i,p) in parts.iter().enumerate() {
            if p.is_empty() || !p.bytes().all(|c|c.is_ascii_digit()) || (p.len()>1 && p.starts_with('0')) {return None;}
            numbers[i]=p.parse().ok()?;
        }
        Some(Self(numbers))
    }
}
fn version()->String {format!("{}+build.{}",env!("CARGO_PKG_VERSION"),BUILD)}
fn newer(a:&str,b:&str)->bool {match (Version::parse(a),Version::parse(b)){(Some(a),Some(b))=>a>b,_=>false}}
fn newer_than_optional(a:&str,b:Option<&str>)->bool {Version::parse(a).is_some() && b.map_or(true,|b|newer(a,b))}
fn version_url(v:&str)->Option<String> {
    Version::parse(v)?;
    let (base,build)=v.split_once("+build.")?;
    Some(format!("{REPO}download/v{base}-build.{build}/MONEYBOX-Application-{base}.exe"))
}
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
struct State {good:Option<String>,pending:Option<String>,trial:Option<String>,rejected:Option<String>}
impl State {
    fn sanitize(&mut self){for field in [&mut self.good,&mut self.pending,&mut self.trial,&mut self.rejected]{if field.as_deref().and_then(Version::parse).is_none(){*field=None;}}}
    fn reject(&mut self,v:&str){if newer_than_optional(v,self.rejected.as_deref()){self.rejected=Some(v.into());}if self.pending.as_deref()==Some(v){self.pending=None;}self.trial=None;}
    fn recover(&mut self){if let Some(v)=self.trial.clone(){self.reject(&v);}}
    fn promote(&mut self,v:&str){self.good=Some(v.into());self.pending=None;self.trial=None;}
}
#[derive(Deserialize)]
struct Manifest{version:String,url:String,signature:String}
fn err(e:impl std::fmt::Display)->String{e.to_string()}
fn read_bounded(path:&Path,max:usize)->Result<Vec<u8>>{
    let mut data=Vec::new();File::open(path).map_err(err)?.take(max as u64+1).read_to_end(&mut data).map_err(err)?;
    if data.len()>max{return Err("file too large".into());}Ok(data)
}
fn atomic_write(path:&Path,data:&[u8])->Result<()>{
    let tmp=path.with_extension("tmp");
    let mut file=File::create(&tmp).map_err(err)?;file.write_all(data).and_then(|_|file.sync_all()).map_err(err)?;drop(file);
    fs::rename(tmp,path).map_err(err)
}
fn save(root:&Path,s:&State)->Result<()>{atomic_write(&root.join("state.json"),&serde_json::to_vec(s).map_err(err)?)}
fn status(root:&Path,state:&str,pending:Option<&str>){
    if let Ok(bytes)=serde_json::to_vec(&json!({"state":state,"pending":pending})){let _=atomic_write(&root.join("status.json"),&bytes);}
}
fn directory(root:&Path,v:&str)->Option<PathBuf>{Version::parse(v)?;Some(root.join("versions").join(v))}
fn verify_candidate(root:&Path,v:&str)->Result<PathBuf>{
    let dir=directory(root,v).ok_or("invalid version")?;
    let exe=dir.join("application.exe");
    let signature=String::from_utf8(read_bounded(&dir.join("application.sig"),MAX_JSON)?).map_err(err)?;
    let bytes=read_bounded(&exe,MAX_BINARY)?;
    native_update::verify_signed(&bytes,&signature,v)?;
    Ok(exe)
}
fn root_dir()->Result<PathBuf>{
    let root=std::env::var_os("LOCALAPPDATA").ok_or("LOCALAPPDATA missing")?;
    let root=PathBuf::from(root).join("ir.speedbox.accounting").join("launcher-v1");
    fs::create_dir_all(root.join("versions")).map_err(err)?;Ok(root)
}
fn client()->Result<reqwest::blocking::Client>{
    reqwest::blocking::Client::builder().https_only(true).timeout(Duration::from_secs(120))
        .connect_timeout(Duration::from_secs(10)).user_agent("MONEYBOX-Windows-Launcher/1")
        .redirect(reqwest::redirect::Policy::custom(|a|{
            let u=a.url();
            let allowed=u.scheme()=="https" && u.port_or_known_default()==Some(443) && u.username().is_empty() && u.password().is_none() &&
                matches!(u.host_str(),Some("github.com"|"release-assets.githubusercontent.com"|"objects.githubusercontent.com"|"github-releases.githubusercontent.com"));
            if allowed&&a.previous().len()<5{a.follow()}else{a.error("untrusted redirect")}
        })).build().map_err(err)
}
fn fetch(client:&reqwest::blocking::Client,url:&str,max:usize)->Result<Vec<u8>>{
    let response=client.get(url).send().map_err(err)?.error_for_status().map_err(err)?;
    if response.content_length().is_some_and(|n|n>max as u64){return Err("download too large".into());}
    let mut data=Vec::new();response.take(max as u64+1).read_to_end(&mut data).map_err(err)?;
    if data.is_empty()||data.len()>max{return Err("download size".into());}Ok(data)
}
fn check(root:&Path,s:&mut State,current:&str,stop:&AtomicBool)->Result<()>{
    if let Some(p)=s.pending.clone(){
        if newer(&p,current)&&newer_than_optional(&p,s.rejected.as_deref())&&verify_candidate(root,&p).is_ok(){status(root,"ready",Some(&p));return Ok(());}
        s.pending=None;save(root,s)?;
    }
    status(root,"checking",None);
    let client=client()?;
    let bytes=fetch(&client,&format!("{REPO}latest/download/launcher.json"),MAX_JSON)?;
    let manifest:Manifest=serde_json::from_slice(&bytes).map_err(err)?;
    if version_url(&manifest.version).as_deref()!=Some(manifest.url.as_str())||manifest.signature.len()>MAX_JSON{return Err("invalid launcher manifest".into());}
    if !newer(&manifest.version,current)||!newer_than_optional(&manifest.version,s.rejected.as_deref()){status(root,"current",None);return Ok(());}
    if stop.load(Ordering::Acquire){return Ok(());}
    status(root,"downloading",Some(&manifest.version));
    let binary=fetch(&client,&manifest.url,MAX_BINARY)?;
    native_update::verify_signed(&binary,&manifest.signature,&manifest.version)?;
    if stop.load(Ordering::Acquire){return Ok(());}
    let stage=root.join("versions").join(".stage");
    if stage.exists(){fs::remove_dir_all(&stage).map_err(err)?;}
    fs::create_dir(&stage).map_err(err)?;
    atomic_write(&stage.join("application.exe"),&binary)?;
    atomic_write(&stage.join("application.sig"),manifest.signature.as_bytes())?;
    let dest=directory(root,&manifest.version).ok_or("invalid version")?;
    if dest.exists(){fs::remove_dir_all(&dest).map_err(err)?;}
    fs::rename(&stage,&dest).map_err(err)?;
    if stop.load(Ordering::Acquire){return Ok(());}
    let mut next=s.clone();next.pending=Some(manifest.version.clone());save(root,&next)?;*s=next;
    status(root,"ready",Some(&manifest.version));
    // Keep installed baseline, current and last known-good; clean only other signed-version slots.
    if let Ok(entries)=fs::read_dir(root.join("versions")){for e in entries.flatten(){
        let name=e.file_name().to_string_lossy().to_string();
        if Version::parse(&name).is_some()&&name!=current&&Some(name.as_str())!=s.good.as_deref()&&Some(name.as_str())!=s.pending.as_deref(){let _=fs::remove_dir_all(e.path());}
    }}
    Ok(())
}
fn update_loop(root:PathBuf,mut s:State,current:String,stop:Arc<AtomicBool>){
    let mut due=Instant::now();
    while !stop.load(Ordering::Acquire){
        let request=root.join("refresh");
        if Instant::now()>=due||request.is_file(){
            let _=fs::remove_file(request);
            if let Err(e)=check(&root,&mut s,&current,&stop){eprintln!("MONEYBOX launcher check: {e}");status(&root,"offline",s.pending.as_deref());}
            due=Instant::now()+Duration::from_secs(30*60);
        }
        thread::sleep(Duration::from_millis(500));
    }
}
fn health_path(root:&Path)->PathBuf{
    let stamp=SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_nanos();
    root.join(format!("health-{}-{stamp}",std::process::id()))
}
fn spawn(exe:&Path,stable:&Path,root:&Path,health:&Path)->Result<Child>{
    let mut command=Command::new(exe);
    command.arg(CHILD).env(ROOT_ENV,root).env(EXE_ENV,stable).env(HEALTH_ENV,health);
    if let Some(parent)=exe.parent(){command.current_dir(parent);}
    command.spawn().map_err(err)
}
fn healthy(path:&Path,v:&str)->bool{read_bounded(path,256).ok().and_then(|b|String::from_utf8(b).ok()).is_some_and(|s|s==v)}
// Return whether a pre-health trial failed and should immediately retry the known-good app.
fn run(root:&Path,stable:&Path,exe:&Path,v:&str,s:&mut State,trial:bool)->Result<bool>{
    let health=health_path(root);
    let mut child=match spawn(exe,stable,root,&health){Ok(c)=>c,Err(e)=>{if trial{s.reject(v);let _=save(root,s);}return Err(e)}};
    if trial {
        let deadline=Instant::now()+Duration::from_secs(45);
        loop {
            if healthy(&health,v){
                let mut next=s.clone();next.promote(v);
                if save(root,&next).is_ok(){*s=next;break;}
                // Never overwrite a prior good state if promotion could not persist.
                let _=child.wait();let _=fs::remove_file(&health);return Ok(false);
            }
            if let Some(exit)=child.try_wait().map_err(err)?{
                if healthy(&health,v){let mut next=s.clone();next.promote(v);if save(root,&next).is_ok(){*s=next;}let _=fs::remove_file(&health);return Ok(false);}
                s.reject(v);let _=save(root,s);let _=fs::remove_file(&health);
                return Ok(!exit.success());
            }
            if Instant::now()>=deadline{
                // Do not kill or reopen an app that may be in use. Reject on the next launch.
                let exit=child.wait().map_err(err)?;s.reject(v);let _=save(root,s);let _=fs::remove_file(&health);return Ok(!exit.success());
            }
            thread::sleep(Duration::from_millis(250));
        }
    }
    let stop=Arc::new(AtomicBool::new(false));
    let worker_stop=stop.clone();let worker_root=root.to_owned();let worker_state=s.clone();let current=v.to_owned();
    status(root,"idle",None);
    thread::spawn(move||update_loop(worker_root,worker_state,current,worker_stop));
    let result:std::io::Result<ExitStatus>=child.wait();
    stop.store(true,Ordering::Release);let _=fs::remove_file(&health);
    // The process exits without waiting on network IO. Only atomically committed stages survive.
    result.map_err(err)?;Ok(false)
}
fn good(root:&Path,stable:&Path,baseline:&str,s:&mut State)->(PathBuf,String){
    if let Some(v)=s.good.clone(){if newer(&v,baseline){if let Ok(exe)=verify_candidate(root,&v){return (exe,v);}}}
    s.good=None;(stable.to_owned(),baseline.to_owned())
}
pub(crate) fn maybe_launch()->bool {
    if PUBLIC_KEY.is_empty(){return false;}
    if std::env::args_os().nth(1).as_deref()==Some(std::ffi::OsStr::new(CHILD)) && std::env::var_os(ROOT_ENV).is_some() && std::env::var_os(HEALTH_ENV).is_some(){return false;}
    let Ok(stable)=std::env::current_exe() else{return false;};
    let Ok(root)=root_dir() else{return false;};
    let Ok(lock)=OpenOptions::new().create(true).read(true).write(true).open(root.join("lock")) else{return false;};
    if fs2::FileExt::try_lock_exclusive(&lock).is_err(){return true;}
    let baseline=version();
    let mut s:State=read_bounded(&root.join("state.json"),MAX_JSON).ok().and_then(|b|serde_json::from_slice(&b).ok()).unwrap_or_default();
    s.sanitize();s.recover();
    let (mut exe,mut v)=good(&root,&stable,&baseline,&mut s);
    let mut trial=false;
    if let Some(p)=s.pending.clone(){
        if newer(&p,&v)&&newer_than_optional(&p,s.rejected.as_deref()){
            if let Ok(candidate)=verify_candidate(&root,&p){let mut next=s.clone();next.trial=Some(p.clone());if save(&root,&next).is_ok(){s=next;exe=candidate;v=p;trial=true;}}
        }else{s.pending=None;}
    }
    if !trial {let _=save(&root,&s);}
    let result=run(&root,&stable,&exe,&v,&mut s,trial);
    if trial&&matches!(result,Ok(true)|Err(_)){
        s.reject(&v);let _=save(&root,&s);let (fallback,fallback_version)=good(&root,&stable,&baseline,&mut s);
        let _=run(&root,&stable,&fallback,&fallback_version,&mut s,false);
    }else if !trial&&result.is_err()&&exe!=stable{
        s.reject(&v);s.good=None;let _=save(&root,&s);let _=run(&root,&stable,&stable,&baseline,&mut s,false);
    }else if result.is_err(){return false;}
    // Keep the single-instance lock until process termination; the detached network
    // worker must not overlap a new launcher instance during shutdown.
    std::process::exit(0);
}
pub(crate) fn app_status()->Value{
    let mut value=std::env::var_os(ROOT_ENV).and_then(|p|read_bounded(&PathBuf::from(p).join("status.json"),MAX_JSON).ok()).and_then(|b|serde_json::from_slice::<Value>(&b).ok()).filter(Value::is_object).unwrap_or_else(||json!({"state":if PUBLIC_KEY.is_empty(){"unconfigured"}else{"idle"}}));
    value["nativeVersion"]=json!(env!("CARGO_PKG_VERSION"));value["nativeBuild"]=json!(BUILD);value
}
pub(crate) fn request_check()->Value{
    let mut s=app_status();
    if matches!(s["state"].as_str(),Some("ready"|"downloading"|"checking")){return s;}
    if let Some(root)=std::env::var_os(ROOT_ENV){if atomic_write(&PathBuf::from(root).join("refresh"),b"1").is_ok(){s["state"]=json!("checking");}}
    s
}
pub(crate) fn acknowledge()->Result<()> {
    if let Some(marker)=std::env::var_os(HEALTH_ENV){atomic_write(&PathBuf::from(marker),version().as_bytes())?;}Ok(())
}
#[cfg(test)]
mod tests{
    use super::*;
    #[test]fn monotonic_version_and_path(){assert!(newer("0.4.7+build.100.1","0.4.7+build.99.2"));assert!(newer("0.4.8+build.1.1","0.4.7+build.100.1"));assert!(!newer("0.4.6+build.999.1","0.4.7+build.1.1"));assert!(version_url("../app").is_none());assert!(version_url("0.4.7+build.01.1").is_none());assert_eq!(version_url("0.4.7+build.95.1").unwrap(),"https://github.com/rahavard01/speedbox-accounting/releases/download/v0.4.7-build.95.1/MONEYBOX-Application-0.4.7.exe");}
    #[test]fn interrupted_trial_keeps_good(){let mut s=State{good:Some("0.4.7+build.1.1".into()),pending:Some("0.4.8+build.2.1".into()),trial:Some("0.4.8+build.2.1".into()),rejected:None};s.recover();assert_eq!(s.good.as_deref(),Some("0.4.7+build.1.1"));assert!(s.pending.is_none());assert!(s.trial.is_none());assert_eq!(s.rejected.as_deref(),Some("0.4.8+build.2.1"));assert!(!newer_than_optional("0.4.8+build.2.1",s.rejected.as_deref()));s.promote("0.4.8+build.3.1");assert_eq!(s.good.as_deref(),Some("0.4.8+build.3.1"));}
    #[test]fn invalid_state_cannot_escape_version_directory(){let mut s=State{good:Some("..".into()),pending:Some("C:\\temp".into()),trial:None,rejected:None};s.sanitize();assert!(s.good.is_none()&&s.pending.is_none());}
}
