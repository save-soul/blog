import type { Props } from "astro";
import IconMail from "@/assets/icons/IconMail.svg";
import IconGitHub from "@/assets/icons/IconGitHub.svg";
import IconBrandX from "@/assets/icons/IconBrandX.svg";
import IconLinkedin from "@/assets/icons/IconLinkedin.svg";
import IconWhatsapp from "@/assets/icons/IconWhatsapp.svg";
import IconFacebook from "@/assets/icons/IconFacebook.svg";
import IconTelegram from "@/assets/icons/IconTelegram.svg";
import IconPinterest from "@/assets/icons/IconPinterest.svg";
import { SITE } from "@/config";
import { getSiteTitle, useTranslations, type Lang } from "@/i18n/utils";

interface Social {
  name: string;
  href: string;
  linkTitle: string;
  icon: (_props: Props) => Element;
}

const socialDefs = [
  { name: "GitHub", href: "https://github.com/save-soul", key: "social.github" as const, icon: IconGitHub },
  { name: "X", href: "https://x.com/", key: "social.x" as const, icon: IconBrandX },
  { name: "LinkedIn", href: "https://www.linkedin.com/in/", key: "social.linkedin" as const, icon: IconLinkedin },
  { name: "Email", href: "mailto:save_soul@outlook.com", key: "social.email" as const, icon: IconMail },
];

const shareDefs = [
  { name: "WhatsApp", href: "https://wa.me/?text=", key: "share.whatsapp" as const, icon: IconWhatsapp },
  { name: "Facebook", href: "https://www.facebook.com/sharer.php?u=", key: "share.facebook" as const, icon: IconFacebook },
  { name: "X", href: "https://x.com/intent/post?url=", key: "share.x" as const, icon: IconBrandX },
  { name: "Telegram", href: "https://t.me/share/url?url=", key: "share.telegram" as const, icon: IconTelegram },
  { name: "Pinterest", href: "https://pinterest.com/pin/create/button/?url=", key: "share.pinterest" as const, icon: IconPinterest },
  { name: "Email", href: "mailto:?subject=See%20this%20post&body=", key: "share.email" as const, icon: IconMail },
];

export function getSocials(lang: Lang): Social[] {
  const title = getSiteTitle(lang);
  const t = useTranslations(lang);
  return socialDefs.map(({ name, href, key, icon }) => ({
    name,
    href,
    linkTitle:
      key === "social.email" ? `${t(key)} ${title}` : `${title} ${t(key)}`,
    icon,
  }));
}

export function getShareLinks(lang: Lang): Social[] {
  const t = useTranslations(lang);
  return shareDefs.map(({ name, href, key, icon }) => ({
    name,
    href,
    linkTitle: t(key),
    icon,
  }));
}

/** 中文默认导出，供仅需数量判断的场景使用 */
export const SOCIALS = getSocials("zh");
export const SHARE_LINKS = getShareLinks("zh");
