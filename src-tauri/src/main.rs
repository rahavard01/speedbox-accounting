#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
#[cfg(target_os = "windows")]
mod window_geometry;
#[cfg(target_os = "windows")]
mod taskbar_identity;
#[cfg(target_os = "windows")]
mod native_update;
fn main() {
    #[cfg(target_os = "windows")]
    {
        if std::env::args_os().nth(1).as_deref() == Some(std::ffi::OsStr::new("--moneybox-taskbar-check")) {
            std::process::exit(taskbar_identity::check());
        }
        let args: Vec<_> = std::env::args_os().collect();
        if args.get(1).map(|a| a.as_os_str()) == Some(std::ffi::OsStr::new("--moneybox-update-verify")) {
            let ok = args.len()==4 && native_update::verify_own_installer(std::path::Path::new(&args[2]),std::path::Path::new(&args[3])).is_ok();
            std::process::exit(if ok {0} else {26});
        }
        taskbar_identity::set_process();
    }
    let context=tauri::generate_context!();
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init());
    #[cfg(target_os = "windows")]
    let builder = builder
        .plugin(tauri_plugin_updater::Builder::new()
            .pubkey(native_update::PUBLIC_KEY)
            .target("windows-x86_64")
            .build())
        .manage(native_update::UpdateState::default())
        .invoke_handler(tauri::generate_handler![native_update::native_update_status,native_update::native_update_check])
        .setup(|app| {
            use tauri::Manager;
            if let Some(window) = app.get_webview_window("main") {
                taskbar_identity::set_window(&window);
                window_geometry::restore_and_track(app, &window);
                window.show()?;
            }
            Ok(())
        });
    builder.build(context).expect("error while building MONEYBOX")
        .run(|app,event| {
            #[cfg(target_os = "windows")]
            if let tauri::RunEvent::ExitRequested { code: None, .. } = event {
                // Normal window close only; never force an app restart during work.
                native_update::apply_on_exit(app);
            }
        });
}
