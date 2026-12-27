//! Tauri 指令：只做型別轉接，規則全部在 rustsplitter-core。

use rustsplitter_core::{ProcessOptions, ProcessResult};

/// 前端 `invoke("process", { input, options })`。
/// async 讓 Tauri 在背景執行緒跑，大量資料時不卡畫面。
#[tauri::command]
pub async fn process(input: String, options: ProcessOptions) -> Result<ProcessResult, String> {
    rustsplitter_core::process(&input, &options).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn block_on<F: std::future::Future>(f: F) -> F::Output {
        tauri::async_runtime::block_on(f)
    }

    #[test]
    fn process_delegates_to_core() {
        let r = block_on(process("A\nB\nA".into(), ProcessOptions::default())).unwrap();
        assert_eq!(r.items, ["A", "B"]);
        assert_eq!(r.sql.as_deref(), Some("ima01 IN ('A','B')"));
    }

    #[test]
    fn core_error_becomes_message_string() {
        let mut opts = ProcessOptions::default();
        opts.sql.column = " ".into();
        let err = block_on(process("A".into(), opts)).unwrap_err();
        assert_eq!(err, "SQL 欄位名稱不可為空");
    }
}
