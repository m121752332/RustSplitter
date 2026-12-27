use thiserror::Error;

#[derive(Debug, Error, PartialEq, Eq)]
pub enum Error {
    #[error("自訂分隔符號不可為空")]
    EmptyCustomDelimiter,
    #[error("SQL 欄位名稱不可為空")]
    EmptyColumnName,
    #[error("SQL 欄位名稱含不允許的字元：{0}")]
    InvalidColumnName(String),
    #[error("每組 IN 的上限必須大於 0")]
    InvalidChunkSize,
}

pub type Result<T> = std::result::Result<T, Error>;
