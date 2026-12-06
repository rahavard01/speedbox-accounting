//! Windows taskbar identity matches the existing Tauri bundle identifier.
//! No version-dependent launcher, no changes to application storage.
use std::ffi::c_void;
use tauri::WebviewWindow;

extern "C" {
    fn moneybox_set_process_identity() -> i32;
    fn moneybox_set_window_identity(hwnd: *mut c_void) -> i32;
    fn moneybox_check_taskbar_identity() -> i32;
}
pub(crate) fn set_process() {
    let result = unsafe { moneybox_set_process_identity() };
    if result != 0 { eprintln!("Windows process AppID unavailable: {result}"); }
}
pub(crate) fn set_window(window: &WebviewWindow) {
    match window.hwnd() {
        Ok(hwnd) => {
            let result = unsafe { moneybox_set_window_identity(hwnd.0 as *mut c_void) };
            if result != 0 { eprintln!("Windows window AppID unavailable: {result}"); }
        }
        Err(error) => eprintln!("Windows window handle unavailable: {error}"),
    }
}
pub(crate) fn check() -> i32 {
    unsafe { moneybox_check_taskbar_identity() }
}
