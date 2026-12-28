//! 依分隔符號切分文字。
//!
//! Excel 複製到剪貼簿的格式是「Tab 分欄、CRLF 分列」，儲存格內有換行、Tab 或雙引號時，
//! 會用雙引號包起來並把內部的 `"` 寫成 `""`。這裡的切分器遵守同一套規則，
//! 所以儲存格內的換行不會被誤切成兩筆。

use crate::{Delimiter, Error, Result};

/// 切成二維表格（列 × 欄）。`Auto` 會先偵測。
///
/// * `Newline`：每一行一列、一欄。
/// * `Whitespace`：每一行依連續空白切欄，不處理引號。
/// * 其他：每一行依分隔符號切欄，支援雙引號跳脫。
///
/// 完全空白的行會被略過。
pub fn split_table(input: &str, delimiter: &Delimiter) -> Result<Vec<Vec<String>>> {
    let delimiter = delimiter.resolve(input);
    let field_sep: Option<&str> = match &delimiter {
        Delimiter::Auto => unreachable!("resolve() never returns Auto"),
        Delimiter::Newline => None,
        Delimiter::Whitespace => {
            return Ok(input
                .lines()
                .map(|l| l.split_whitespace().map(str::to_owned).collect::<Vec<_>>())
                .filter(|r| !r.is_empty())
                .collect());
        }
        Delimiter::Tab => Some("\t"),
        Delimiter::Comma => Some(","),
        Delimiter::Semicolon => Some(";"),
        Delimiter::Pipe => Some("|"),
        Delimiter::Colon => Some(":"),
        Delimiter::Custom(s) if s.is_empty() => return Err(Error::EmptyCustomDelimiter),
        Delimiter::Custom(s) => Some(s.as_str()),
    };
    Ok(parse(input, field_sep))
}

/// 切成一維清單（依列、再依欄的順序攤平）。這是「貼上一串料號」最常用的形式。
pub fn split_cells(input: &str, delimiter: &Delimiter) -> Result<Vec<String>> {
    Ok(split_table(input, delimiter)?
        .into_iter()
        .flatten()
        .collect())
}

/// 狀態機：`field_sep` 為 `None` 時整行就是一個欄位。
fn parse(input: &str, field_sep: Option<&str>) -> Vec<Vec<String>> {
    let mut rows = Vec::new();
    let mut row: Vec<String> = Vec::new();
    let mut field = String::new();
    let mut rest = input;
    let mut at_field_start = true;

    let push_row = |rows: &mut Vec<Vec<String>>, row: &mut Vec<String>| {
        let r = std::mem::take(row);
        if !r.iter().all(|c| c.trim().is_empty()) {
            rows.push(r);
        }
    };

    while !rest.is_empty() {
        // 欄位開頭的雙引號：讀到配對的結尾引號為止。
        if at_field_start && rest.starts_with('"') {
            if let Some((value, consumed)) = read_quoted(&rest[1..]) {
                field.push_str(&value);
                rest = &rest[1 + consumed..];
                at_field_start = false;
                continue;
            }
            // 沒有結尾引號：當作一般文字。
        }
        at_field_start = false;

        if let Some(sep) = field_sep
            && rest.starts_with(sep)
        {
            row.push(std::mem::take(&mut field));
            rest = &rest[sep.len()..];
            at_field_start = true;
            continue;
        }
        if let Some(n) = newline_len(rest) {
            row.push(std::mem::take(&mut field));
            push_row(&mut rows, &mut row);
            rest = &rest[n..];
            at_field_start = true;
            continue;
        }
        let ch = rest.chars().next().expect("rest is not empty");
        field.push(ch);
        rest = &rest[ch.len_utf8()..];
    }
    if !field.is_empty() || !row.is_empty() {
        row.push(field);
    }
    push_row(&mut rows, &mut row);
    rows
}

fn newline_len(s: &str) -> Option<usize> {
    if s.starts_with("\r\n") {
        Some(2)
    } else if s.starts_with('\n') || s.starts_with('\r') {
        Some(1)
    } else {
        None
    }
}

/// `s` 是開頭引號之後的內容。回傳（內容, 消耗的位元組數含結尾引號）。
fn read_quoted(s: &str) -> Option<(String, usize)> {
    let mut out = String::new();
    let mut i = 0;
    let bytes = s.as_bytes();
    while i < bytes.len() {
        if bytes[i] == b'"' {
            if bytes.get(i + 1) == Some(&b'"') {
                out.push('"');
                i += 2;
                continue;
            }
            return Some((out, i + 1));
        }
        let ch = s[i..].chars().next()?;
        out.push(ch);
        i += ch.len_utf8();
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;
    use Delimiter::*;

    fn table(s: &str, d: Delimiter) -> Vec<Vec<String>> {
        split_table(s, &d).unwrap()
    }

    #[test]
    fn excel_multi_column_crlf() {
        let t = table("料號\t品名\r\nA001\t螺絲\r\nA002\t螺帽\r\n", Tab);
        assert_eq!(t, [["料號", "品名"], ["A001", "螺絲"], ["A002", "螺帽"]]);
    }

    #[test]
    fn excel_quoted_cell_with_newline_and_quote() {
        let t = table("A001\t\"第一行\n第二行\"\r\nA002\t\"6\"\" 管\"\r\n", Tab);
        assert_eq!(t, [["A001", "第一行\n第二行"], ["A002", "6\" 管"]]);
    }

    #[test]
    fn keeps_empty_middle_cells() {
        assert_eq!(table("a\t\tc", Tab), [["a", "", "c"]]);
    }

    #[test]
    fn skips_blank_lines() {
        assert_eq!(table("a\n\n   \nb\n", Newline), [["a"], ["b"]]);
    }

    #[test]
    fn unterminated_quote_is_literal() {
        assert_eq!(table("\"abc,def", Comma), [["\"abc", "def"]]);
    }

    #[test]
    fn quote_in_middle_is_literal() {
        assert_eq!(table("ab\"c,d", Comma), [["ab\"c", "d"]]);
    }

    #[test]
    fn custom_multi_char_delimiter() {
        assert_eq!(table("a||b||c", Custom("||".into())), [["a", "b", "c"]]);
    }

    #[test]
    fn empty_custom_delimiter_is_error() {
        assert_eq!(
            split_table("a", &Custom(String::new())),
            Err(Error::EmptyCustomDelimiter)
        );
    }

    #[test]
    fn whitespace_split() {
        assert_eq!(
            table(" a  b\tc \n d ", Whitespace),
            [vec!["a", "b", "c"], vec!["d"]]
        );
    }

    #[test]
    fn cells_are_flattened_row_major() {
        assert_eq!(
            split_cells("a\tb\nc\td", &Auto).unwrap(),
            ["a", "b", "c", "d"]
        );
    }

    #[test]
    fn multibyte_text_is_preserved() {
        assert_eq!(
            split_cells("零件Ａ,零件Ｂ", &Comma).unwrap(),
            ["零件Ａ", "零件Ｂ"]
        );
    }
}
