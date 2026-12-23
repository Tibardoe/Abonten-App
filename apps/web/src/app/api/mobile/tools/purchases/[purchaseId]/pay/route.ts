import { actorOf, sessionOf, shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import { payToolPurchaseCore } from "@abonten/services/tools/toolPurchaseCore";
import { toolPurchasePaySchema } from "@abonten/validation/toolsSchemas";

// POST /api/mobile/tools/purchases/:purchaseId/pay
// Pays a boost or a featured shop still waiting for payment
// { paymentMethodId? | method? }.
export const POST = shopRoute<{ purchaseId: string }>()(
  "POST tools.purchases.pay",
  toolPurchasePaySchema,
  async (ctx) =>
    payToolPurchaseCore(
      sessionOf(ctx).supabase,
      actorOf(ctx),
      ctx.email,
      { ...ctx.data, platform: ctx.platform },
      (purchaseId) =>
        `abonten://organizer/tools/purchases?purchase=${purchaseId}`,
    ),
  { capability: "promotions.buy" },
);
