export const SITE = {
  website: "https://likeit.dev/",
  author: "Null",
  createdYear: 2025, // 博客创建年份
  profile: "https://zwg.me/",
  // 作者实体消歧链接（用于 JSON-LD Person.sameAs），仅收录真实可验证的主页
  authorSameAs: ["https://github.com/save-soul"],
  desc: "记录编程实践与生活随想的个人博客，分享开发过程中的实践与经验总结，也写下一些生活中的思考与阅读所得。",
  title: "蓝色的海角",
  subtitle: "在自由与风之间",
  keywords: "编程实践, 开发笔记, 技术分享, 生活随想, 阅读笔记, 经验总结, 个人博客",
  ogImage: "likeit-og.jpeg",
  lightAndDarkMode: true,
  postPerIndex: 8,
  postPerPage: 8,
  scheduledPostMargin: 15 * 60 * 1000, // 15 minutes
  showArchives: true,
  showBackButton: true, // show back button in post detail
  editPost: {
    enabled: true,
    text: "编辑页面",
    url: "https://github.com/save-soul/blog/edit/main/",
  },
  dynamicOgImage: true,
  dir: "ltr", // "rtl" | "auto"
  lang: "zh", // html lang code. Set this empty and default will be "en"
  ogLocale: "zh_CN", // Open Graph 的 og:locale 用下划线写法（zh_CN）
  timezone: "Asia/Shanghai", // Default global timezone (IANA format) https://en.wikipedia.org/wiki/List_of_tz_database_time_zones
  welcome: {
    title: "Null",
    description: "首先要闭上嘴巴——不要观众了，学着自我评断。专注保养身体之余亦不忘追求人生的意义。放下一切身段，致力于一种双重的解放——对于金钱以及自己的虚荣和怯懦。生活要有规律。花两年来想通一件事其实不算浪费人生。要把之前的那些习惯改掉，先全心全力地记取教训，然后再耐心地去学习。",
    rssLabel: "RSS Feed"
  },
  artalk: {
    enabled: true, // 是否启用 Artalk 评论
    server: "https://artalk.likeit.dev", // Artalk 后端地址
    site: "蓝色的海角", // 站点名称（需与后端配置的 Site 一致，留空则使用访问域名）
  },
} as const;
