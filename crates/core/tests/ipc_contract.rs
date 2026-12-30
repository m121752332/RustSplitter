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

#[test]
fn paste_results_serialize_to_camel_case() {
    let r = rustsplitter_core::paste("A\nA\nB");
    assert_eq!(
        serde_json::to_value(&r).unwrap(),
        json!({ "items": ["A", "B"], "duplicates": [{ "value": "A", "count": 2 }], "pastedCount": 3 })
    );
    let a = rustsplitter_core::append(&["A".to_string()], "A\nC");
    assert_eq!(
        serde_json::to_value(&a).unwrap(),
        json!({ "items": ["A", "C"], "added": 1, "skipped": 1, "duplicates": [{ "value": "A", "count": 2 }] })
    );
}

#[test]
fn colon_delimiter_json() {
    let d: rustsplitter_core::Delimiter =
        serde_json::from_value(json!({ "kind": "colon" })).unwrap();
    assert_eq!(d, rustsplitter_core::Delimiter::Colon);
}

#[test]
fn sql_condition_serializes_to_camel_case() {
    let opts =
        serde_json::from_value(json!({ "column": "", "unquoteNumbers": true, "chunkSize": 1 }))
            .unwrap();
    let r = rustsplitter_core::build_in_condition(&["1".into(), "A".into()], &opts).unwrap();
    assert_eq!(
        serde_json::to_value(&r).unwrap(),
        json!({
            "sql": "(col IN ('1')\n OR col IN ('A'))",
            "groups": 2,
            "placeholderColumn": true,
            "quotedAll": true
        })
    );
}
