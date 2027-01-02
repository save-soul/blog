import { defineConfig, envField /* , fontProviders */ } from "astro/config";
import tailwindcss from "@tailwindcss/vite";
import sitemap from "@astrojs/sitemap";
import {
  transformerNotationDiff,
  transformerNotationHighlight,
  transformerNotationWordHighlight,
} from "@shikijs/transformers";
import { transformerFileName } from "./src/utils/transformers/fileName";
import { SITE } from "./src/config";
import { getSitemapLastmod } from "./src/utils/sitemapMeta";

const sitemapLastmod = getSitemapLastmod();

// https://astro.build/config
export default defineConfig({
  site: SITE.website,
  integrations: [
    sitemap({
      filter: page =>
        SITE.showArchives || !new URL(page).pathname.endsWith("/archives/"),
      serialize(item) {
        const pathname = new URL(item.url).pathname;
        // noindex 页面与标签详情薄页不提交 sitemap（标签总览仍保留）
        if (
          pathname.endsWith("/search/") ||
          pathname === "/404/" ||
          pathname === "/en/404/" ||
          /^\/(en\/)?tags\/[^/]+\//.test(pathname)
        ) {
          return undefined;
        }
        const lastmod = sitemapLastmod.get(pathname);
        if (lastmod) item.lastmod = lastmod;
        return item;
      },
    }),
  ],
  markdown: {
    // 目录改由 src/layouts/PostDetails.astro 用 render() 的 headings 渲染。
    shikiConfig: {
      // For more themes, visit https://shiki.style/themes
      themes: { light: "min-light", dark: "night-owl" },
      defaultColor: false,
      wrap: false,
      transformers: [
        transformerFileName({ style: "v2", hideDot: false }),
        transformerNotationHighlight(),
        transformerNotationWordHighlight(),
        transformerNotationDiff({ matchAlgorithm: "v3" }),
      ],
    },
  },
  vite: {
    plugins: [tailwindcss()],
    optimizeDeps: {
      exclude: ["@resvg/resvg-js"],
    },
  },
  image: {
    responsiveStyles: true,
    layout: "constrained",
  },
  env: {
    schema: {
      PUBLIC_GOOGLE_SITE_VERIFICATION: envField.string({
        access: "public",
        context: "client",
        optional: true,
      }),
    },
  },

  // 7.2+ 实验性增量静态构建：缓存位于 node_modules/.astro/，
  // 与动态路由返回的 cacheKey 配合，跳过数据与依赖均未变化的页面。
  // 强制全量重建：bunx astro build --force
  experimental: {
    incrementalBuild: true,
  },

  // ClientRouter 页面切换预取：悬停链接 80ms 后后台预取目标页，
  // 点击时直接命中缓存，避免等响应后才启动 View Transition 动画。
  // 慢速网络 / 省流模式会自动降级为点击时预取。
  prefetch: {
    prefetchAll: true,
    defaultStrategy: "hover",
  },

  // 预留：内置 Fonts API（Astro 6+ 稳定）。后续启用时：
  // 1) 取消下面 fonts 配置注释并放开 fontProviders 导入；
  // 2) 在 src/styles/global.css 中使用 var(--font-jetbrains-mono)。
  // 未被任何样式引用的字体不会在构建时下载。
  // fonts: [
  //   {
  //     provider: fontProviders.google(),
  //     name: "JetBrains Mono",
  //     cssVariable: "--font-jetbrains-mono",
  //     subsets: ["latin"],
  //   },
  // ],

  // i18n 路由：默认中文不加 /zh 前缀，已有 URL 不变；英文统一在 /en/ 下
  i18n: {
    defaultLocale: "zh",
    locales: ["zh", "en"],
    routing: { prefixDefaultLocale: false },
  },

  // 由 Astro 自动生成打包脚本/样式的 hash；额外放行 Artalk、Gauge 与临时对比的 Umami 所需来源
  security: {
    csp: {
      directives: [
        "default-src 'self'",
        "base-uri 'self'",
        "object-src 'none'",
        "form-action 'self'",
        "img-src 'self' data: https:",
        "font-src 'self' data: https://cdn.jsdelivr.net",
        // Artalk 控制中心（sidebar）以跨源 iframe 嵌入，需单独放行 frame-src
        "frame-src 'self' https://artalk.likeit.dev",
        // Gauge 统计脚本上报端点（/api/collect、/api/record、/api/heatmap）
        // TEMP_UMAMI_COMPARISON: cloud/gateway.umami.is 仅并行核对期间放行，再次移除时删去
        "connect-src 'self' https://artalk.likeit.dev https://gauge.likeit.dev https://cloud.umami.is https://gateway.umami.is",
        "upgrade-insecure-requests",
      ],
      scriptDirective: {
        resources: [
          "'self'",
          "https://cdn.jsdelivr.net",
          "https://gauge.likeit.dev",
          "https://cloud.umami.is", // TEMP_UMAMI_COMPARISON
        ],
      },
      styleDirective: {
        resources: [
          { resource: "'self'", kind: "element" },
          { resource: "https://cdn.jsdelivr.net", kind: "element" },
          // ClientRouter 切换页面时会动态注入 transition:name 的 scoped 动画样式；
          // 静态样式 hash 无法覆盖运行时生成的 <style>，需放行 element 级 inline
          { resource: "'unsafe-inline'", kind: "element" },
          // Shiki 双主题与 image.responsiveStyles 依赖行内 style 属性
          { resource: "'unsafe-inline'", kind: "attribute" },
        ],
      },
    },
  },
});
