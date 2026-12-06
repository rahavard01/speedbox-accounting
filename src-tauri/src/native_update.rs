//! Signed full Windows updates. Never load remote code in the WebView.
//! Stage a verified NSIS package, then install on normal exit without relaunch.
use serde_json::{json, Value};
use std::{fs::{self, File, OpenOptions}, io::{Read, Write}, path::{Path, PathBuf},
    sync::{Mutex, atomic::{AtomicBool, Ordering}}, time::Duration};
use tauri::{AppHandle, Manager, State};
use tauri_plugin_updater::{Update, Updater, UpdaterExt};

pub(crate) const PUBLIC_KEY: &str = match option_env!("MONEYBOX_UPDATER_PUBLIC_KEY") { Some(v) => v, None => "" };
const BUILD: &str = match option_env!("MONEYBOX_NATIVE_BUILD") { Some(v) => v, None => "0.0" };
const REPO: &str = "/rahavard01/speedbox-accounting/releases/download/";
const MAX_INSTALLER: usize = 64 * 1024 * 1024;
const MAX_META: usize = 64 * 1024;

#[derive(Default)]
pub(crate) struct UpdateState { checking: AtomicBool, status: Mutex<Option<Value>> }
type Result<T> = std::result::Result<T, String>;

fn build_number(s: &str) -> Option<(u64,u64)> {
    let (run, attempt) = s.split_once('.')?;
    Some((run.parse().ok()?, attempt.parse().ok()?))
}
fn info(state: &str, pending: Option<&str>) -> Value {
    json!({"state":state,"nativeVersion":env!("CARGO_PKG_VERSION"),"nativeBuild":BUILD,"pending":pending})
}
fn set(state: &UpdateState, value: Value) -> Value {
    if let Ok(mut s) = state.status.lock() { *s = Some(value.clone()); }
    value
}
fn updater(app: &AppHandle) -> Result<Updater> {
    if PUBLIC_KEY.is_empty() { return Err("No native update key".into()); }
    app.updater_builder()
        .timeout(Duration::from_secs(90))
        .restart_after_install(false)
        .version_comparator(|current, release| {
            let remote = &release.version;
            if !remote.pre.is_empty() { return false; }
            let Some(next) = remote.build.as_str().strip_prefix("build.").and_then(build_number) else { return false; };
            let base = (current.major,current.minor,current.patch);
            let new_base = (remote.major,remote.minor,remote.patch);
            new_base > base || (new_base == base && next > build_number(BUILD).unwrap_or((0,0)))
        })
        .build().map_err(|e|e.to_string())
}
fn valid_url(update: &Update) -> bool {
    let u = &update.download_url;
    let Some((version, build)) = update.version.split_once("+build.") else { return false; };
    if build_number(build).is_none() { return false; }
    let expected = format!("{REPO}v{version}-build.{build}/MONEYBOX-Windows-{version}.exe");
    u.scheme()=="https" && u.host_str()==Some("github.com") && u.port_or_known_default()==Some(443)
        && u.username().is_empty() && u.password().is_none() && u.query().is_none() && u.fragment().is_none()
        && u.path()==expected
}
fn dir(app: &AppHandle) -> Result<PathBuf> {
    let d=app.path().app_local_data_dir().map_err(|e|e.to_string())?.join("native-update-v1");
    fs::create_dir_all(&d).map_err(|e|e.to_string())?;
    Ok(d)
}
fn lock(d: &Path) -> Result<File> {
    let file=OpenOptions::new().create(true).read(true).write(true).open(d.join("lock")).map_err(|e|e.to_string())?;
    fs2::FileExt::try_lock_exclusive(&file).map_err(|e|e.to_string())?;
    Ok(file)
}
fn read_stage(path: &Path) -> Result<(Value,Vec<u8>)> {
    let mut file=File::open(path).map_err(|e|e.to_string())?;
    let mut size=[0u8;4]; file.read_exact(&mut size).map_err(|e|e.to_string())?;
    let n=u32::from_le_bytes(size) as usize;
    if n==0 || n>MAX_META { return Err("Invalid update metadata size".into()); }
    let mut meta=vec![0;n]; file.read_exact(&mut meta).map_err(|e|e.to_string())?;
    let mut bytes=Vec::new(); file.take(MAX_INSTALLER as u64+1).read_to_end(&mut bytes).map_err(|e|e.to_string())?;
    if bytes.is_empty()||bytes.len()>MAX_INSTALLER { return Err("Invalid installer size".into()); }
    Ok((serde_json::from_slice(&meta).map_err(|e|e.to_string())?,bytes))
}
fn write_stage(d: &Path, update: &Update, bytes: &[u8]) -> Result<()> {
    let meta=serde_json::to_vec(&update.raw_json).map_err(|e|e.to_string())?;
    if meta.len()>MAX_META || bytes.is_empty() || bytes.len()>MAX_INSTALLER { return Err("Update size".into()); }
    let tmp=d.join("pending.tmp"); let mut file=File::create(&tmp).map_err(|e|e.to_string())?;
    file.write_all(&(meta.len() as u32).to_le_bytes()).and_then(|_|file.write_all(&meta))
        .and_then(|_|file.write_all(bytes)).and_then(|_|file.sync_all()).map_err(|e|e.to_string())?;
    drop(file);
    fs::rename(tmp,d.join("pending.bin")).map_err(|e|e.to_string())
}
fn cached(d: &Path, u: &Updater) -> Option<(Update,Vec<u8>)> {
    let path=d.join("pending.bin");
    if !path.is_file() {return None;}
    let candidate=(||{
        let (meta,bytes)=read_stage(&path).ok()?;
        let update=u.restore_update(meta).ok()??;
        if !valid_url(&update) || update.verify(&bytes).is_err(){return None;}
        Some((update,bytes))
    })();
    if candidate.is_none(){let _=fs::remove_file(path);}
    candidate
}
#[tauri::command]
pub(crate) fn native_update_status(state: State<'_,UpdateState>) -> Value {
    state.status.lock().ok().and_then(|s|s.clone()).unwrap_or_else(||info(if PUBLIC_KEY.is_empty(){"unconfigured"}else{"current"},None))
}
struct CheckGuard<'a>(&'a AtomicBool);
impl Drop for CheckGuard<'_>{fn drop(&mut self){self.0.store(false,Ordering::Release);}}
#[tauri::command]
pub(crate) async fn native_update_check(app: AppHandle, state: State<'_,UpdateState>) -> Result<Value> {
    if PUBLIC_KEY.is_empty(){return Ok(set(&state,info("unconfigured",None)));}
    if state.checking.swap(true,Ordering::AcqRel){return Ok(native_update_status(state));}
    let _guard=CheckGuard(&state.checking);
    set(&state,info("checking",None));
    let result: Result<Value> = async {
        let d=dir(&app)?; let _lock=lock(&d)?;
        let u=updater(&app)?;
        if let Some((update,_))=cached(&d,&u){return Ok(info("ready",Some(&update.version)));}
        let Some(mut update)=u.check().await.map_err(|e|e.to_string())? else{return Ok(info("current",None));};
        if !valid_url(&update){return Err("Untrusted download origin".into());}
        // The official updater verifies both the installer signature and announced version.
        update.timeout = Some(Duration::from_secs(120));
        set(&state,info("downloading",Some(&update.version)));
        let bytes=update.download(|_,_|{},||{}).await.map_err(|e|e.to_string())?;
        write_stage(&d,&update,&bytes)?;
        Ok(info("ready",Some(&update.version)))
    }.await;
    match result {
        Ok(value)=>Ok(set(&state,value)),
        Err(error)=>{eprintln!("Native update check: {error}");Ok(set(&state,info("offline",None)))}
    }
}
pub(crate) fn apply_on_exit(app: &AppHandle) {
    if PUBLIC_KEY.is_empty(){return;}
    let Ok(d)=dir(app) else{return;};
    let Ok(_lock)=lock(&d) else{return;};
    let Ok(u)=updater(app) else{return;};
    if let Some((update,bytes))=cached(&d,&u) {
        // NSIS /UPDATE preserves existing application data and installed shortcuts.
        // On success the official updater starts the installer and exits; no auto-relaunch.
        if let Err(e)=update.install(bytes){eprintln!("Native update install: {e}");}
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn build_numbers_are_numeric(){assert!(build_number("100.1")>build_number("99.5"));assert_eq!(build_number("3.2"),Some((3,2)));assert!(build_number("3").is_none());assert!(build_number("a.1").is_none());}
    #[test] fn rejects_oversized_metadata(){let p=std::env::temp_dir().join(format!("mbx-native-test-{}",std::process::id()));fs::write(&p,(MAX_META as u32+1).to_le_bytes()).unwrap();assert!(read_stage(&p).is_err());let _=fs::remove_file(p);}
}

/// CI checks the exact executable's embedded public key against its signed installer.
pub(crate) fn verify_own_installer(path: &Path, signature_path: &Path) -> Result<()> {
    use base64::{engine::general_purpose::STANDARD, Engine};
    use minisign_verify::{PublicKey, Signature};
    let decode = |s: &str| -> Result<String> {
        String::from_utf8(STANDARD.decode(s.trim()).map_err(|e|e.to_string())?).map_err(|e|e.to_string())
    };
    let public = PublicKey::decode(&decode(PUBLIC_KEY)?).map_err(|e|e.to_string())?;
    let signature = Signature::decode(&decode(&fs::read_to_string(signature_path).map_err(|e|e.to_string())?)?).map_err(|e|e.to_string())?;
    let mut bytes = Vec::new();
    File::open(path).map_err(|e|e.to_string())?.take(MAX_INSTALLER as u64+1).read_to_end(&mut bytes).map_err(|e|e.to_string())?;
    if bytes.is_empty() || bytes.len()>MAX_INSTALLER { return Err("Installer size".into()); }
    public.verify(&bytes,&signature,true).map_err(|e|e.to_string())?;
    let expected = format!("{}+build.{}",env!("CARGO_PKG_VERSION"),BUILD);
    let bound = signature.trusted_comment().split('\t').find_map(|field|field.strip_prefix("version:"));
    if bound != Some(expected.as_str()) { return Err("Signed version mismatch".into()); }
    Ok(())
}
