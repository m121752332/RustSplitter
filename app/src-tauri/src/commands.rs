//! Tauri 指令：只做型別轉接，規則全部在 rustsplitter-core。
//! async 讓 Tauri 在背景執行緒跑，大量資料時不卡畫面。

use rustsplitter_core::{
    AppendResult, Delimiter, PasteResult, ProcessOptions, ProcessResult, SqlCondition, SqlOptions,
};

/// 一次完成切分、去重、組 SQL（CLI 與舊版畫面用）。
#[tauri::command]
pub async fn process(input: String, options: ProcessOptions) -> Result<ProcessResult, String> {
    rustsplitter_core::process(&input, &options).map_err(|e| e.to_string())
}

/// 「資料貼上」：剪貼簿文字 → 每行第一欄、去重。
#[tauri::command]
pub async fn paste_text(text: String) -> PasteResult {
    rustsplitter_core::paste(&text)
}

/// 「追加貼上」：接在現有資料後面。
#[tauri::command]
pub async fn append_text(existing: Vec<String>, text: String) -> AppendResult {
    rustsplitter_core::append(&existing, &text)
}

/// 使用者直接編輯「分隔資料」框。
#[tauri::command]
pub async fn split_text(text: String, delimiter: Delimiter) -> Result<Vec<String>, String> {
    rustsplitter_core::split_text(&text, &delimiter).map_err(|e| e.to_string())
}

/// 依目前資料表組 SQL 條件；沒有資料時 `sql` 是空字串。
#[tauri::command]
pub async fn build_sql(items: Vec<String>, options: SqlOptions) -> Result<SqlCondition, String> {
    rustsplitter_core::build_in_condition(&items, &options).map_err(|e| e.to_string())
}

/// 編譯這個程式的 Rust 版號，建置時由 build.rs 帶入。
#[tauri::command]
pub fn rust_version() -> &'static str {
    env!("RUSTC_VERSION")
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
        opts.sql.column = "a b".into();
        let err = block_on(process("A".into(), opts)).unwrap_err();
        assert_eq!(err, "SQL 欄位名稱含不允許的字元：a b");
    }

    #[test]
    fn paste_and_append() {
        let p = block_on(paste_text("A\tx\nA\nB".into()));
        assert_eq!(p.items, ["A", "B"]);
        let a = block_on(append_text(p.items, "B\nC".into()));
        assert_eq!((a.added, a.skipped), (1, 1));
    }

    #[test]
    fn rust_version_is_a_version_number() {
        let v = rust_version();
        assert!(v.starts_with("1.") && v.split('.').count() == 3, "{v}");
    }

    #[test]
    fn split_and_sql() {
        let items = block_on(split_text("a|b|a".into(), Delimiter::Pipe)).unwrap();
        assert_eq!(items, ["a", "b"]);
        assert_eq!(
            block_on(build_sql(items, SqlOptions::default()))
                .unwrap()
                .sql,
            "ima01 IN ('a','b')"
        );
        assert_eq!(
            block_on(build_sql(vec![], SqlOptions::default()))
                .unwrap()
                .sql,
            ""
        );
    }
}
