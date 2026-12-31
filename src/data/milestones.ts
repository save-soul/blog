export interface Milestone {
  /** 事件日期，YYYY-MM-DD */
  date: string;
  title: { zh: string; en: string };
  description: { zh: string; en: string };
  /** 可选：指向相关页面 */
  href?: string;
}

/**
 * 博客大事记。只记录站点建设、基础设施变更与重大功能上线，
 * 不收录单篇博文或文档发布，也不罗列实现细节。
 *
 * 按日期倒序维护，新增条目直接追加在数组开头即可；中英文共用同一份数据。
 */
export const milestones: Milestone[] = [
  {
    date: "2026-12-31",
    title: { zh: "大事记页面上线", en: "Milestones page launched" },
    description: {
      zh: "新增博客大事记页面，以时间线记录站点建设与重大功能演进的关键节点。",
      en: "Launched the milestones page, a chronological record of the blog's founding and major feature updates.",
    },
  },
  {
    date: "2026-12-31",
    title: { zh: "中英双语上线", en: "Bilingual Chinese–English site" },
    description: {
      zh: "新增英文站点，博客正式支持中英双语。",
      en: "Launched the English site; the blog is now available in both Chinese and English.",
    },
  },
  {
    date: "2026-12-18",
    title: { zh: "阅读体验升级", en: "Reading experience upgrade" },
    description: {
      zh: "上线悬浮目录、滚动定位与返回顶部按钮。",
      en: "Added a sticky table of contents with scroll spy and a back-to-top button.",
    },
  },
  {
    date: "2026-07-28",
    title: { zh: "接入 Artalk 评论系统", en: "Artalk comments enabled" },
    description: {
      zh: "为文章页接入 Artalk 评论系统。",
      en: "Enabled Artalk comments on posts.",
    },
  },
  {
    date: "2025-12-23",
    title: { zh: "托管至 EdgeOne 平台", en: "Migrated to EdgeOne" },
    description: {
      zh: "结束自托管，博客迁移至 EdgeOne 平台托管。",
      en: "Ended self-hosting and migrated the blog to EdgeOne.",
    },
  },
  {
    date: "2025-02-11",
    title: { zh: "「蓝色的海角」建站上线", en: "Blue Cape goes live" },
    description: {
      zh: "以《Gin避免静态资源和Api路由冲突的一种方法》发布为标志，基于 AstroPaper 主题汉化改造，以自托管方式正式上线。",
      en: "Launched as a self-hosted, Chinese-localized version of the AstroPaper theme, marked by its earliest recorded post on avoiding Gin static-asset and API route conflicts.",
    },
    href: "/posts/dev/gin避免静态资源和api路由冲突的一种方法/",
  },
];
