export interface FriendLink {
  /** 站点名称 */
  name: { zh: string; en: string };
  /** 站点地址；双语站点可分别为中英文页面指定对应语言版本 */
  url: string | { zh: string; en: string };
  /** 一句话简介 */
  desc: { zh: string; en: string };
}

/**
 * 友链：仅收录其他站长的独立博客。
 * 申请规则写明不接受导航站，作者自有的目录站等放在 authorSites，避免自相矛盾。
 * 新增条目只需在数组末尾追加，中英文页面会同步渲染。
 */
export const friends: FriendLink[] = [];

/** 作者的其他站点：与友链分开呈现，不受友链申请规则约束 */
export const authorSites: FriendLink[] = [
  {
    name: { zh: "文光纪事", en: "The Wenguang Chronicle" },
    url: { zh: "https://zwg.me/", en: "https://zwg.me/en/" },
    desc: {
      zh: "赵文光的个人日报：头版要闻、作品档案、读书书单、旅途与工地相册、历程记事与「现在」专栏。",
      en: "Zhao Wenguang's personal daily: front-page news, works, a reading list, photos, records, and a Now column.",
    },
  },
  {
    name: { zh: "同路 SameWay", en: "SameWay" },
    url: "https://sameway.org/",
    desc: {
      zh: "中文独立博客目录：按名称、域名与标签找到仍在认真写字的个人博客，浏览最新文章，一键导出 OPML。",
      en: "A directory of Chinese independent blogs: find still-writing personal blogs by name, domain, and tag, browse recent posts, and export OPML.",
    },
  },
];
