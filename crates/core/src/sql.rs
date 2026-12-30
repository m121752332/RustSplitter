//! 組 SQL `IN` 條件。
//!
//! Oracle 的 `IN` 清單最多 1000 個（ORA-01795），TIPTOP 後端多為 Oracle，
//! 所以預設每 1000 筆拆一組，用 `OR` 串起來並加外層括號。

use crate::{Error, Result};

#[derive(Debug, Clone, PartialEq, Eq)]
#[cfg_attr(feature = "serde", derive(serde::Serialize, serde::Deserialize))]
#[cfg_attr(feature = "serde", serde(default, rename_all = "camelCase"))]
pub struct SqlOptions {
    /// 欄位名稱，允許 `tab.col` 形式；空白時只輸出括號。
    pub column: String,
    /// 全部都是純數字時不加引號；有一筆不是就全部加引號。
    pub unquote_numbers: bool,
    /// 每組 `IN` 的上限。
    pub chunk_size: usize,
    /// 每行放幾個值；0 = 全部同一行。
    pub items_per_line: usize,
}

impl Default for SqlOptions {
    fn default() -> Self {
        Self {
            column: "ima01".into(),
            unquote_numbers: false,
            chunk_size: 1000,
            items_per_line: 0,
        }
    }
}

/// 沒填欄位名稱卻要拆成多組時暫用的欄位名稱，貼上後由使用者替換。
pub const COLUMN_PLACEHOLDER: &str = "col";

/// 組好的 SQL 條件，附上畫面要提醒使用者的狀態。
#[derive(Debug, Clone, Default, PartialEq, Eq)]
#[cfg_attr(feature = "serde", derive(serde::Serialize))]
#[cfg_attr(feature = "serde", serde(rename_all = "camelCase"))]
pub struct SqlCondition {
    /// 沒有資料時是空字串。
    pub sql: String,
    /// `IN` 的組數；大於 1 代表超過上限已拆組。
    pub groups: usize,
    /// 要拆組但沒填欄位名稱，暫用 [`COLUMN_PLACEHOLDER`]。
    pub placeholder_column: bool,
    /// 開了「數值不加引號」，但資料不全是數字，所以全部加了引號。
    pub quoted_all: bool,
}

/// 產生 `col IN (...)`，超過 `chunk_size` 時為 `(col IN (...) OR col IN (...))`。
/// 沒填欄位名稱時只輸出括號 `(...)`；但拆組一定要有欄位才能用 `OR` 串接，所以暫用 `col`。
pub fn build_in_condition(items: &[String], opts: &SqlOptions) -> Result<SqlCondition> {
    if items.is_empty() {
        return Ok(SqlCondition::default());
    }
    let column = validate_column(&opts.column)?;
    if opts.chunk_size == 0 {
        return Err(Error::InvalidChunkSize);
    }
    // 整批判斷：同一個 IN 裡混用數字與字串，Oracle 會隱含轉型而出錯或用不到索引。
    let unquoted = opts.unquote_numbers && items.iter().all(|v| is_plain_number(v));
    let values: Vec<String> = items.iter().map(|v| literal(v, unquoted)).collect();
    let lists: Vec<String> = values
        .chunks(opts.chunk_size)
        .map(|chunk| format!("({})", join_values(chunk, opts.items_per_line)))
        .collect();
    let groups = lists.len();
    let placeholder_column = groups > 1 && column.is_empty();
    let column = if placeholder_column {
        COLUMN_PLACEHOLDER
    } else {
        column
    };
    let sql = if column.is_empty() {
        lists.concat()
    } else {
        let conditions: Vec<String> = lists.iter().map(|l| format!("{column} IN {l}")).collect();
        if groups == 1 {
            conditions.concat()
        } else {
            format!("({})", conditions.join("\n OR "))
        }
    };
    Ok(SqlCondition {
        sql,
        groups,
        placeholder_column,
        quoted_all: opts.unquote_numbers && !unquoted,
    })
}

/// 空白代表沒填，回傳空字串。
fn validate_column(col: &str) -> Result<&str> {
    let col = col.trim();
    if col.is_empty() {
        return Ok(col);
    }
    let ok = col.split('.').all(|part| {
        !part.is_empty()
            && part
                .chars()
                .all(|c| c.is_alphanumeric() || c == '_' || c == '$' || c == '#')
    });
    if ok {
        Ok(col)
    } else {
        Err(Error::InvalidColumnName(col.to_owned()))
    }
}

/// 字串常值：單引號跳脫成兩個單引號，避免 SQL injection 與語法錯誤。
fn literal(v: &str, unquoted: bool) -> String {
    if unquoted {
        v.to_owned()
    } else {
        format!("'{}'", v.replace('\'', "''"))
    }
}

/// 只接受 `-?\d+(\.\d+)?`。前導 0（如料號 `00123`）視為文字，避免被資料庫轉型吃掉 0。
fn is_plain_number(v: &str) -> bool {
    let digits = v.strip_prefix('-').unwrap_or(v);
    let (int, frac) = match digits.split_once('.') {
        Some((i, f)) => (i, Some(f)),
        None => (digits, None),
    };
    let all_digits = |s: &str| !s.is_empty() && s.bytes().all(|b| b.is_ascii_digit());
    all_digits(int) && !(int.len() > 1 && int.starts_with('0')) && frac.is_none_or(all_digits)
}

