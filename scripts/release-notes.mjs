// 印出 GitHub Release 的說明：取 app/src/changelog.ts 目前版本的內容。
// 這段文字也會寫進 latest.json，成為程式內更新視窗的內容。
//
// 用法：node scripts/release-notes.mjs [版本]    沒給版本就用 tauri.conf.json 的
// 直接讀 .ts 檔，需要 Node 22.18 以上。
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export function formatReleaseNotes(changelog, version) {
  const release = changelog.find((r) => r.version === version);
  if (!release) throw new Error(`app/src/changelog.ts 沒有 ${version} 的內容`);
  const changes = release.changes.map((c) => `- ${c["zh-TW"]}`);
  return [...changes, "", "已安裝的使用者可在程式內直接更新。"].join("\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { CHANGELOG } = await import("../app/src/changelog.ts");
  const conf = new URL("../app/src-tauri/tauri.conf.json", import.meta.url);
  const version = process.argv[2] ?? JSON.parse(readFileSync(conf, "utf8")).version;
  console.log(formatReleaseNotes(CHANGELOG, version));
}
