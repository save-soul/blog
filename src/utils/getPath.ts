import { BLOG_EN_PATH, BLOG_PATH } from "./contentPaths";
import { slugifyStr } from "./slugify";

/**
 * Get full path of a blog post.
 * 英文文章位于 BLOG_EN_PATH，自动输出 /en/posts/...；中文文章保持 /posts/...。
 *
 * @param id - id of the blog post (aka slug)
 * @param filePath - the blog post full file location
 * @param includeBase - whether to include `/posts` (and `/en`) in return value
 */
export function getPath(
  id: string,
  filePath: string | undefined,
  includeBase = true
) {
  const isEn = Boolean(filePath?.startsWith(BLOG_EN_PATH));
  const baseDir = isEn ? BLOG_EN_PATH : BLOG_PATH;
  const pathSegments = filePath
    ?.replace(baseDir, "")
    .split("/")
    .filter(path => path !== "")
    .filter(path => !path.startsWith("_"))
    .slice(0, -1)
    .map(segment => slugifyStr(segment));

  const basePath = includeBase ? (isEn ? "en/posts" : "posts") : "";

  const blogId = id.split("/");
  const slug = blogId.length > 0 ? blogId.slice(-1) : blogId;

  // 站内链接统一带尾斜杠；includeBase=false 供 getStaticPaths 的 params.slug 使用
  const path = `/${[basePath, ...(pathSegments ?? []), slug]
    .filter(Boolean)
    .join("/")}/`;
  return includeBase ? path : path.slice(1, -1);
}
