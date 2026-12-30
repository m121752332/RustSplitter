//! # rustsplitter-core
//!
//! 資料分隔工具的核心邏輯，不依賴任何 UI：
//!
//! 1. [`split`]：把從 Excel / 文字貼上的內容依分隔符號切成儲存格（支援 Excel 的雙引號跳脫）。
//! 2. [`clean`]：修剪空白、去掉空值、去重並統計重複項。
//! 3. [`sql`]：組成 `col IN (...)` 條件（欄位可留空），超過上限（Oracle 預設 1000）自動拆成 `OR`。
//!
//! 前端（Tauri）與 CLI 都只呼叫 [`process`] 這個入口，保證兩邊行為一致。

pub mod clean;
pub mod delimiter;
pub mod error;
pub mod paste;
pub mod split;
pub mod sql;

pub use clean::{CleanOptions, CleanResult, Duplicate};
pub use delimiter::Delimiter;
pub use error::{Error, Result};
pub use paste::{AppendResult, PasteResult, append, paste, split_text};
pub use split::{split_cells, split_table};
pub use sql::{SqlCondition, SqlOptions, build_in_condition};

/// 一次處理的完整選項。
#[derive(Debug, Clone, Default, PartialEq)]
#[cfg_attr(feature = "serde", derive(serde::Serialize, serde::Deserialize))]
#[cfg_attr(feature = "serde", serde(default, rename_all = "camelCase"))]
pub struct ProcessOptions {
    pub delimiter: Delimiter,
    pub clean: CleanOptions,
    pub sql: SqlOptions,
}

/// 一次處理的結果，前端直接拿來顯示。
#[derive(Debug, Clone, PartialEq)]
#[cfg_attr(feature = "serde", derive(serde::Serialize))]
#[cfg_attr(feature = "serde", serde(rename_all = "camelCase"))]
pub struct ProcessResult {
    /// 實際使用的分隔符號（`Auto` 時為偵測結果）。
    pub delimiter: Delimiter,
    /// 清理、去重後的項目（保留第一次出現的順序）。
    pub items: Vec<String>,
    /// 重複的項目與次數。
    pub duplicates: Vec<Duplicate>,
    /// 切分後、清理前的儲存格數。
    pub raw_count: usize,
    /// 組好的 SQL 條件；沒有項目時為 `None`。
    pub sql: Option<String>,
}

/// 主要入口：貼上文字 → 切分 → 清理去重 → SQL。
pub fn process(input: &str, opts: &ProcessOptions) -> Result<ProcessResult> {
    let delimiter = opts.delimiter.resolve(input);
    let cells = split_cells(input, &delimiter)?;
    let raw_count = cells.len();
    let CleanResult { items, duplicates } = clean::clean(cells, &opts.clean);
    let sql = if items.is_empty() {
        None
    } else {
        Some(build_in_condition(&items, &opts.sql)?.sql)
    };
    Ok(ProcessResult {
        delimiter,
        items,
        duplicates,
        raw_count,
        sql,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn process_excel_column_end_to_end() {
        let input = "A001\r\nA002\r\nA001\r\n\r\n 1234 \r\n";
        let r = process(input, &ProcessOptions::default()).unwrap();
        assert_eq!(r.delimiter, Delimiter::Newline);
        assert_eq!(r.raw_count, 4);
        assert_eq!(r.items, ["A001", "A002", "1234"]);
        assert_eq!(
            r.duplicates,
            [Duplicate {
                value: "A001".into(),
                count: 2
            }]
        );
        assert_eq!(r.sql.as_deref(), Some("ima01 IN ('A001','A002','1234')"));
    }

    #[test]
    fn process_empty_input_has_no_sql() {
        let r = process("  \n\n", &ProcessOptions::default()).unwrap();
        assert!(r.items.is_empty());
        assert!(r.sql.is_none());
    }
}
