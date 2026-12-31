import { SITE } from "@/config";
import { getAlternatePostPaths } from "./postMap";
import {
  defaultLang,
  languages,
  siteInfo,
  ui,
  type Lang,
  type UiKey,
} from "./ui";

export function isLang(value: string | undefined | null): value is Lang {
  return value === "zh" || value === "en";
}

/** 英文页统一带 /en 前缀，其余路径均为默认语言（中文）。 */
export function getLangFromUrl(url: URL): Lang {
  return url.pathname === "/en" || url.pathname.startsWith("/en/")
    ? "en"
    : defaultLang;
}

export function getLangFromAstro(astro: {
  currentLocale?: string | undefined;
  url: URL;
}): Lang {
  return isLang(astro.currentLocale)
    ? astro.currentLocale
    : getLangFromUrl(astro.url);
}

export function useTranslations(lang: Lang) {
  return function t(key: UiKey): string {
    return ui[lang][key] ?? ui[defaultLang][key];
  };
}

export function tFor(astro: { currentLocale?: string | undefined; url: URL }) {
  const lang = getLangFromAstro(astro);
  return { lang, t: useTranslations(lang), otherLang: lang === "zh" ? "en" : "zh" } as const;
}

/** 把中文基准路径转换为目标语言路径；默认语言不加前缀。 */
export function localizePath(path: string, lang: Lang): string {
  if (lang === defaultLang) return path;
  if (path === "/" || path === "") return "/en/";
  const withLeading = path.startsWith("/") ? path : `/${path}`;
  return `/en${withLeading}`;
}

/** 去掉 /en 前缀，得到对应的中文基准路径。 */
export function stripLangPrefix(pathname: string): string {
  const stripped = pathname.replace(/^\/en(?=\/|$)/, "");
  return stripped || "/";
}

export interface HreflangLink {
  hrefLang: string;
  href: string;
}

/** 生成中英互译的 hreflang 链接；文章页可传入精确对应关系。 */
export function getHreflangLinks(
  pathname: string,
  alternateZh?: string,
  alternateEn?: string
): HreflangLink[] {
  const pair = getAlternatePostPaths(pathname);
  const base = stripLangPrefix(pathname);
  const zhPath = alternateZh ?? pair?.zh ?? base;
  const enPath = alternateEn ?? pair?.en ?? localizePath(base, "en");
  return [
    { hrefLang: "zh-CN", href: zhPath },
    { hrefLang: "en", href: enPath },
    { hrefLang: "x-default", href: zhPath },
  ];
}

export function getSiteInfo(lang: Lang) {
  if (lang === "en") {
    return {
      title: siteInfo.en.title,
      subtitle: siteInfo.en.subtitle,
      desc: siteInfo.en.desc,
      keywords: siteInfo.en.keywords,
      welcomeTitle: siteInfo.en.welcomeTitle,
      welcomeDesc: siteInfo.en.welcomeDesc,
      rssLabel: siteInfo.en.rssLabel,
      ogLocale: siteInfo.en.ogLocale,
      artalkSite: siteInfo.en.artalkSite,
      htmlLang: "en",
    };
  }
  return {
    title: SITE.title,
    subtitle: SITE.subtitle,
    desc: SITE.desc,
    keywords: SITE.keywords,
    welcomeTitle: SITE.welcome.title,
    welcomeDesc: SITE.welcome.description,
    rssLabel: SITE.welcome.rssLabel,
    ogLocale: SITE.ogLocale,
    artalkSite: SITE.artalk.site || SITE.title,
    htmlLang: SITE.lang || "zh",
  };
}

export function getSiteTitle(lang: Lang): string {
  return getSiteInfo(lang).title;
}

export function getLanguageOptions(currentPathname: string, currentLang: Lang) {
  const pair = getAlternatePostPaths(currentPathname);
  const base = stripLangPrefix(currentPathname);
  return Object.entries(languages).map(([code, label]) => {
    const lang = code as Lang;
    return {
      lang,
      label,
      href: pair ? pair[lang] : localizePath(base, lang),
      active: lang === currentLang,
    };
  });
}
