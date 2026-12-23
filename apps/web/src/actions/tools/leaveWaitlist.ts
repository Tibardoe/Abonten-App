"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { requireShopBuyer } from "@/utils/shopAction";
import { leaveWaitlistCore } from "@abonten/services/tools/waitlistCore";
import { waitlistEventSchema } from "@abonten/validation/toolsSchemas";

/** Leaves an event's waiting list. */
export const leaveWaitlist = withActionLocale(async function leaveWaitlist(
  raw: unknown,
) {
  const caller = await requireShopBuyer();
  if (caller.error) return caller.error;
  const input = parseDiscoveryInput(waitlistEventSchema, raw);
  if (input.error) return input.error;
  return leaveWaitlistCore(caller.svc, caller.userId, input.data);
});
