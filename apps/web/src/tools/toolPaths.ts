import { placePath, profilePath } from "@abonten/core/seo/paths";
import type { AnnouncementView } from "@abonten/types/toolsType";

// Where the business tools' screens and the things they point at live on
// the website.

export const TOOLS_PATH = "/tools";
export const TOOLS_ANNOUNCEMENTS_PATH = "/tools/announcements";
export const TOOLS_PURCHASES_PATH = "/tools/purchases";
export const TOOLS_PAGE_PATH = "/tools/page";
export const TOOLS_WAITLISTS_PATH = "/tools/waitlists";

export function waitlistPath(eventId: string): string {
  return `${TOOLS_WAITLISTS_PATH}/${eventId}`;
}

/** The page of whoever posted an update: their place, or their profile. */
export function publisherPath(update: AnnouncementView): string | null {
  if (update.placeId && update.publisherPlaceSlug) {
    return placePath(update.publisherPlaceSlug);
  }
  if (update.publisherUsername) return profilePath(update.publisherUsername);
  return null;
}

/** Where opening an update goes: its link, else the publisher's page. */
export function updateTargetPath(update: AnnouncementView): string | null {
  return update.link?.path ?? publisherPath(update);
}
