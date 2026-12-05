#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod ota;
fn main() {
    let mut context=tauri::generate_context!();
    let state=ota::prepare(&mut context);
    tauri::Builder::default()
        .manage(state)
        .invoke_handler(tauri::generate_handler![ota::ota_healthy,ota::ota_status,ota::ota_check])
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .run(context)
        .expect("error while running MONEYBOX");
}
