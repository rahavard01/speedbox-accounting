//! Schedule generic, privacy-preserving local Windows notifications using the
//! registered MONEYBOX AppUserModelID. No ledger titles or amounts leave the vault.
use serde::{Deserialize,Serialize};
use std::io::Write;
use std::os::windows::process::CommandExt;
use std::process::{Command,Stdio};
use std::time::{SystemTime,UNIX_EPOCH};
use base64::{Engine as _,engine::general_purpose::STANDARD};

#[derive(Deserialize,Serialize)]
pub struct Alarm { id: String, at: u64 }

const SCRIPT:&str = r#"
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
[Windows.UI.Notifications.ToastNotificationManager,Windows.UI.Notifications,ContentType=WindowsRuntime] | Out-Null
[Windows.UI.Notifications.ScheduledToastNotification,Windows.UI.Notifications,ContentType=WindowsRuntime] | Out-Null
[Windows.Data.Xml.Dom.XmlDocument,Windows.Data.Xml.Dom.XmlDocument,ContentType=WindowsRuntime] | Out-Null
$items=@([Console]::In.ReadToEnd() | ConvertFrom-Json)
$notifier=[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('ir.speedbox.accounting')
$desired=@{}; foreach($i in $items){if($null -ne $i){$desired[$i.id]=$i}}
$existing=@{}
foreach($n in @($notifier.GetScheduledToastNotifications())){
 if($n.Id -notlike 'mbr-*'){continue}
 if(-not $desired.ContainsKey($n.Id) -or $n.DeliveryTime.ToUnixTimeMilliseconds() -ne [long]$desired[$n.Id].at){$notifier.RemoveFromSchedule($n)}else{$existing[$n.Id]=$true}
}
if($desired.Count -gt 0 -and $notifier.Setting.ToString() -ne 'Enabled'){throw 'Windows notifications disabled'}
$now=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
foreach($i in $desired.Values){
 if($existing.ContainsKey($i.id) -or [long]$i.at -le $now){continue}
 $xml=[Windows.Data.Xml.Dom.XmlDocument]::new()
 $xml.LoadXml('<toast><visual><binding template="ToastGeneric"><text>MONEYBOX</text><text>&#1740;&#1575;&#1583;&#1570;&#1608;&#1585;&#1740; &#1587;&#1585;&#1585;&#1587;&#1740;&#1583;</text><text>&#1576;&#1585;&#1575;&#1740; &#1605;&#1588;&#1575;&#1607;&#1583;&#1607;&#1548; &#1576;&#1585;&#1606;&#1575;&#1605;&#1607; &#1585;&#1575; &#1576;&#1575;&#1586; &#1705;&#1606;&#1740;&#1583;.</text></binding></visual></toast>')
 $toast=[Windows.UI.Notifications.ScheduledToastNotification]::new($xml,[DateTimeOffset]::FromUnixTimeMilliseconds([long]$i.at))
 $toast.Id=$i.id
 $notifier.AddToSchedule($toast)
}
"#;

#[tauri::command]
pub async fn sync_reminder_notifications(alarms:Vec<Alarm>)->Result<(),String>{
    let now=SystemTime::now().duration_since(UNIX_EPOCH).map_err(|_|"Invalid system clock".to_string())?.as_millis() as u64;
    if alarms.len()>256 || alarms.iter().any(|a|a.id.len()!=16||!a.id.starts_with("mbr-")||!a.id[4..].bytes().all(|x|x.is_ascii_hexdigit())||a.at>now+366*24*60*60*1000*10){return Err("Invalid reminder schedule".into());}
    tauri::async_runtime::spawn_blocking(move||{
        let input=serde_json::to_vec(&alarms).map_err(|e|e.to_string())?;
        let bytes:Vec<u8>=SCRIPT.encode_utf16().flat_map(u16::to_le_bytes).collect();
        let system=std::env::var_os("SystemRoot").ok_or("Windows system directory missing")?;
        let exe=std::path::PathBuf::from(system).join("System32").join("WindowsPowerShell").join("v1.0").join("powershell.exe");
        let mut child=Command::new(exe).args(["-NoLogo","-NoProfile","-NonInteractive","-EncodedCommand",&STANDARD.encode(bytes)]).creation_flags(0x08000000).stdin(Stdio::piped()).stdout(Stdio::null()).stderr(Stdio::null()).spawn().map_err(|e|e.to_string())?;
        child.stdin.take().ok_or("Reminder input unavailable")?.write_all(&input).map_err(|e|e.to_string())?;
        if child.wait().map_err(|e|e.to_string())?.success(){Ok(())}else{Err("Windows reminder scheduling unavailable".into())}
    }).await.map_err(|e|e.to_string())?
}
