"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { requireToolActor } from "@/utils/toolAction";
import { getToolPurchaseOptionsCore } from "@abonten/services/tools/toolPurchaseCore";
import { toolOptionsSchema } from "@abonten/validation/toolsSchemas";

/** The prices for boosting an update or featuring a shop. */
export const getToolPurchaseOptions = withActionLocale(
  async function getToolPurchaseOptions(raw: unknown) {
    const caller = await requireToolActor("promotions.buy");
    if (caller.error) return caller.error;
    const input = parseDiscoveryInput(toolOptionsSchema, raw);
    if (input.error) return input.error;
    return getToolPurchaseOptionsCore(caller.svc, caller.actor, {
      kind: input.data.kind,
      subjectId: input.data.subjectId,
      platform: "web",
    });
  },
);
