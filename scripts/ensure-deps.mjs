// 第一次在根目錄執行 npm run app / build 時，自動安裝前端相依套件。
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const APP = join(dirname(fileURLToPath(import.meta.url)), "..", "app");

if (!existsSync(join(APP, "node_modules", "@tauri-apps", "cli"))) {
  const { status } = spawnSync("npm ci", { cwd: APP, shell: true, stdio: "inherit" });
  process.exit(status ?? 1);
}
