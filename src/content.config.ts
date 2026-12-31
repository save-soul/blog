import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";
import { SITE } from "@/config";
import { BLOG_EN_PATH, BLOG_PATH } from "@/utils/contentPaths";

export { BLOG_EN_PATH, BLOG_PATH };

const postSchema = {
  author: z.string().default(SITE.author),
  pubDatetime: z.date(),
  modDatetime: z.date().optional().nullable(),
  title: z.string(),
  featured: z.boolean().optional(),
  draft: z.boolean().optional(),
  tags: z.array(z.string()).default(["others"]),
  description: z.string(),
  canonicalURL: z.string().optional(),
  hideEditPost: z.boolean().optional(),
  timezone: z.string().optional(),
};

const blog = defineCollection({
  loader: glob({ pattern: "**/[^_]*.md", base: `./${BLOG_PATH}` }),
  schema: ({ image }) =>
    z.object({
      ...postSchema,
      ogImage: image().or(z.string()).optional(),
    }),
});

const blogEn = defineCollection({
  loader: glob({ pattern: "**/[^_]*.md", base: `./${BLOG_EN_PATH}` }),
  schema: ({ image }) =>
    z.object({
      ...postSchema,
      ogImage: image().or(z.string()).optional(),
    }),
});

export const collections = { blog, blogEn };
