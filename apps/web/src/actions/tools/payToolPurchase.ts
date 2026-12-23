"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { requireToolActor, toolPurchaseReturnUrl } from "@/utils/toolAction";
import { payToolPurchaseCore } from "@abonten/services/tools/toolPurchaseCore";
import { toolPurchasePaySchema } from "@abonten/validation/toolsSchemas";

/** Pays a boost or a featured shop still waiting for payment. */
export const payToolPurchase = withActionLocale(async function payToolPurchase(
  raw: unknown,
) {
  const caller = await requireToolActor("promotions.buy");
  if (caller.error) return caller.error;
  const input = parseDiscoveryInput(toolPurchasePaySchema, raw);
  if (input.error) return input.error;
  return payToolPurchaseCore(
    caller.supabase,
    caller.actor,
    caller.email,
    { ...input.data, platform: "web" },
    toolPurchaseReturnUrl,
  );
});
