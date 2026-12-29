//! 列出系統已安裝的字型，給「使用者介面偏好設置」的字型選單用。
//! WebView 的 queryLocalFonts 會跳權限詢問，而且 macOS、Linux 不支援，所以由 Rust 讀取。

use std::collections::BTreeMap;

use fontdb::{Database, Language};
use serde::Serialize;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FontFamily {
    /// CSS font-family 使用的名稱。
    name: String,
    /// 字型自帶的當地語言名稱，例如「微軟正黑體」；沒有就是 null。
    local_name: Option<String>,
}

/// 同一字型的各種粗細只留一筆，依名稱排序；`.`、`@` 開頭的是系統內部或直排字型，不列出。
fn collect<'a>(faces: impl Iterator<Item = &'a [(String, Language)]>) -> Vec<FontFamily> {
    let mut found = BTreeMap::new();
    for families in faces {
        // fontdb 保證第一個是英文名稱（字型沒有英文名稱時除外）。
        let Some((name, _)) = families.first() else {
            continue;
        };
        if name.trim().is_empty() || name.starts_with(['.', '@']) {
            continue;
        }
        let local_name = families
            .iter()
            .map(|(n, _)| n)
            .find(|n| !n.is_ascii() && *n != name);
        found
            .entry(name.to_lowercase())
            .or_insert_with(|| FontFamily {
                name: name.clone(),
                local_name: local_name.cloned(),
            });
    }
    found.into_values().collect()
}

#[tauri::command]
pub async fn list_fonts() -> Vec<FontFamily> {
    let mut db = Database::new();
    db.load_system_fonts();
    collect(db.faces().map(|f| f.families.as_slice()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dedupes_sorts_and_skips_internal_fonts() {
        let en = Language::English_UnitedStates;
        let tw = Language::Chinese_Taiwan;
        let faces = [
            vec![("Microsoft JhengHei".into(), en), ("微軟正黑體".into(), tw)],
            vec![("Arial".into(), en)],
            vec![("Microsoft JhengHei".into(), en), ("微軟正黑體".into(), tw)],
            vec![(".SF NS".into(), en)],
            vec![("@SimSun".into(), en)],
        ];
        let fonts = collect(faces.iter().map(Vec::as_slice));
        let names: Vec<_> = fonts.iter().map(|f| f.name.as_str()).collect();
        assert_eq!(names, ["Arial", "Microsoft JhengHei"]);
        assert_eq!(fonts[0].local_name, None);
        assert_eq!(fonts[1].local_name.as_deref(), Some("微軟正黑體"));
    }
}
