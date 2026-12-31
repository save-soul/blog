import type { CollectionEntry } from "astro:content";

/** 中文与英文文章条目的联合类型，供共享工具与组件使用 */
export type BlogPost = CollectionEntry<"blog"> | CollectionEntry<"blogEn">;
