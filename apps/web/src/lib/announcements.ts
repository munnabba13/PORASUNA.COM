export interface AnnouncementQueueItem {
  id: string;
  text: string;
  text_en?: string;
  badge_text?: string;
  badge_text_en?: string;
  link_text?: string;
  link_text_en?: string;
  link_url?: string;
  bg_color?: string;
  text_color?: string;
  is_active: boolean;
  starts_at?: string;
  ends_at?: string;
}

export interface AnnouncementConfig {
  enabled: boolean;
  text: string;
  text_en?: string;
  link_url: string;
  link_text: string;
  link_text_en?: string;
  bg_color: string;
  text_color: string;
  badge_text: string;
  badge_text_en?: string;
  phone_number: string;
  show_phone: boolean;
  display_scope: "sitewide" | "homepage_only";
  allow_dismiss: boolean;
  animation: "static" | "marquee" | "pulse";
  starts_at?: string;
  ends_at?: string;
  rotation_seconds?: number;
  queue?: AnnouncementQueueItem[];
}

export type ScheduleStatus = "always" | "active" | "upcoming" | "expired";

export interface ResolvedNoticeItem {
  id: string;
  text: string;
  text_en?: string;
  badge_text?: string;
  badge_text_en?: string;
  link_text?: string;
  link_text_en?: string;
  link_url: string;
  bg_color: string;
  text_color: string;
}

export function getScheduleStatus(
  startsAt?: string,
  endsAt?: string,
  nowMs: number = Date.now()
): ScheduleStatus {
  const sStr = String(startsAt || "").trim();
  const eStr = String(endsAt || "").trim();
  if (!sStr && !eStr) return "always";

  const sMs = sStr ? Date.parse(sStr) : NaN;
  const eMs = eStr ? Date.parse(eStr) : NaN;

  if (!Number.isNaN(sMs) && nowMs < sMs) return "upcoming";
  if (!Number.isNaN(eMs) && nowMs > eMs) return "expired";
  return "active";
}

export function getActiveNotices(
  config: Partial<AnnouncementConfig> | null | undefined,
  nowMs: number = Date.now()
): ResolvedNoticeItem[] {
  if (!config || config.enabled === false) return [];

  const defaultBg = config.bg_color || "#700B1A";
  const defaultTextColor = config.text_color || "#ffffff";
  const defaultLinkUrl = config.link_url || "/ebooks";
  const results: ResolvedNoticeItem[] = [];

  const primaryStatus = getScheduleStatus(config.starts_at, config.ends_at, nowMs);
  if (primaryStatus === "always" || primaryStatus === "active") {
    const pText = String(config.text || "").trim();
    if (pText) {
      results.push({
        id: "primary",
        text: pText,
        text_en: config.text_en,
        badge_text: config.badge_text,
        badge_text_en: config.badge_text_en,
        link_text: config.link_text,
        link_text_en: config.link_text_en,
        link_url: defaultLinkUrl,
        bg_color: defaultBg,
        text_color: defaultTextColor,
      });
    }
  }

  if (Array.isArray(config.queue)) {
    for (const item of config.queue) {
      if (!item || item.is_active === false) continue;
      const qText = String(item.text || "").trim();
      if (!qText) continue;
      const qStatus = getScheduleStatus(item.starts_at, item.ends_at, nowMs);
      if (qStatus !== "always" && qStatus !== "active") continue;

      results.push({
        id: item.id || `q-${results.length}`,
        text: qText,
        text_en: item.text_en,
        badge_text: item.badge_text ?? config.badge_text,
        badge_text_en: item.badge_text_en ?? config.badge_text_en,
        link_text: item.link_text ?? config.link_text,
        link_text_en: item.link_text_en ?? config.link_text_en,
        link_url: item.link_url || defaultLinkUrl,
        bg_color: item.bg_color || defaultBg,
        text_color: item.text_color || defaultTextColor,
      });
    }
  }

  return results;
}

export function getAnnouncementDismissKey(notices: ResolvedNoticeItem[]): string {
  const raw = notices
    .map((n) => [n.text, n.text_en || "", n.badge_text || "", n.link_text || "", n.link_url].join("|"))
    .join("||");
  let h = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `dismissed_ann_${(h >>> 0).toString(36)}`;
}
