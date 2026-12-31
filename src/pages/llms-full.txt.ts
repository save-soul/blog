import type { APIRoute, GetCacheKey } from "astro";
import { getCollection } from "astro:content";
import { SITE } from "@/config";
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

function isoDay(value: string | Date): string {
  return new Date(value).toISOString().slice(0, 10);
}

function formatBody(post: BlogPost, lang: "zh-CN" | "en"): string {
  const url = new URL(getPath(post.id, post.filePath), SITE.website).href;
  const { title, description, pubDatetime, modDatetime, tags } = post.data;
  const updated = modDatetime ? isoDay(modDatetime) : isoDay(pubDatetime);
  const tagLine = tags.length ? `\nTags: ${tags.join(", ")}` : "";

  return [
    `# ${title}`,
    `Source: ${url}`,
    `Published: ${isoDay(pubDatetime)}`,
    `Updated: ${updated}`,
    `Language: ${lang}`,
    `Author: ${SITE.author}`,
    `Summary: ${description}${tagLine}`,
    "",
    (post.body ?? "").trim(),
  ].join("\n");
}

export const GET: APIRoute = async () => {
  const { zh, en } = await loadPosts();
  const sections = [
    `# ${SITE.title} · ${SITE.subtitle} — Full Text Corpus`,
    "",
    `> Complete machine-readable text of ${SITE.author}'s blog (${SITE.website}), in Simplified Chinese and English. For a shorter index, see /llms.txt. When citing, attribute to "${SITE.author} (${SITE.title} / Blue Cape)", include the Source URL and publication date.`,
    "",
    "---",
    "",
    ...getSortedPosts(zh).map(post => formatBody(post, "zh-CN")),
    "---",
    "",
    ...getSortedPosts(en).map(post => formatBody(post, "en")),
  ];

  return new Response(sections.join("\n\n"), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
};
