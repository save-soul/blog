# 蓝色的海角 · 博客主题介绍 — 设计说明

## 全局视觉约定

- **画布**：1280×720，padding 60px（上下左右）；内容区 1160×600（y 60–660）；页脚顶边 y = 670，字号 14px。
- **题材与调性**：个人技术博客主题介绍（科技互联网 × 纸感极简）。主色取自博客「蓝色的海角」的蓝色系，正文页保持 AstroPaper 式的白纸、细线、克制留白。
- **配色（全篇固定）**
  - 底色 `bg`: `#FFFFFF`
  - 深底 `deep_bg`: `#0B2149`（仅封面、结尾页），`on_deep`: `#FFFFFF`
  - 正文色 / 标题色: `#142B4E`
  - 主色 `accent`: `#175EEC`，主色深档 `accent_t`: `#0C3DA8`
  - 辅色: `#8FBDF5`，浅色 `light`: `#E8F0FC`，分隔色 `line`: `#CFDEF2`
  - 辅助字 `muted`: `#5A718F`
- **字体**：西文 / 数字 `Arial`，中文 `Microsoft YaHei`（400 / 700）。封面主标 96px Bold，章节/锚点大字 72–96px，页面主标 34–38px Bold，卡片小标 22–24px Bold，正文 18–20px Regular，脚注 14px。
- **视觉母题**：内容页主标题下 1px 贯通细线（`#CFDEF2`），页脚左下「蓝色的海角 · AstroPaper 衍生主题」+ 右下页码。
- **配图清单**
  - `assets/astropaper_v5.png`：上游 AstroPaper v5 官方界面截图（来自项目 `src/assets/images/AstroPaper-v5.png`，P0 材料图），用于第 3 页，图注注明分叉基线；已核对内容与比例（1080×608 约 16:9）。
  - 其余视觉为 SVG 结构化图形（流程箭头、圆环分数、分隔线），不使用生成图片。

## 逐页设计

| 页 | title | type | role | rhythm | layout | visual | density | anti_pattern | description |
|---|---|---|---|---|---|---|---|---|---|
| 01 | 蓝色的海角 | cover | hero | peak | 深底大字报 | 深蓝满底 + 96px 标题 | 约 60 字 / 0 图 / 留白 55% | 禁页脚、禁等宽卡片 | 主标题「蓝色的海角」，副标「基于上游 AstroPaper 的个人博客主题」，底部信息层 Astro 7 / Tailwind 4 / 中英双语 / likeit.dev |
| 02 | 内容概览 | catalog | supporting | valley | 经典纵排 | 编号 + 章节名 + 页码三列，1px 行线 | 约 90 字 / 0 图 / 留白 40% | 禁卡片容器、禁行底色 | 四章：01 源流与演进、02 技术栈与结构、03 功能与内容、04 性能与部署，标页码 03–09 |
| 03 | 上游 AstroPaper | content | supporting | valley | 左图右文 a（图占 54%） | `astropaper_v5.png` + 图注 | 约 200 字 / 1 图 / 留白 22% | 禁 50:50 等分、禁图压文字 | 交代 satnaing/astro-paper、Sat Naing、MIT、极简/响应式/无障碍/SEO 定位、当前主线 v7.2.1，及类型安全 Markdown、明暗模式、Pagefind、动态 OG 等上游能力 |
| 04 | 从上游分叉到当前版本 | content | supporting | valley | 流程链 g（4 节点） | 横向箭头 + 版本号锚点 | 约 190 字 / 0 图 / 留白 25% | 禁并列卡片堆叠 | v5.5.0 分叉基线 → Astro 7.5.5 / Tailwind 4.3.5 → 中英双语 i18n → SEO、GEO 与边缘部署加固；注明上游已至 v7.2.1 |
| 05 | 技术栈与项目结构 | content | supporting | valley | 左标题色块 + 右内容 m | 左侧深蓝窄栏 + 右侧双组清单 | 约 220 字 / 0 图 / 留白 20% | 禁等宽三栏、禁大段代码 | 依赖（Astro 7.5.5、Tailwind 4.3.5、TypeScript 5.8、Pagefind、Shiki、Satori + Resvg、Artalk、Gauge）与目录职责（src/data/blog、blog-en、i18n、layouts、components、astro.config.ts、edgeone.json） |
| 06 | 中英双语内容体系 | content | hero | peak | 巨型数字 + 洞察 | 72px「14 / 14」数字锚点 + 右侧机制 | 约 180 字 / 0 图 / 留白 28% | 禁数字与解读同行挤窄框 | 中英各 14 篇、双 Content Layer 集合、默认中文无前缀 + `/en/`、`postMap.ts` 精确互译、hreflang 三标签、llms.txt 引用入口 |
| 07 | 阅读体验增强 | content | supporting | valley | 三栏非均分 c | 3 个浅底条块（非等宽） | 约 220 字 / 0 图 / 留白 18% | 禁等宽三栏、禁结论条 | 双形态目录（内联折叠 + ≥1536px 悬浮 scroll-spy）、Shiki 双主题与代码复制 + 中文字/西文词统计、返回历史栈与 Artalk 主题联动 |
| 08 | 检索、结构化数据与 AI 引用 | content | supporting | valley | 编号块 C3（纵向三行） | 48px 编号 + 标题 + 说明 | 约 220 字 / 0 图 / 留白 20% | 禁与第 5 页同版式、禁结论条 | Pagefind 静态全文检索；BlogPosting/WebSite/BreadcrumbList/Person.sameAs/citation_*；sitemap 过滤 noindex 与标签薄页并从 frontmatter 写 lastmod；llms.txt / llms-full.txt |
| 09 | 性能与部署 | content | supporting | valley | 数据展示 l + 洞察 | 4 个 100 圆环（上游参考）+ 部署要点 | 约 210 字 / 0 图 / 留白 20% | 禁把参考分冒充本站实测 | 上游官方 Lighthouse 四项 100 作参考；增量构建、hover 80ms 预取、响应式图片；EdgeOne（301/HSTS/缓存）、Cloudflare、Docker 与 CSP |
| 10 | 结语 | ending | hero | peak | 收束金句 + 落款 | 深蓝底 + 42px 金句 | 约 70 字 / 0 图 / 留白 60% | 禁只写「谢谢」 | 「在 AstroPaper 的骨架上，长成一座中英双语、可检索、可引用的个人博客。」+ 站点与上游署名 |
