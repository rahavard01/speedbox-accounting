//! Shared signature verifier and commands for the stable Windows launcher.
use std::{fs::{self,File},io::Read,path::Path};
use serde_json::Value;
pub(crate) const PUBLIC_KEY:&str=match option_env!("MONEYBOX_UPDATER_PUBLIC_KEY"){Some(v)=>v,None=>""};
pub(crate) const BUILD:&str=match option_env!("MONEYBOX_NATIVE_BUILD"){Some(v)=>v,None=>"0.0"};
type Result<T>=std::result::Result<T,String>;
pub(crate) fn verify_signed(bytes:&[u8],signature:&str,expected:&str)->Result<()>{
    use base64::{engine::general_purpose::STANDARD,Engine};
    use minisign_verify::{PublicKey,Signature};
    if bytes.is_empty()||bytes.len()>128*1024*1024{return Err("Update size".into());}
    let decode=|s:&str|->Result<String>{String::from_utf8(STANDARD.decode(s.trim()).map_err(|e|e.to_string())?).map_err(|e|e.to_string())};
    let public=PublicKey::decode(&decode(PUBLIC_KEY)?).map_err(|e|e.to_string())?;
    let signature=Signature::decode(&decode(signature)?).map_err(|e|e.to_string())?;
    public.verify(bytes,&signature,true).map_err(|e|e.to_string())?;
    let bound=signature.trusted_comment().split('\t').find_map(|field|field.strip_prefix("version:"));
    if bound!=Some(expected){return Err("Signed version mismatch".into());}
    Ok(())
}
pub(crate) fn verify_own_installer(path:&Path,signature_path:&Path)->Result<()>{
    let mut bytes=Vec::new();
    File::open(path).map_err(|e|e.to_string())?.take(128*1024*1024+1).read_to_end(&mut bytes).map_err(|e|e.to_string())?;
    let signature=fs::read_to_string(signature_path).map_err(|e|e.to_string())?;
    verify_signed(&bytes,&signature,&format!("{}+build.{}",env!("CARGO_PKG_VERSION"),BUILD))
}
#[tauri::command]
pub(crate) fn native_update_status()->Value{crate::launcher::app_status()}
#[tauri::command]
pub(crate) fn native_update_check()->Value{crate::launcher::request_check()}
#[tauri::command]
pub(crate) fn native_update_healthy()->Result<()>{crate::launcher::acknowledge()}
