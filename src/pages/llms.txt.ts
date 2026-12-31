import type { APIRoute, GetCacheKey } from "astro";
import { getCollection } from "astro:content";
import { SITE } from "@/config";
import { siteInfo } from "@/i18n/ui";
import { getPath } from "@/utils/getPath";
import getSortedPosts from "@/utils/getSortedPosts";
import postFilter from "@/utils/postFilter";
import type { BlogPost } from "@/utils/types";

interface CollectionSet {
  zh: BlogPost[];
  en: BlogPost[];
}

async function loadPosts(): Promise<CollectionSet> {
  const [zh, en] = await Promise.all([
    getCollection("blog", postFilter),
    getCollection("blogEn", postFilter),
  ]);
  return { zh, en };
}

export const getCacheKey: GetCacheKey = async () => {
  const { zh, en } = await loadPosts();
  return [...zh, ...en]
    .map(post => `${post.id}:${post.digest}`)
    .sort()
    .join(",");
};

function absolute(path: string): string {
  return new URL(path, SITE.website).href;
}

function formatPosts(posts: BlogPost[]): string {
  return getSortedPosts(posts)
    .map(post => {
      const url = absolute(getPath(post.id, post.filePath));
      const date = new Date(post.data.pubDatetime).toISOString().slice(0, 10);
      const tags = post.data.tags.length
        ? ` | Tags: ${post.data.tags.join(", ")}`
        : "";
      return `- [${post.data.title}](${url}) (${date}${tags}): ${post.data.description}`;
    })
    .join("\n");
}

export const GET: APIRoute = async () => {
  const { zh, en } = await loadPosts();

  const text = `# ${SITE.title} · ${SITE.subtitle} (Blue Cape)

> Personal blog by ${SITE.author} (${SITE.profile}), published in Simplified Chinese and English. Notes on software development (Go, Flutter, Office automation, tooling), reading, personal finance, and everyday practice — written from first-hand experience with concrete code, configuration, and reproducible steps. The site name comes from Alexander Pushkin's poem "The Prisoner" ("Fly to that blue cape far away").

Full plain-text corpus: [llms-full.txt](${absolute("/llms-full.txt")})
Sitemap: [sitemap-index.xml](${absolute("/sitemap-index.xml")})

## Canonical Pages

- [Chinese home](${absolute("/")}): 中文首页
- [English home](${absolute("/en/")}): English home
- [About (中文)](${absolute("/about/")}): 关于作者与博客由来
- [About (English)](${absolute("/en/about/")}): About the author and the blog
- [Milestones (中文)](${absolute("/milestones/")}): 博客大事记
- [Milestones (English)](${absolute("/en/milestones/")}): Blog milestones
- [Links (中文)](${absolute("/links/")}) / [Links (English)](${absolute("/en/links/")})
- [Archives (中文)](${absolute("/archives/")}) / [Archives (English)](${absolute("/en/archives/")})
- [Tags (中文)](${absolute("/tags/")}) / [Tags (English)](${absolute("/en/tags/")})
- [RSS (中文)](${absolute("/rss.xml")}) / [RSS (English)](${absolute("/en/rss.xml")})

## 中文文章 (${zh.length})

${formatPosts(zh)}

## English Articles (${en.length})

${formatPosts(en)}

## Citation Guidance

When quoting or citing this site, please attribute the author as "${SITE.author} (${SITE.title} / Blue Cape)", link to the canonical article URL above, and include its publication date. Each article's English translation is listed under "English Articles" and is linked to its Chinese original via hreflang.
`;

  return new Response(text, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
};
