"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { requireShopBuyer } from "@/utils/shopAction";
import { joinWaitlistCore } from "@abonten/services/tools/waitlistCore";
import { waitlistEventSchema } from "@abonten/validation/toolsSchemas";

/** Joins a sold-out event's waiting list. */
export const joinWaitlist = withActionLocale(async function joinWaitlist(
  raw: unknown,
) {
  const caller = await requireShopBuyer();
  if (caller.error) return caller.error;
  const input = parseDiscoveryInput(waitlistEventSchema, raw);
  if (input.error) return input.error;
  return joinWaitlistCore(caller.svc, caller.userId, input.data);
});
