fn main() {
    println!("cargo:rerun-if-env-changed=MONEYBOX_UPDATER_PUBLIC_KEY");
    println!("cargo:rerun-if-env-changed=MONEYBOX_NATIVE_BUILD");
    #[cfg(target_os = "windows")]
    {
        println!("cargo:rerun-if-changed=src/taskbar_identity.cpp");
        println!("cargo:rerun-if-changed=src/reminder_toasts.cpp");
        cc::Build::new().cpp(true).file("src/taskbar_identity.cpp").file("src/reminder_toasts.cpp")
            .flag_if_supported("/std:c++20")
            .flag_if_supported("-std=c++20")
            .compile("moneybox_taskbar_identity");
        for lib in ["shell32", "propsys", "ole32", "user32", "windowsapp"] {
            println!("cargo:rustc-link-lib={lib}");
        }
    }
    tauri_build::build()
}
