import type { GetCacheKey } from "astro";
import rss from "@astrojs/rss";
import { getCollection } from "astro:content";
import { getPath } from "@/utils/getPath";
import getSortedPosts from "@/utils/getSortedPosts";
import postFilter from "@/utils/postFilter";
import { SITE } from "@/config";

export const getCacheKey: GetCacheKey = async () => {
  const posts = await getCollection("blog", postFilter);
  return posts.map(post => `${post.id}:${post.digest}`).sort().join(",");
};

export async function GET() {
  const posts = await getCollection("blog", postFilter);
  const sortedPosts = getSortedPosts(posts);
  return rss({
    title: SITE.title,
    description: SITE.desc,
    site: SITE.website,
    items: sortedPosts.map(({ data, id, filePath }) => ({
      link: getPath(id, filePath),
      title: data.title,
      description: data.description,
      pubDate: new Date(data.modDatetime ?? data.pubDatetime),
      categories: data.tags,
    })),
    customData: `<language>zh-CN</language>`,
  });
}
