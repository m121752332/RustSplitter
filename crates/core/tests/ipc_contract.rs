//! 前端（Tauri IPC）看到的 JSON 形狀。改到這裡代表前端 TypeScript 型別也要跟著改。

use rustsplitter_core::{ProcessOptions, process};
use serde_json::json;

#[test]
fn options_accept_partial_camel_case_json() {
    let opts: ProcessOptions = serde_json::from_value(json!({
        "delimiter": { "kind": "custom", "value": "||" },
        "sql": { "column": "oea01", "unquoteNumbers": true }
    }))
    .unwrap();
    assert_eq!(opts.sql.column, "oea01");
    assert!(opts.sql.unquote_numbers);
    assert_eq!(opts.sql.chunk_size, 1000, "沒給的欄位用預設值");
    assert!(opts.clean.dedupe);
}

#[test]
fn auto_delimiter_json() {
    let opts: ProcessOptions =
        serde_json::from_value(json!({ "delimiter": { "kind": "auto" } })).unwrap();
    assert_eq!(opts, ProcessOptions::default());
}

#[test]
fn result_serializes_to_camel_case() {
    let r = process("A\nA\n7", &ProcessOptions::default()).unwrap();
    assert_eq!(
        serde_json::to_value(&r).unwrap(),
        json!({
            "delimiter": { "kind": "newline" },
            "items": ["A", "7"],
            "duplicates": [{ "value": "A", "count": 2 }],
            "rawCount": 3,
            "sql": "ima01 IN ('A','7')"
        })
    );
}
