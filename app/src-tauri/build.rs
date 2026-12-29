use std::process::Command;

fn main() {
    println!("cargo:rustc-env=RUSTC_VERSION={}", rustc_version());
    tauri_build::build()
}

/// 實際編譯這個程式的 rustc 版號，例如 `rustc 1.99.1 (…)` 取 `1.99.1`。
/// 換了工具鏈 cargo 會重跑 build script，不會留下舊版號。
fn rustc_version() -> String {
    let rustc = std::env::var_os("RUSTC").expect("cargo 會設定 RUSTC");
    let out = Command::new(rustc)
        .arg("--version")
        .output()
        .expect("執行 rustc --version 失敗");
    String::from_utf8_lossy(&out.stdout)
        .split_whitespace()
        .nth(1)
        .expect("rustc --version 格式不符")
        .to_owned()
}
