export interface FriendLink {
  /** 站点名称 */
  name: { zh: string; en: string };
  /** 站点地址；双语站点可分别为中英文页面指定对应语言版本 */
  url: string | { zh: string; en: string };
  /** 一句话简介 */
  desc: { zh: string; en: string };
}

/** 作者个人主页（简历）：与友链共用同一套条目样式，排在友链列表之后 */
export const resume: FriendLink = {
  name: { zh: "作者简历", en: "Author's resume" },
  url: { zh: "https://zwg.me/", en: "https://zwg.me/en/" },
  desc: {
    zh: "赵文光的个人主页：软件作品、阅读书单、旅行相册，以及记录日常此刻的「现在」页面。",
    en: "Zhao Wenguang's personal homepage: software works, a reading list, travel photos, and a “Now” page of daily life.",
  },
};

/**
 * 友链收录原则：独立博客或与本站相关的站点。
 * 新增条目只需在数组末尾追加，中英文页面会同步渲染。
 */
export const friends: FriendLink[] = [
  {
    name: { zh: "同路 SameWay", en: "SameWay" },
    url: "https://sameway.org/",
    desc: {
      zh: "中文独立博客目录：按名称、域名与标签找到仍在认真写字的个人博客，浏览最新文章，一键导出 OPML。",
      en: "A directory of Chinese independent blogs: find still-writing personal blogs by name, domain, and tag, browse recent posts, and export OPML.",
    },
  },
];