fn join_values(values: &[String], per_line: usize) -> String {
    if per_line == 0 {
        return values.join(",");
    }
    values
        .chunks(per_line)
        .map(|c| c.join(","))
        .collect::<Vec<_>>()
        .join(",\n  ")
}

#[cfg(test)]
mod tests {
    use super::*;

    fn s(xs: &[&str]) -> Vec<String> {
        xs.iter().map(|x| x.to_string()).collect()
    }

    fn sql(items: &[String], opts: &SqlOptions) -> Result<String> {
        build_in_condition(items, opts).map(|c| c.sql)
    }

    fn opts() -> SqlOptions {
        SqlOptions {
            column: "ima01".into(),
            ..Default::default()
        }
    }

    #[test]
    fn basic_in() {
        assert_eq!(sql(&s(&["A", "B"]), &opts()).unwrap(), "ima01 IN ('A','B')");
    }

    #[test]
    fn escapes_single_quote() {
        assert_eq!(
            sql(&s(&["O'Neil"]), &opts()).unwrap(),
            "ima01 IN ('O''Neil')"
        );
    }

    #[test]
    fn unquote_numbers_when_all_plain() {
        let o = SqlOptions {
            unquote_numbers: true,
            ..opts()
        };
        let r = build_in_condition(&s(&["12", "-3.5", "0"]), &o).unwrap();
        assert_eq!(r.sql, "ima01 IN (12,-3.5,0)");
        assert!(!r.quoted_all);
    }

    #[test]
    fn unquote_numbers_quotes_all_if_any_is_not_plain() {
        let o = SqlOptions {
            unquote_numbers: true,
            ..opts()
        };
        for odd in ["007", "A1", "1e3", "1.", "+1", ""] {
            let r = build_in_condition(&s(&["12", odd]), &o).unwrap();
            assert_eq!(r.sql, format!("ima01 IN ('12','{odd}')"));
            assert!(r.quoted_all, "{odd}");
        }
        let off = build_in_condition(&s(&["12", "A1"]), &opts()).unwrap();
        assert!(!off.quoted_all, "沒開選項時不提醒");
    }

    #[test]
    fn unquote_is_decided_across_all_groups() {
        let o = SqlOptions {
            unquote_numbers: true,
            chunk_size: 2,
            ..opts()
        };
        assert_eq!(
            sql(&s(&["1", "2", "X"]), &o).unwrap(),
            "(ima01 IN ('1','2')\n OR ima01 IN ('X'))"
        );
    }

    #[test]
    fn empty_column_outputs_parentheses_only() {
        let o = SqlOptions {
            column: " ".into(),
            ..opts()
        };
        let r = build_in_condition(&s(&["A", "B"]), &o).unwrap();
        assert_eq!(r.sql, "('A','B')");
        assert_eq!((r.groups, r.placeholder_column), (1, false));
    }

    #[test]
    fn empty_column_uses_placeholder_when_split() {
        let o = SqlOptions {
            column: String::new(),
            chunk_size: 2,
            ..opts()
        };
        let r = build_in_condition(&s(&["A", "B", "C"]), &o).unwrap();
        assert_eq!(r.sql, "(col IN ('A','B')\n OR col IN ('C'))");
        assert_eq!((r.groups, r.placeholder_column), (2, true));
    }

    #[test]
    fn no_items_is_empty() {
        assert_eq!(
            build_in_condition(&[], &opts()).unwrap(),
            SqlCondition::default()
        );
    }

    #[test]
    fn splits_over_chunk_size_with_or() {
        let items: Vec<String> = (1..=2001).map(|i| format!("P{i}")).collect();
        let r = sql(&items, &opts()).unwrap();
        assert!(r.starts_with("(ima01 IN ('P1',"));
        assert_eq!(r.matches(" IN (").count(), 3);
        assert_eq!(r.matches("\n OR ").count(), 2);
        assert!(r.ends_with("'P2001'))"));
    }

    #[test]
    fn exactly_chunk_size_is_single_group() {
        let items: Vec<String> = (0..1000).map(|i| i.to_string()).collect();
        assert!(!sql(&items, &opts()).unwrap().contains(" OR "));
    }

    #[test]
    fn items_per_line() {
        let o = SqlOptions {
            items_per_line: 2,
            ..opts()
        };
        let r = sql(&s(&["a", "b", "c"]), &o).unwrap();
        assert_eq!(r, "ima01 IN ('a','b',\n  'c')");
    }

    #[test]
    fn column_validation() {
        let bad = |c: &str| {
            sql(
                &s(&["a"]),
                &SqlOptions {
                    column: c.into(),
                    ..opts()
                },
            )
        };
        assert!(matches!(
            bad("ima01; DROP"),
            Err(Error::InvalidColumnName(_))
        ));
        assert!(matches!(bad("a..b"), Err(Error::InvalidColumnName(_))));
        assert_eq!(bad(" ima_file.ima01 ").unwrap(), "ima_file.ima01 IN ('a')");
    }

    #[test]
    fn zero_chunk_is_error() {
        let o = SqlOptions {
            chunk_size: 0,
            ..opts()
        };
        assert_eq!(sql(&s(&["a"]), &o), Err(Error::InvalidChunkSize));
    }
}
