"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { requireToolActor } from "@/utils/toolAction";
import { getWaitlistOrganizerCore } from "@abonten/services/tools/waitlistCore";
import { waitlistEventSchema } from "@abonten/validation/toolsSchemas";

/** How many wait for one of the account's events, and when tickets came back. */
export const getWaitlistOrganizer = withActionLocale(
  async function getWaitlistOrganizer(raw: unknown) {
    const caller = await requireToolActor(["events.manage", "attendees.view"]);
    if (caller.error) return caller.error;
    const input = parseDiscoveryInput(waitlistEventSchema, raw);
    if (input.error) return input.error;
    return getWaitlistOrganizerCore(caller.svc, caller.actor, input.data);
  },
);
