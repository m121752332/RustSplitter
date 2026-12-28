//! 分隔符號定義與自動偵測。

/// 分隔方式。
#[derive(Debug, Clone, Default, PartialEq, Eq)]
#[cfg_attr(feature = "serde", derive(serde::Serialize, serde::Deserialize))]
#[cfg_attr(
    feature = "serde",
    serde(tag = "kind", content = "value", rename_all = "camelCase")
)]
pub enum Delimiter {
    /// 依內容自動判斷（預設）。
    #[default]
    Auto,
    /// 換行（Excel 單欄複製）。
    Newline,
    /// Tab（Excel 多欄複製）。
    Tab,
    Comma,
    Semicolon,
    Pipe,
    /// 冒號 `:`。
    Colon,
    /// 任何連續空白。
    Whitespace,
    /// 使用者自訂字串，例如 `"||"`。
    Custom(String),
}

impl Delimiter {
    /// `Auto` 時依內容偵測；其他情況原樣回傳。
    ///
    /// 規則（依序）：
    /// 1. 有 Tab → `Tab`（Excel 多欄；換行同時視為列分隔）
    /// 2. 有多行 → `Newline`
    /// 3. 單行時，取出現次數最多的 `,` `;` `|`
    /// 4. 單行含空白 → `Whitespace`
    /// 5. 都沒有 → `Newline`（整段當一筆）
    pub fn resolve(&self, input: &str) -> Delimiter {
        if *self != Delimiter::Auto {
            return self.clone();
        }
        if input.contains('\t') {
            return Delimiter::Tab;
        }
        let lines = input.lines().filter(|l| !l.trim().is_empty()).count();
        if lines > 1 {
            return Delimiter::Newline;
        }
        let candidates = [
            (',', Delimiter::Comma),
            (';', Delimiter::Semicolon),
            ('|', Delimiter::Pipe),
        ];
        let best = candidates
            .into_iter()
            .map(|(c, d)| (input.matches(c).count(), d))
            .filter(|(n, _)| *n > 0)
            .max_by_key(|(n, _)| *n);
        if let Some((_, d)) = best {
            return d;
        }
        if input.trim().contains(char::is_whitespace) {
            return Delimiter::Whitespace;
        }
        Delimiter::Newline
    }
}

#[cfg(test)]
mod tests {
    use super::Delimiter::{self, *};

    fn detect(s: &str) -> Delimiter {
        Auto.resolve(s)
    }

    #[test]
    fn detects_excel_multi_column_as_tab() {
        assert_eq!(detect("a\tb\nc\td"), Tab);
    }

    #[test]
    fn detects_single_column_as_newline() {
        assert_eq!(detect("a\r\nb\r\nc\r\n"), Newline);
    }

    #[test]
    fn detects_most_frequent_symbol_on_single_line() {
        assert_eq!(detect("a,b,c"), Comma);
        assert_eq!(detect("a;b;c,d"), Semicolon);
        assert_eq!(detect("a|b"), Pipe);
    }

    #[test]
    fn detects_whitespace_and_single_value() {
        assert_eq!(detect("a b   c"), Whitespace);
        assert_eq!(detect("only"), Newline);
    }

    #[test]
    fn explicit_delimiter_is_kept() {
        assert_eq!(Custom("||".into()).resolve("a,b"), Custom("||".into()));
    }
}
