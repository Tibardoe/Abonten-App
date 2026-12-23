"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { requireToolActor } from "@/utils/toolAction";
import { postAnnouncementCore } from "@abonten/services/tools/announcementsCore";
import { announcementPostSchema } from "@abonten/validation/toolsSchemas";

/** Posts an update to the account's (or one of its places') followers. */
export const postAnnouncement = withActionLocale(
  async function postAnnouncement(raw: unknown) {
    const caller = await requireToolActor("announcements.post");
    if (caller.error) return caller.error;
    const input = parseDiscoveryInput(announcementPostSchema, raw);
    if (input.error) return input.error;
    return postAnnouncementCore(caller.svc, caller.actor, {
      placeId: input.data.placeId ?? null,
      body: input.data.body,
      photo: input.data.photo
        ? {
            publicId: input.data.photo.publicId,
            version: input.data.photo.version ?? null,
          }
        : null,
      link: input.data.link ?? null,
    });
  },
);
