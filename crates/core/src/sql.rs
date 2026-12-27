//! 組 SQL `IN` 條件。
//!
//! Oracle 的 `IN` 清單最多 1000 個（ORA-01795），TIPTOP 後端多為 Oracle，
//! 所以預設每 1000 筆拆一組，用 `OR` 串起來並加外層括號。

use crate::{Error, Result};

#[derive(Debug, Clone, PartialEq, Eq)]
#[cfg_attr(feature = "serde", derive(serde::Serialize, serde::Deserialize))]
#[cfg_attr(feature = "serde", serde(default, rename_all = "camelCase"))]
pub struct SqlOptions {
    /// 欄位名稱，允許 `tab.col` 形式。
    pub column: String,
    /// 純數字不加引號。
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

/// 產生 `col IN (...)`，超過 `chunk_size` 時為 `(col IN (...) OR col IN (...))`。
pub fn build_in_condition(items: &[String], opts: &SqlOptions) -> Result<String> {
    let column = validate_column(&opts.column)?;
    if opts.chunk_size == 0 {
        return Err(Error::InvalidChunkSize);
    }
    let values: Vec<String> = items
        .iter()
        .map(|v| literal(v, opts.unquote_numbers))
        .collect();
    let groups: Vec<String> = values
        .chunks(opts.chunk_size)
        .map(|chunk| format!("{column} IN ({})", join_values(chunk, opts.items_per_line)))
        .collect();
    Ok(match groups.len() {
        0 => format!("{column} IN ()"),
        1 => groups.into_iter().next().unwrap(),
        _ => format!("({})", groups.join("\n OR ")),
    })
}

fn validate_column(col: &str) -> Result<&str> {
    let col = col.trim();
    if col.is_empty() {
        return Err(Error::EmptyColumnName);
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
fn literal(v: &str, unquote_numbers: bool) -> String {
    if unquote_numbers && is_plain_number(v) {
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

    fn opts() -> SqlOptions {
        SqlOptions {
            column: "ima01".into(),
            ..Default::default()
        }
    }

    #[test]
    fn basic_in() {
        assert_eq!(
            build_in_condition(&s(&["A", "B"]), &opts()).unwrap(),
            "ima01 IN ('A','B')"
        );
    }

    #[test]
    fn escapes_single_quote() {
        assert_eq!(
            build_in_condition(&s(&["O'Neil"]), &opts()).unwrap(),
            "ima01 IN ('O''Neil')"
        );
    }

    #[test]
    fn unquote_numbers_but_keep_leading_zero() {
        let o = SqlOptions {
            unquote_numbers: true,
            ..opts()
        };
        let r = build_in_condition(&s(&["12", "-3.5", "007", "0", "1e3", "1."]), &o).unwrap();
        assert_eq!(r, "ima01 IN (12,-3.5,'007',0,'1e3','1.')");
    }

    #[test]
    fn splits_over_chunk_size_with_or() {
        let items: Vec<String> = (1..=2001).map(|i| format!("P{i}")).collect();
        let r = build_in_condition(&items, &opts()).unwrap();
        assert!(r.starts_with("(ima01 IN ('P1',"));
        assert_eq!(r.matches(" IN (").count(), 3);
        assert_eq!(r.matches("\n OR ").count(), 2);
        assert!(r.ends_with("'P2001'))"));
    }

    #[test]
    fn exactly_chunk_size_is_single_group() {
        let items: Vec<String> = (0..1000).map(|i| i.to_string()).collect();
        assert!(
            !build_in_condition(&items, &opts())
                .unwrap()
                .contains(" OR ")
        );
    }

    #[test]
    fn items_per_line() {
        let o = SqlOptions {
            items_per_line: 2,
            ..opts()
        };
        let r = build_in_condition(&s(&["a", "b", "c"]), &o).unwrap();
        assert_eq!(r, "ima01 IN ('a','b',\n  'c')");
    }

    #[test]
    fn column_validation() {
        let bad = |c: &str| {
            build_in_condition(
                &s(&["a"]),
                &SqlOptions {
                    column: c.into(),
                    ..opts()
                },
            )
        };
        assert_eq!(bad(" "), Err(Error::EmptyColumnName));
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
        assert_eq!(
            build_in_condition(&s(&["a"]), &o),
            Err(Error::InvalidChunkSize)
        );
    }
}
