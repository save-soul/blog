import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

/**
 * OG 图字体加载：本地优先。
 *
 * 字体子集由 scripts/sync-og-fonts.ts 预先下载并随仓库提交到 src/assets/fonts/og/，
 * 覆盖本站所有文章标题/作者与站点文案用到的字符。构建期只读本地文件，完全不依赖
 * Google Fonts —— CI 无外网时也能正常生成动态 OG 图。
 *
 * 只有当本地字体缺失时（例如新增文章后尚未重跑同步脚本）才回退到在线下载，作为
 * 本地开发环境的兜底；CI 中字体文件已提交，永远不会走到这条分支。
 */
type OgFont = {
  name: string;
  data: ArrayBuffer;
  weight: number;
  style: string;
};

const UA =
  "Mozilla/5.0 (Macintosh; U; Intel Mac OS X 10_6_8; de-at) AppleWebKit/533.21.1 (KHTML, like Gecko) Version/5.0.5 Safari/533.21.1";

const FONT_DIR = resolve(process.cwd(), "src/assets/fonts/og");

const FONTS = [
  { name: "Noto Sans SC", font: "Noto+Sans+SC", weight: 400, style: "normal", file: "noto-sans-sc-400.ttf" },
  { name: "Noto Sans SC", font: "Noto+Sans+SC", weight: 700, style: "bold", file: "noto-sans-sc-700.ttf" },
  { name: "IBM Plex Mono", font: "IBM+Plex+Mono", weight: 400, style: "normal", file: "ibm-plex-mono-400.ttf" },
  { name: "IBM Plex Mono", font: "IBM+Plex+Mono", weight: 700, style: "bold", file: "ibm-plex-mono-700.ttf" },
];

/** 从 Google Fonts 按 text 子集下载单个字体（仅本地缺文件时兜底） */
async function downloadFont(font: string, text: string, weight: number): Promise<ArrayBuffer> {
  const api = `https://fonts.googleapis.com/css2?family=${font}:wght@${weight}&text=${encodeURIComponent(text)}`;
  const css = await (await fetch(api, { headers: { "User-Agent": UA } })).text();
  const resource = css.match(/src: url\((.+?)\) format\('(opentype|truetype)'\)/);
  if (!resource) throw new Error("Failed to download dynamic font");
  const res = await fetch(resource[1]);
  if (!res.ok) throw new Error("Failed to download dynamic font. Status: " + res.status);
  return res.arrayBuffer();
}

async function loadGoogleFonts(text: string): Promise<OgFont[]> {
  const fonts = await Promise.all(
    FONTS.map(async ({ name, font, weight, style, file }) => {
      let data: ArrayBuffer;
      try {
        const buf = await readFile(resolve(FONT_DIR, file));
        data = Uint8Array.from(buf).buffer;
      } catch {
        // 本地缺文件才回退在线；CI 中不会发生
        data = await downloadFont(font, text, weight);
      }
      return { name, data, weight, style };
    })
  );

  return fonts;
}

export default loadGoogleFonts;
