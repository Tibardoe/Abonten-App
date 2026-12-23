"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { requireToolActor } from "@/utils/toolAction";
import { getAnnouncementsManageCore } from "@abonten/services/tools/announcementsCore";

/** The account's updates to followers: this week's allowance and the list. */
export const getAnnouncementsManage = withActionLocale(
  async function getAnnouncementsManage() {
    const caller = await requireToolActor("announcements.post");
    if (caller.error) return caller.error;
    return getAnnouncementsManageCore(caller.svc, caller.actor);
  },
);
