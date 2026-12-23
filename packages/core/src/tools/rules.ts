// The business tools' rules that the apps and the services share
// (docs/architecture/business-tools.md). The database keeps the same limits
// in its checks (migration 20261223100000_business_tools.sql).

import type { ToolPrograms } from "@abonten/types/toolsType";

/** What the tools allow before the settings row is read (and when it fails). */
export const DEFAULT_TOOL_PROGRAMS: ToolPrograms = {
  announcements: {
    enabled: false,
    freePerWeek: 2,
    updatesDays: 30,
    pushesPerFollowerPerDay: 1,
  },
  waitlist: { enabled: false, headStartMinutes: 15, headStartPeople: 50 },
  pageExtras: { enabled: false, maxLinks: 6, maxFaqs: 10 },
  paidTools: { enabled: false, holdMinutes: 30, boostRadiusKm: 50 },
};

export const TOOL_LIMITS = {
  announcementMax: 500,
  linkLabelMax: 40,
  linkUrlMax: 500,
  faqQuestionMin: 3,
  faqQuestionMax: 200,
  faqAnswerMax: 1000,
} as const;

/**
 * A link a page may show: https only, at most 500 characters. A WhatsApp
 * number ("+233 24 123 4567", "wa.me/233…", "whatsapp://send?phone=…") is
 * turned into its wa.me address. Anything else (http, mailto, javascript…)
 * is refused: null.
 */
export function normalizePageLink(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;

  const phone = whatsappNumber(value);
  if (phone) return `https://wa.me/${phone}`;

  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(value)
    ? value
    : `https://${value}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (!url.hostname.includes(".") || url.username || url.password) return null;
  const text = url.toString();
  if (text.length > TOOL_LIMITS.linkUrlMax || /\s/.test(text)) return null;
  return text;
}

/** The digits of a WhatsApp number written as a number or a WhatsApp link. */
function whatsappNumber(value: string): string | null {
  const wa = value.match(
    /^(?:https?:\/\/)?(?:wa\.me|api\.whatsapp\.com\/send\/?\?phone=)\/?\+?(\d{7,15})\b/i,
  );
  if (wa) return wa[1];
  const scheme = value.match(/^whatsapp:\/\/send\/?\?phone=\+?(\d{7,15})\b/i);
  if (scheme) return scheme[1];
  // A bare number: only digits, spaces, dashes, dots, brackets and one +.
  if (/^\+?[\d\s().-]{7,25}$/.test(value)) {
    const digits = value.replace(/\D/g, "");
    if (digits.length >= 7 && digits.length <= 15) return digits;
  }
  return null;
}

/**
 * Paid tools are digital goods: the iPhone app never sells them (App Review
 * 3.1.1, decision D6). Physical shop goods are a different rule (3.1.3(e)).
 */
export function paidToolsSoldOn(platform: "web" | "android" | "ios"): boolean {
  return platform !== "ios";
}

/** How many free announcements are left and when the next one frees up. */
export function announcementAllowance(input: {
  freePerWeek: number;
  /** created_at of the announcements of the last 7 days, any order. */
  recent: string[];
  now?: Date;
}): { left: number; nextFreeAt: string | null } {
  const now = (input.now ?? new Date()).getTime();
  const week = 7 * 24 * 60 * 60 * 1000;
  const inWindow = input.recent
    .map((at) => new Date(at).getTime())
    .filter((t) => Number.isFinite(t) && t > now - week)
    .sort((a, b) => a - b);
  const left = Math.max(0, input.freePerWeek - inWindow.length);
  if (left > 0 || inWindow.length === 0) return { left, nextFreeAt: null };
  // The oldest one in the window frees a place when it is a week old.
  const freeing = inWindow[inWindow.length - input.freePerWeek] ?? inWindow[0];
  return { left, nextFreeAt: new Date(freeing + week).toISOString() };
}

/** Cloudinary folder root of announcement photos (+ "/<account id>"). */
export const ANNOUNCEMENT_PHOTO_FOLDER = "announcement_photos";

/** Whether an upload sits in the posting account's own folder. */
export function isAnnouncementPhotoOf(
  publicId: string,
  accountId: string,
): boolean {
  return publicId.startsWith(`${ANNOUNCEMENT_PHOTO_FOLDER}/${accountId}/`);
}
