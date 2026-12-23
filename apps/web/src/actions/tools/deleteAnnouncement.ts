"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { requireToolActor } from "@/utils/toolAction";
import { deleteAnnouncementCore } from "@abonten/services/tools/announcementsCore";
import { announcementIdSchema } from "@abonten/validation/toolsSchemas";

/** Takes an update down (it stops showing; followers were already told). */
export const deleteAnnouncement = withActionLocale(
  async function deleteAnnouncement(raw: unknown) {
    const caller = await requireToolActor("announcements.post");
    if (caller.error) return caller.error;
    const input = parseDiscoveryInput(announcementIdSchema, raw);
    if (input.error) return input.error;
    return deleteAnnouncementCore(caller.svc, caller.actor, input.data);
  },
);
