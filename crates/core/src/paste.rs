//! 「資料貼上／追加貼上」的規則，對應 C# 版 DataSplitter：
//!
//! * 每一行取第一欄（Excel 多欄複製時只要第一欄；也認得 `,` `;` `|` 分隔的行）。
//! * 前後空白去掉、空行略過。
//! * 資料表內不重複；被略過的重複值記在 `duplicates`（次數多的排前面）。

use std::collections::{HashMap, HashSet};

use crate::{Delimiter, Duplicate, Result, split::split_table};

/// 「資料貼上」的結果。
#[derive(Debug, Clone, PartialEq, Eq)]
#[cfg_attr(feature = "serde", derive(serde::Serialize))]
#[cfg_attr(feature = "serde", serde(rename_all = "camelCase"))]
pub struct PasteResult {
    /// 不重複的值，保留第一次出現的順序。
    pub items: Vec<String>,
    /// 出現兩次以上的值，次數多的在前；次數相同依第一次出現順序。
    pub duplicates: Vec<Duplicate>,
    /// 剪貼簿裡有效的值（含重複）的筆數。
    pub pasted_count: usize,
}

/// 「追加貼上」的結果。
#[derive(Debug, Clone, PartialEq, Eq)]
#[cfg_attr(feature = "serde", derive(serde::Serialize))]
#[cfg_attr(feature = "serde", serde(rename_all = "camelCase"))]
pub struct AppendResult {
    pub items: Vec<String>,
    pub added: usize,
    pub skipped: usize,
    /// 現有資料加上這次貼上的值合併後的重複項。
    pub duplicates: Vec<Duplicate>,
}

/// 把剪貼簿文字拆成「每行第一欄」的清單（含重複）。
pub fn parse_lines(text: &str) -> Vec<String> {
    text.lines()
        .map(str::trim)
        .filter(|l| !l.is_empty())
        .map(first_column)
        .filter(|v| !v.is_empty())
        .collect()
}

fn first_column(line: &str) -> String {
    let seps = [
        ('\t', Delimiter::Tab),
        (',', Delimiter::Comma),
        (';', Delimiter::Semicolon),
        ('|', Delimiter::Pipe),
    ];
    for (ch, sep) in seps {
        if !line.contains(ch) {
            continue;
        }
        if let Ok(rows) = split_table(line, &sep)
            && let Some(first) = rows
                .into_iter()
                .flatten()
                .map(|c| c.trim().to_owned())
                .find(|c| !c.is_empty())
        {
            return first;
        }
    }
    line.trim().to_owned()
}

/// 次數多的在前；同次數維持第一次出現的順序。
pub fn find_duplicates<S: AsRef<str>>(values: &[S]) -> Vec<Duplicate> {
    let mut order: Vec<&str> = Vec::new();
    let mut counts: HashMap<&str, usize> = HashMap::new();
    for v in values {
        let v = v.as_ref();
        let c = counts.entry(v).or_insert(0);
        if *c == 0 {
            order.push(v);
        }
        *c += 1;
    }
    let mut dups: Vec<Duplicate> = order
        .into_iter()
        .filter(|v| counts[v] > 1)
        .map(|v| Duplicate {
            value: v.to_owned(),
            count: counts[v],
        })
        .collect();
    dups.sort_by_key(|d| std::cmp::Reverse(d.count)); // stable：同次數保留原順序
    dups
}

fn unique(values: impl IntoIterator<Item = String>) -> Vec<String> {
    let mut seen = HashSet::new();
    values
        .into_iter()
        .filter(|v| seen.insert(v.clone()))
        .collect()
}

/// 資料貼上：取代現有資料。
pub fn paste(text: &str) -> PasteResult {
    let values = parse_lines(text);
    PasteResult {
        duplicates: find_duplicates(&values),
        pasted_count: values.len(),
        items: unique(values),
    }
}

/// 追加貼上：接在現有資料後面，已經有的值與剪貼簿內重複的值都略過。
pub fn append(existing: &[String], text: &str) -> AppendResult {
    let pasted = parse_lines(text);
    let mut combined: Vec<String> = existing.to_vec();
    combined.extend(pasted.iter().cloned());
    let duplicates = find_duplicates(&combined);

    let mut seen: HashSet<String> = existing.iter().cloned().collect();
    let mut items = existing.to_vec();
    let mut added = 0;
    for v in &pasted {
        if seen.insert(v.clone()) {
            items.push(v.clone());
            added += 1;
        }
    }
    AppendResult {
        items,
        added,
        skipped: pasted.len() - added,
        duplicates,
    }
}

/// 使用者在「分隔資料」框直接輸入：依分隔符號切開、修剪、去空、去重。
pub fn split_text(text: &str, delimiter: &Delimiter) -> Result<Vec<String>> {
    let cells = crate::split_cells(text, delimiter)?;
    Ok(unique(
        cells
            .into_iter()
            .map(|c| c.trim().to_owned())
            .filter(|c| !c.is_empty()),
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn s(xs: &[&str]) -> Vec<String> {
        xs.iter().map(|x| x.to_string()).collect()
    }

    #[test]
    fn parse_takes_first_column_of_each_line() {
        assert_eq!(
            parse_lines("A001\t螺絲\t10\r\nA002\t螺帽\r\n\r\n  A003  \r\n"),
            ["A001", "A002", "A003"]
        );
        assert_eq!(parse_lines("x,y\na;b\np|q"), ["x", "a", "p"]);
    }

    #[test]
    fn parse_skips_empty_leading_cells() {
        assert_eq!(parse_lines("\tB001\tname"), ["B001"]);
    }

    #[test]
    fn paste_dedupes_and_reports() {
        let r = paste("A\nB\nA\nC\nB\nA\n");
        assert_eq!(r.items, ["A", "B", "C"]);
        assert_eq!(r.pasted_count, 6);
        assert_eq!(
            r.duplicates,
            [
                Duplicate {
                    value: "A".into(),
                    count: 3
                },
                Duplicate {
                    value: "B".into(),
                    count: 2
                }
            ]
        );
    }

    #[test]
    fn duplicates_with_same_count_keep_first_seen_order() {
        let d = find_duplicates(&["b", "a", "a", "b"]);
        assert_eq!(
            d.iter().map(|d| d.value.as_str()).collect::<Vec<_>>(),
            ["b", "a"]
        );
    }

    #[test]
    fn append_skips_existing_and_repeated() {
        let r = append(&s(&["A", "B"]), "B\nC\nC\nD");
        assert_eq!(r.items, ["A", "B", "C", "D"]);
        assert_eq!(r.added, 2);
        assert_eq!(r.skipped, 2);
        assert_eq!(r.duplicates.len(), 2);
    }

    #[test]
    fn append_empty_text_changes_nothing() {
        let r = append(&s(&["A"]), "  \n");
        assert_eq!((r.items, r.added, r.skipped), (s(&["A"]), 0, 0));
    }

    #[test]
    fn split_text_by_selected_delimiter() {
        assert_eq!(
            split_text(" a | b ||a| c", &Delimiter::Pipe).unwrap(),
            ["a", "b", "c"]
        );
        assert_eq!(split_text("a:b", &Delimiter::Colon).unwrap(), ["a", "b"]);
        assert_eq!(
            split_text("a  b\tc", &Delimiter::Whitespace).unwrap(),
            ["a", "b", "c"]
        );
    }
}
