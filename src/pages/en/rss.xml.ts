import type { GetCacheKey } from "astro";
import rss from "@astrojs/rss";
import { getCollection } from "astro:content";
import { getPath } from "@/utils/getPath";
import getSortedPosts from "@/utils/getSortedPosts";
import postFilter from "@/utils/postFilter";
import { SITE } from "@/config";
import { siteInfo } from "@/i18n/ui";

export const getCacheKey: GetCacheKey = async () => {
  const posts = await getCollection("blogEn", postFilter);
  return posts.map(post => `${post.id}:${post.digest}`).sort().join(",");
};

export async function GET({ site }: { site: URL | undefined }) {
  const posts = await getCollection("blogEn", postFilter);
  const sortedPosts = getSortedPosts(posts);
  return rss({
    title: siteInfo.en.title,
    description: siteInfo.en.desc,
    site: site ?? SITE.website,
    items: sortedPosts.map(({ data, id, filePath }) => ({
      link: getPath(id, filePath),
      title: data.title,
      description: data.description,
      pubDate: new Date(data.modDatetime ?? data.pubDatetime),
      categories: data.tags,
    })),
    customData: `<language>en-US</language>`,
  });
}
