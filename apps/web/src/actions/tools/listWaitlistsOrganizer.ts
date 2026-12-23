"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { requireToolActor } from "@/utils/toolAction";
import { listWaitlistsOrganizerCore } from "@abonten/services/tools/waitlistCore";

/** The account's upcoming events with how many people wait for each. */
export const listWaitlistsOrganizer = withActionLocale(
  async function listWaitlistsOrganizer() {
    const caller = await requireToolActor(["events.manage", "attendees.view"]);
    if (caller.error) return caller.error;
    return listWaitlistsOrganizerCore(caller.svc, caller.actor);
  },
);
