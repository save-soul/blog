/**
 * 中英文内容目录常量。
 * 单独放在无 Astro 依赖的模块里，供 astro.config.ts（配置加载期）与内容层共用，
 * 避免配置加载阶段间接导入 `astro:content` 虚拟模块。
 */
export const BLOG_PATH = "src/data/blog";
export const BLOG_EN_PATH = "src/data/blog-en";
