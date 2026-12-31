import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import kebabcase from "lodash.kebabcase";
import { BLOG_EN_PATH, BLOG_PATH } from "./contentPaths";

/**
 * 构建期从文章 frontmatter 提取 sitemap 所需的 <lastmod>。
 *
 * 放在这里而不是 astro.config.ts 里直接 getCollection()：Astro 加载配置时
 * 内容层尚未初始化，只能读文件；且只需 pubDatetime / modDatetime / slug 三个字段，
 * 不引入 YAML 依赖，按行解析即可。
 */
function collectMarkdownFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) return collectMarkdownFiles(fullPath);
    return entry.name.endsWith(".md") && !entry.name.startsWith("_")
      ? [fullPath]
      : [];
  });
}

function frontmatterField(raw: string, key: string): string | undefined {
  const match = raw.match(new RegExp(`^${key}:\\s*(.+)$`, "m"));
  return match?.[1]?.trim().replace(/^["']|["']$/g, "");
}

function collectForBase(base: string, prefix: string, result: Map<string, string>) {
  const dir = resolve(process.cwd(), base);
  for (const file of collectMarkdownFiles(dir)) {
    const text = readFileSync(file, "utf8");
    const fmMatch = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!fmMatch) continue;
    const fm = fmMatch[1];

    const dateStr =
      frontmatterField(fm, "modDatetime") ?? frontmatterField(fm, "pubDatetime");
    if (!dateStr) continue;
    // 兼容 +8:00 这类省略前导零的时区写法
    const isoDate = dateStr.replace(
      /([+-])(\d):(\d{2})$/,
      (_, sign: string, hour: string, minute: string) => `${sign}0${hour}:${minute}`
    );
    const date = new Date(isoDate);
    if (Number.isNaN(date.getTime())) continue;

    const rel = relative(dir, file).replace(/\\/g, "/");
    const segments = rel.replace(/\.md$/, "").split("/");
    const fileName = segments.pop()!;
    // 无显式 slug 时与 Astro glob loader 的默认 id 一致（文件名转小写）
    const slug = frontmatterField(fm, "slug") ?? fileName.toLowerCase();
    const dirParts = segments.map(seg => kebabcase(seg)).filter(Boolean);
    const pathname = encodeURI(`${prefix}/posts/${[...dirParts, slug].join("/")}/`);
    result.set(pathname, date.toISOString());
  }
}

/** 路径与 getPath.ts 保持同一口径，同时覆盖中英文两套内容 */
export function getSitemapLastmod(): Map<string, string> {
  const result = new Map<string, string>();
  collectForBase(BLOG_PATH, "", result);
  collectForBase(BLOG_EN_PATH, "/en", result);
  return result;
}
