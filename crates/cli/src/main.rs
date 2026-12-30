//! 命令列版：`rustsplitter [選項] < input.txt`
//!
//! 用途：驗證核心行為、批次處理、在 4GL / shell 腳本裡呼叫。

use std::io::{self, Read};
use std::process::ExitCode;

use rustsplitter_core::{Delimiter, ProcessOptions, process};

const HELP: &str = "\
rustsplitter — 把貼上的資料切開、去重，產生 SQL IN 條件

用法: rustsplitter [選項] < 檔案

選項:
  -c, --column <名稱>     SQL 欄位名稱（預設 ima01；給空字串只輸出括號）
  -d, --delim <方式>      auto|newline|tab|comma|semicolon|pipe|colon|space|<自訂字串>
  -n, --unquote-numbers   全部都是數字時不加引號，有一筆不是就全部加
      --chunk <N>         每組 IN 上限（預設 1000）
      --per-line <N>      每行幾個值（預設 0 = 不換行）
  -i, --ignore-case       去重時忽略大小寫
      --keep-duplicates   不去重
      --list              只輸出清理後清單（一行一筆）
  -h, --help              顯示說明
";

fn main() -> ExitCode {
    match run() {
        Ok(()) => ExitCode::SUCCESS,
        Err(e) => {
            eprintln!("錯誤：{e}");
            ExitCode::FAILURE
        }
    }
}

fn run() -> Result<(), String> {
    let mut opts = ProcessOptions::default();
    let mut list_only = false;
    let mut args = std::env::args().skip(1);
    while let Some(a) = args.next() {
        let mut value = |name: &str| args.next().ok_or_else(|| format!("{name} 需要一個值"));
        match a.as_str() {
            "-h" | "--help" => {
                print!("{HELP}");
                return Ok(());
            }
            "-c" | "--column" => opts.sql.column = value(&a)?,
            "-d" | "--delim" => opts.delimiter = parse_delim(&value(&a)?),
            "-n" | "--unquote-numbers" => opts.sql.unquote_numbers = true,
            "--chunk" => opts.sql.chunk_size = parse_num(&value(&a)?)?,
            "--per-line" => opts.sql.items_per_line = parse_num(&value(&a)?)?,
            "-i" | "--ignore-case" => opts.clean.ignore_case = true,
            "--keep-duplicates" => opts.clean.dedupe = false,
            "--list" => list_only = true,
            other => return Err(format!("不認得的選項 {other}，用 --help 查看")),
        }
    }

    let mut input = String::new();
    io::stdin()
        .read_to_string(&mut input)
        .map_err(|e| e.to_string())?;
    let r = process(&input, &opts).map_err(|e| e.to_string())?;

    if list_only {
        for item in &r.items {
            println!("{item}");
        }
    } else if let Some(sql) = &r.sql {
        println!("{sql}");
    }
    eprintln!(
        "分隔：{:?}｜原始 {} 筆，輸出 {} 筆，重複 {} 種",
        r.delimiter,
        r.raw_count,
        r.items.len(),
        r.duplicates.len()
    );
    for d in &r.duplicates {
        eprintln!("  重複 {} × {}", d.value, d.count);
    }
    Ok(())
}

fn parse_delim(s: &str) -> Delimiter {
    match s {
        "auto" => Delimiter::Auto,
        "newline" => Delimiter::Newline,
        "tab" => Delimiter::Tab,
        "comma" => Delimiter::Comma,
        "semicolon" => Delimiter::Semicolon,
        "pipe" => Delimiter::Pipe,
        "colon" => Delimiter::Colon,
        "space" => Delimiter::Whitespace,
        other => Delimiter::Custom(other.to_owned()),
    }
}

fn parse_num(s: &str) -> Result<usize, String> {
    s.parse().map_err(|_| format!("{s} 不是有效的數字"))
}
