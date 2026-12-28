// 本機打包：桌面版 + CLI → release/<版本>/<平台>/（不進版控）
//
// 用法（在 app/ 執行）：
//   npm run build:app            目前的系統
//   npm run build:app -- linux   指定平台：windows | linux | macos
//   npm run build:app -- all     這台電腦能做的全部平台
//
// Tauri 只能在該系統上打包。唯一的例外是 Windows 可以透過 WSL 產出 Linux 版。
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const APP = join(ROOT, "app");
const HOST = { win32: "windows", linux: "linux", darwin: "macos" }[process.platform];
const TARGETS = ["windows", "linux", "macos"];
// WSL 內的建置在副本進行，用這個變數把成品送回專案。
const RELEASE = process.env.RUSTSPLITTER_RELEASE_DIR || join(ROOT, "release");
const EXE = HOST === "windows" ? ".exe" : "";
const BUNDLE_EXTS = [".exe", ".msi", ".AppImage", ".deb", ".rpm", ".app", ".dmg"];

class BuildError extends Error {}

function run(cmd, args, options = {}) {
  const result = spawnSync(cmd, args, { stdio: "inherit", cwd: ROOT, ...options });
  if (result.error) throw new BuildError(`無法執行 ${cmd}：${result.error.message}`);
  if (result.status !== 0) throw new BuildError(`${cmd} 失敗（結束代碼 ${result.status ?? result.signal}）`);
}

function buildNative() {
  const { version } = JSON.parse(readFileSync(join(APP, "src-tauri", "tauri.conf.json"), "utf8"));
  const tauriCli = join(APP, "node_modules", "@tauri-apps", "cli", "tauri.js");
  if (!existsSync(tauriCli)) throw new BuildError("找不到 Tauri CLI，請先在 app/ 執行 npm ci");

  const cliTarget = join(ROOT, "target");
  const appTarget = join(APP, "src-tauri", "target");
  const bundleDir = join(appTarget, "release", "bundle");
  // 清掉舊安裝檔，避免收集到前一個版本。
  rmSync(bundleDir, { recursive: true, force: true });

  run("cargo", ["build", "--release", "--locked", "-p", "rustsplitter-cli"], {
    env: { ...process.env, CARGO_TARGET_DIR: cliTarget },
  });
  // 更新檔簽章需要私鑰，只有正式發版（release.yml）才用得到。
  const localConfig = JSON.stringify({ bundle: { createUpdaterArtifacts: false } });
  run(process.execPath, [tauriCli, "build", "--config", localConfig], {
    cwd: APP,
    // AppImage 工具在沒有 FUSE 的環境（WSL、容器）改用解壓方式執行。
    env: { ...process.env, CARGO_TARGET_DIR: appTarget, APPIMAGE_EXTRACT_AND_RUN: "1" },
  });

  const out = join(RELEASE, version, `${HOST}-${process.arch}`);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(join(out, "cli"), { recursive: true });

  // CLI 放子資料夾：Windows / macOS 檔名不分大小寫，會和 RustSplitter 撞名。
  cpSync(join(cliTarget, "release", `rustsplitter${EXE}`), join(out, "cli", `rustsplitter${EXE}`));
  if (HOST === "windows") {
    cpSync(join(appTarget, "release", "rustsplitter-app.exe"), join(out, "RustSplitter-portable.exe"));
  }
  for (const kind of readdirSync(bundleDir)) {
    const dir = join(bundleDir, kind);
    if (!statSync(dir).isDirectory()) continue;
    for (const name of readdirSync(dir)) {
      if (BUNDLE_EXTS.some((ext) => name.endsWith(ext))) {
        cpSync(join(dir, name), join(out, name), { recursive: true, verbatimSymlinks: true });
      }
    }
  }
  console.log(`\n完成：${out}`);
}

// 在 WSL 自己的檔案系統建置：比 /mnt 快，也不會覆蓋 Windows 的 node_modules。
const WSL_SCRIPT = `
set -euo pipefail
# 排除 Windows 的 node / npm，只用 WSL 內安裝的工具。
PATH=$(printf %s "$PATH" | tr ':' '\\n' | grep -v '^/mnt/' | paste -sd:)
export PATH="$HOME/.local/node/bin:$HOME/.cargo/bin:$PATH"
missing=""
for tool in node npm cargo rsync; do command -v "$tool" >/dev/null || missing="$missing $tool"; done
for pkg in libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf libxdo-dev libssl-dev xdg-utils; do
  dpkg -s "$pkg" >/dev/null 2>&1 || missing="$missing $pkg"
done
if [ -n "$missing" ]; then echo "WSL 缺少：$missing（安裝方式見 README「本機打包」）" >&2; exit 1; fi
src=$(pwd)
work="$HOME/.cache/rustsplitter-build"
mkdir -p "$work"
rsync -a --delete --exclude=.git --exclude=target --exclude=node_modules --exclude=/release --exclude=/app/dist "$src/" "$work/"
cd "$work/app"
npm ci --no-audit --no-fund </dev/null
RUSTSPLITTER_RELEASE_DIR="$src/release" node ../scripts/build-app.mjs linux </dev/null
`;

function build(target) {
  console.log(`\n=== ${target} ===`);
  if (target === HOST) return buildNative();
  if (target === "linux" && HOST === "windows") {
    // 腳本走 stdin，避開 wsl.exe 對引號與 $ 的改寫。
    return run("wsl.exe", ["--cd", ROOT, "--", "bash", "-l", "-s"], {
      input: WSL_SCRIPT,
      stdio: ["pipe", "inherit", "inherit"],
    });
  }
  throw new BuildError(`${target} 版無法在 ${HOST} 上打包，請在 ${target} 系統執行同一個指令`);
}

const arg = process.argv[2] ?? HOST;
if (process.argv.length > 3 || (arg !== "all" && !TARGETS.includes(arg))) {
  console.error("用法: npm run build:app -- [windows|linux|macos|all]");
  process.exit(2);
}
const targets = arg !== "all" ? [arg] : HOST === "windows" ? ["windows", "linux"] : [HOST];
const failed = [];
for (const target of targets) {
  try {
    build(target);
  } catch (error) {
    if (!(error instanceof BuildError)) throw error;
    console.error(`✗ ${target}：${error.message}`);
    failed.push(target);
  }
}
if (failed.length) process.exit(1);
