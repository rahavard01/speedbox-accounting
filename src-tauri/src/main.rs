#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod ota;
#[cfg(target_os = "windows")]
mod window_geometry;
#[cfg(target_os = "windows")]
mod taskbar_identity;
fn main() {
    #[cfg(target_os = "windows")]
    {
        if std::env::args_os().nth(1).as_deref() == Some(std::ffi::OsStr::new("--moneybox-taskbar-check")) {
            std::process::exit(taskbar_identity::check());
        }
        taskbar_identity::set_process();
    }
    let mut context=tauri::generate_context!();
    let state=ota::prepare(&mut context);
    tauri::Builder::default()
        .manage(state)
        .setup(|app| {
            #[cfg(target_os = "windows")]
            {
                use tauri::Manager;
                if let Some(window) = app.get_webview_window("main") {
                    taskbar_identity::set_window(&window);
                    window_geometry::restore_and_track(app, &window);
                    window.show()?;
                }
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![ota::ota_healthy,ota::ota_status,ota::ota_check])
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .run(context)
        .expect("error while running MONEYBOX");
}
