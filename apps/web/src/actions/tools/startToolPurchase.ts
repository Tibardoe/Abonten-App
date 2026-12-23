"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { requireToolActor, toolPurchaseReturnUrl } from "@/utils/toolAction";
import { startToolPurchaseCore } from "@abonten/services/tools/toolPurchaseCore";
import { toolPurchaseStartSchema } from "@abonten/validation/toolsSchemas";

/** Starts paying for a boost or a featured shop. The provider returns to
 * /tools/purchases, which verifies the payment (verifyPaystackPayment). */
export const startToolPurchase = withActionLocale(
  async function startToolPurchase(raw: unknown) {
    const caller = await requireToolActor("promotions.buy");
    if (caller.error) return caller.error;
    const input = parseDiscoveryInput(toolPurchaseStartSchema, raw);
    if (input.error) return input.error;
    return startToolPurchaseCore(
      caller.supabase,
      caller.actor,
      caller.email,
      { ...input.data, platform: "web" },
      toolPurchaseReturnUrl,
    );
  },
);
