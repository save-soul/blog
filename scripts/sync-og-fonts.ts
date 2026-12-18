/**
 * 生成 OG 图用的本地字体子集。
 *
 * OG 图（src/utils/og-templates/*）构建期由 satori 绘制，需要 Noto Sans SC 与
 * IBM Plex Mono 的字体数据。原实现从 Google Fonts 在线拉取，CI 环境无外网时会
 * fetch failed 导致整站构建中断。这里把「本站可能渲染到的文字」预先下载成小体积
 * 字体子集存进仓库，构建期只读本地文件，零网络依赖。
 *
 * 用法：bun run fonts:og
 * 时机：新增/修改文章标题、作者或站点文案后，在本地（能访问 Google）跑一次。
 */
import {
  readdirSync,
  readFileSync,
  writeFileSync,
  existsSync,
  mkdirSync,
  statSync,
} from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";

const FONT_DIR = "src/assets/fonts/og";
const CACHE_FILE = join(FONT_DIR, ".chars.sha256");
const UA =
  "Mozilla/5.0 (Macintosh; U; Intel Mac OS X 10_6_8; de-at) AppleWebKit/533.21.1 (KHTML, like Gecko) Version/5.0.5 Safari/533.21.1";

const FONTS = [
  { family: "Noto+Sans+SC", weight: 400, file: "noto-sans-sc-400.ttf" },
  { family: "Noto+Sans+SC", weight: 700, file: "noto-sans-sc-700.ttf" },
  { family: "IBM+Plex+Mono", weight: 400, file: "ibm-plex-mono-400.ttf" },
  { family: "IBM+Plex+Mono", weight: 700, file: "ibm-plex-mono-700.ttf" },
];

/** 递归收集目录下的文件 */
const walk = (dir: string): string[] =>
  existsSync(dir)
    ? readdirSync(dir).flatMap(name => {
        const p = join(dir, name);
        return statSync(p).isDirectory() ? walk(p) : [p];
      })
    : [];

/** 抽取 frontmatter 里的标题与作者，正是 OG 图会绘制的文字 */
function collectChars(): string {
  const chars = new Set<string>();
  for (const file of walk("src/data/blog").filter(p => p.endsWith(".md"))) {
    const raw = readFileSync(file, "utf8");
    for (const key of ["title", "author"]) {
      const m = raw.match(new RegExp(`^${key}:\\s*(.+)$`, "m"));
      if (m) for (const c of m[1].trim().replace(/^["']|["']$/g, "")) chars.add(c);
    }
  }

  // 站点级 OG 图渲染的文案
  const cfg = readFileSync("src/config.ts", "utf8");
  for (const key of ["title", "subtitle", "desc", "website", "author", "keywords"]) {
    const m = cfg.match(new RegExp(`\\b${key}:\\s*"([^"]*)"`));
    if (m) for (const c of m[1]) chars.add(c);
  }

  // 模板里的固定文本与兜底字符（标点、域名、字母数字、"by"、引号）
  for (const c of 'by"likeit.dev') chars.add(c);
  for (const c of "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789") chars.add(c);
  for (const c of "，。！？、；：“”‘’（）《》—…·：·-_. /") chars.add(c);

  return [...chars].sort().join("");
}

const text = collectChars();
const hash = createHash("sha256").update(text).digest("hex");
const allPresent = FONTS.every(f => existsSync(join(FONT_DIR, f.file)));
const prev = existsSync(CACHE_FILE) ? readFileSync(CACHE_FILE, "utf8").trim() : "";

if (prev === hash && allPresent) {
  console.log(`[og-font] 字符未变 (${hash.slice(0, 8)})，跳过下载`);
  process.exit(0);
}

mkdirSync(FONT_DIR, { recursive: true });

for (const { family, weight, file } of FONTS) {
  const api = `https://fonts.googleapis.com/css2?family=${family}:wght@${weight}&text=${encodeURIComponent(text)}`;
  const cssRes = await fetch(api, { headers: { "User-Agent": UA } });
  if (!cssRes.ok) {
    console.error(`[og-font] 获取 CSS 失败：${family} ${weight} (${cssRes.status})`);
    process.exit(1);
  }
  const css = await cssRes.text();
  const resource = css.match(/src: url\((.+?)\) format\('(opentype|truetype)'\)/);
  if (!resource) {
    console.error(`[og-font] 未找到字体地址：${family} ${weight}`);
    process.exit(1);
  }
  const res = await fetch(resource[1]);
  if (!res.ok) {
    console.error(`[og-font] 下载字体失败：${family} ${weight} (${res.status})`);
    process.exit(1);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.subarray(0, 4).toString("hex") !== "00010000") {
    console.error(`[og-font] 字体格式异常：${file}`);
    process.exit(1);
  }
  writeFileSync(join(FONT_DIR, file), new Uint8Array(buf));
  console.log(`[og-font] ${file}: ${(buf.length / 1024).toFixed(1)} KB`);
}

writeFileSync(CACHE_FILE, hash, "utf8");
console.log(`[og-font] 完成：${[...text].length} 字符 (${hash.slice(0, 8)})`);
