//! Native WinRT scheduling, no PowerShell or subprocess.
use serde::Deserialize;
use std::time::{SystemTime,UNIX_EPOCH};

#[derive(Deserialize)]
pub struct Alarm { id:String, at:u64, #[serde(default)] title:String, #[serde(default)] body:String }
#[repr(C)]
struct NativeAlarm { id:*const u16, at:i64, title:*const u16, body:*const u16 }
extern "C" { fn moneybox_sync_toasts(rows:*const NativeAlarm,count:usize,stage:*mut i32)->i32; }
fn wide(s:&str)->Vec<u16>{s.encode_utf16().filter(|&u|u!=0).chain(std::iter::once(0)).collect()}
#[tauri::command]
pub async fn sync_reminder_notifications(alarms:Vec<Alarm>)->Result<(),String>{
 let now=SystemTime::now().duration_since(UNIX_EPOCH).map_err(|_|"Invalid system clock".to_string())?.as_millis() as u64;
 if alarms.len()>256||alarms.iter().any(|a|a.id.len()!=16||!a.id.starts_with("mbr-")||!a.id[4..].bytes().all(|x|x.is_ascii_hexdigit())||a.at>now+316224000000||a.title.len()>1000||a.body.len()>3000){return Err("Invalid reminder schedule".into())}
 tauri::async_runtime::spawn_blocking(move||{
  let buffers:Vec<_>=alarms.iter().map(|a|(wide(&a.id),wide(if a.title.is_empty(){"یادآوری سررسید"}else{&a.title}),wide(if a.body.is_empty(){"برای مشاهده یادآوری‌ها برنامه را باز کنید."}else{&a.body}))).collect();
  let rows:Vec<_>=alarms.iter().zip(&buffers).map(|(a,(id,title,body))|NativeAlarm{id:id.as_ptr(),at:a.at as i64,title:title.as_ptr(),body:body.as_ptr()}).collect();
  let mut stage=0;let result=unsafe{moneybox_sync_toasts(rows.as_ptr(),rows.len(),&mut stage)};
  if result==0{Ok(())}else{Err(format!("خطای زمان‌بندی اعلان ویندوز (مرحله {stage}، 0x{:08X})",result as u32))}
 }).await.map_err(|e|e.to_string())?
}
