/** 访客申请友链的提交数据 */
export interface FriendApplyDetails {
  name: string;
  url: string;
  icon: string;
  desc: string;
  email: string;
}

/** 拼接提交正文时用到的本地化字段名 */
export interface FriendApplyLabels {
  /** Issue / 邮件标题前缀，例如 "[友链申请] " */
  titlePrefix: string;
  name: string;
  url: string;
  icon: string;
  desc: string;
  email: string;
  mutual: string;
  /** 勾选“已添加本站友链”时写入正文的值 */
  mutualValue: string;
  /** 内容合法合规承诺项的字段名与确认值 */
  compliance: string;
  complianceValue: string;
}

export interface FriendApplyUrls {
  issueUrl: string;
  mailtoUrl: string;
}

/** 编码 query 参数（空格使用 %20，兼容 GitHub Issue 与邮件客户端） */
function toQuery(params: Record<string, string>): string {
  return Object.entries(params)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join("&");
}

/**
 * 生成友链申请的提交链接：
 * - issueUrl：在 GitHub 新建一个预填标题与正文的 Issue（静态站无后端时的行业通行做法）
 * - mailtoUrl：同一份内容改用邮件发送
 */
export function buildFriendApplyUrls({
  issueBase,
  contactEmail,
  data,
  labels,
}: {
  issueBase: string;
  contactEmail: string;
  data: FriendApplyDetails;
  labels: FriendApplyLabels;
}): FriendApplyUrls {
  const title = `${labels.titlePrefix}${data.name}`.trim();

  const lines = [
    `- ${labels.name}: ${data.name}`,
    `- ${labels.url}: ${data.url}`,
  ];
  if (data.icon) lines.push(`- ${labels.icon}: ${data.icon}`);
  lines.push(`- ${labels.desc}: ${data.desc}`);
  if (data.email) lines.push(`- ${labels.email}: ${data.email}`);
  lines.push(`- ${labels.mutual}: ${labels.mutualValue}`);
  lines.push(`- ${labels.compliance}: ${labels.complianceValue}`);

  const body = lines.join("\n");

  return {
    issueUrl: `${issueBase}?${toQuery({ title, body })}`,
    mailtoUrl: `mailto:${contactEmail}?${toQuery({ subject: title, body })}`,
  };
}
