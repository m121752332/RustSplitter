# DataSplit-rs

Rust 版資料分隔工具：把從 Excel / ERP 複製的資料切開、去重，產生 SQL `IN` 條件。

```bash
cargo test                      # 核心與 CLI 測試
printf 'A001\nA002\nA001\n' | cargo run -q -p datasplit-cli -- -c ima01
# ima01 IN ('A001','A002')
```

設計說明見 [docs/DESIGN.md](docs/DESIGN.md)。
