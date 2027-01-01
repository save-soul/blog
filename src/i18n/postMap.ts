/**
 * 中英文文章 URL 一一对应表（均为路径名，中文键按 decodeURI 后的形式）。
 * 用于文章页 hreflang 与导航语言切换，确保切到的是同一篇文章而非首页。
 */
export const postPathPairs: ReadonlyArray<readonly [string, string]> = [
  ["/posts/生活/finance-health-review-2022-2026/", "/en/posts/life/income-and-expense-health-analysis/"],
  ["/posts/生活/2026-annual-review-and-2027-outlook/", "/en/posts/life/2026-annual-review-and-2027-outlook/"],
  ["/posts/dev/绕过disable-devtool限制的方法/", "/en/posts/dev/bypassing-disable-devtool-restrictions/"],
  ["/posts/dev/虚拟定位篡改猴脚本/", "/en/posts/dev/virtual-location-tampermonkey-script/"],
  ["/posts/dev/FlutterExpansionTile/", "/en/posts/dev/flutter-expansion-tile/"],
  ["/posts/dev/cloudflare-worker-link-accelerator-principle-and-code/", "/en/posts/dev/cloudflare-worker-link-accelerator-principle-and-code/"],
  ["/posts/dev/excel表格批量生成工具/", "/en/posts/dev/excel-batch-generation-tool/"],
  ["/posts/dev/flutter_js/", "/en/posts/dev/flutter-js/"],
  ["/posts/dev/gin避免静态资源和api路由冲突的一种方法/", "/en/posts/dev/gin-static-assets-and-api-routes/"],
  ["/posts/dev/motty/", "/en/posts/dev/motty/"],
  ["/posts/dev/quick-desktop-switch/", "/en/posts/dev/quick-desktop-switch/"],
  ["/posts/dev/sheetcore-excel-batch-generator/", "/en/posts/dev/sheetcore-batch-worksheet-generation-tool/"],
  ["/posts/dev/sheetcore/", "/en/posts/dev/sheetcore/"],
  ["/posts/dev/word文档批量生成工具/", "/en/posts/dev/word-document-batch-generation-tool/"],
  ["/posts/read/Agatha/", "/en/posts/read/agatha-christie-reading-progress/"],
];

function normalize(pathname: string): string {
  let decoded = pathname;
  try {
    decoded = decodeURI(pathname);
  } catch {
    // 非法百分号序列时保留原值
  }
  return decoded.endsWith("/") ? decoded : `${decoded}/`;
}

/** 若当前路径是已翻译文章，返回其精确的中文与英文路径；否则返回 undefined */
export function getAlternatePostPaths(pathname: string): { zh: string; en: string } | undefined {
  const current = normalize(pathname);
  for (const [zh, en] of postPathPairs) {
    if (current === normalize(zh)) return { zh, en };
    if (current === normalize(en)) return { zh, en };
  }
  return undefined;
}
