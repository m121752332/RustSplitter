//! 修剪、去空值、去重。

use std::collections::HashMap;

#[derive(Debug, Clone, PartialEq, Eq)]
#[cfg_attr(feature = "serde", derive(serde::Serialize, serde::Deserialize))]
#[cfg_attr(feature = "serde", serde(default, rename_all = "camelCase"))]
pub struct CleanOptions {
    /// 去掉前後空白（含全形空白 U+3000）。
    pub trim: bool,
    /// 丟掉空字串。
    pub skip_empty: bool,
    /// 去除重複（保留第一次出現的位置）。
    pub dedupe: bool,
    /// 去重時忽略大小寫（輸出保留第一次出現的寫法）。
    pub ignore_case: bool,
}

impl Default for CleanOptions {
    fn default() -> Self {
        Self {
            trim: true,
            skip_empty: true,
            dedupe: true,
            ignore_case: false,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
#[cfg_attr(feature = "serde", derive(serde::Serialize))]
pub struct Duplicate {
    pub value: String,
    pub count: usize,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct CleanResult {
    pub items: Vec<String>,
    /// 依第一次出現的順序列出出現超過一次的值。
    pub duplicates: Vec<Duplicate>,
}

pub fn clean(cells: Vec<String>, opts: &CleanOptions) -> CleanResult {
    let mut items = Vec::with_capacity(cells.len());
    // key -> (items 中的位置或 None, 次數, duplicates 中的位置)
    let mut seen: HashMap<String, (usize, Option<usize>)> = HashMap::new();
    let mut duplicates: Vec<Duplicate> = Vec::new();

    for cell in cells {
        let v = if opts.trim {
            cell.trim_matches(|c: char| c.is_whitespace() || c == '\u{3000}')
                .to_owned()
        } else {
            cell
        };
        if opts.skip_empty && v.is_empty() {
            continue;
        }
        let key = if opts.ignore_case {
            v.to_lowercase()
        } else {
            v.clone()
        };
        match seen.get_mut(&key) {
            Some((first_idx, dup_idx)) => {
                match dup_idx {
                    Some(i) => duplicates[*i].count += 1,
                    None => {
                        *dup_idx = Some(duplicates.len());
                        duplicates.push(Duplicate {
                            value: items_value(&items, *first_idx, &v),
                            count: 2,
                        });
                    }
                }
                if !opts.dedupe {
                    items.push(v);
                }
            }
            None => {
                seen.insert(key, (items.len(), None));
                items.push(v);
            }
        }
    }
    CleanResult { items, duplicates }
}

fn items_value(items: &[String], idx: usize, fallback: &str) -> String {
    items
        .get(idx)
        .cloned()
        .unwrap_or_else(|| fallback.to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn v(xs: &[&str]) -> Vec<String> {
        xs.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn trims_including_fullwidth_space() {
        let r = clean(v(&["  a ", "\u{3000}b\u{3000}"]), &CleanOptions::default());
        assert_eq!(r.items, ["a", "b"]);
    }

    #[test]
    fn dedupe_keeps_first_order_and_counts() {
        let r = clean(v(&["b", "a", "b", "c", "b", "a"]), &CleanOptions::default());
        assert_eq!(r.items, ["b", "a", "c"]);
        assert_eq!(
            r.duplicates,
            [
                Duplicate {
                    value: "b".into(),
                    count: 3
                },
                Duplicate {
                    value: "a".into(),
                    count: 2
                }
            ]
        );
    }

    #[test]
    fn ignore_case_keeps_first_spelling() {
        let opts = CleanOptions {
            ignore_case: true,
            ..Default::default()
        };
        let r = clean(v(&["Abc", "ABC", "abc"]), &opts);
        assert_eq!(r.items, ["Abc"]);
        assert_eq!(
            r.duplicates,
            [Duplicate {
                value: "Abc".into(),
                count: 3
            }]
        );
    }

    #[test]
    fn no_dedupe_still_reports_duplicates() {
        let opts = CleanOptions {
            dedupe: false,
            ..Default::default()
        };
        let r = clean(v(&["a", "a"]), &opts);
        assert_eq!(r.items, ["a", "a"]);
        assert_eq!(r.duplicates.len(), 1);
    }

    #[test]
    fn keep_empty_when_asked() {
        let opts = CleanOptions {
            skip_empty: false,
            dedupe: false,
            ..Default::default()
        };
        assert_eq!(clean(v(&["", " "]), &opts).items, ["", ""]);
    }
}
