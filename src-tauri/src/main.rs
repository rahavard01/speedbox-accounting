#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
#[cfg(target_os = "windows")]
mod window_geometry;
#[cfg(target_os = "windows")]
mod taskbar_identity;
#[cfg(target_os = "windows")]
mod native_update;
#[cfg(target_os = "windows")]
mod launcher;
#[cfg(target_os = "windows")]
mod reminder_notifications;
#[cfg(target_os = "windows")]
#[tauri::command]
fn open_installer_link(platform: &str) -> Result<(), String> {
    let link = match platform {
        "android" => "https://web.money-box.workers.dev/api/v1/download/android",
        "windows" => "https://web.money-box.workers.dev/api/v1/download/windows",
        _ => return Err("Invalid platform".into()),
    };
    open_fixed_link(link)
}

#[cfg(target_os = "windows")]
#[tauri::command]
fn open_about_link(target: &str) -> Result<(), String> {
    let link = match target {
        "support" => "https://rahavard01.github.io/speedbox-accounting/support.html",
        "privacy" => "https://rahavard01.github.io/speedbox-accounting/privacy.html",
        "email" => "mailto:Rahavard01@gmail.com?subject=MONEYBOX%20Support",
        _ => return Err("Unknown About link".into()),
    };
    open_fixed_link(link)
}

#[cfg(target_os = "windows")]
fn open_fixed_link(link: &'static str) -> Result<(), String> {
    #[link(name = "shell32")]
    extern "system" {
        fn ShellExecuteW(hwnd: isize, operation: *const u16, file: *const u16,
                         parameters: *const u16, directory: *const u16, show: i32) -> isize;
    }
    let url: Vec<u16> = link.encode_utf16().chain(std::iter::once(0)).collect();
    let null = std::ptr::null();
    // Only fixed destinations reach the system handler. No command line is accepted.
    let result = unsafe { ShellExecuteW(0, null, url.as_ptr(), null, null, 1) };
    if result > 32 { Ok(()) } else { Err("Cannot open browser".into()) }
}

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
        if launcher::maybe_launch() { return; }
        taskbar_identity::set_process();
    }
    let context=tauri::generate_context!();
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init());
    #[cfg(target_os = "windows")]
    let builder = builder
        .invoke_handler(tauri::generate_handler![open_installer_link,open_about_link,native_update::native_update_status,native_update::native_update_check,native_update::native_update_healthy,reminder_notifications::sync_reminder_notifications])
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
        .run(|_,_| {});
}
