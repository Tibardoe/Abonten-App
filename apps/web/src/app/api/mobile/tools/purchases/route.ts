import { actorOf, sessionOf, shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import {
  listToolPurchasesCore,
  startToolPurchaseCore,
} from "@abonten/services/tools/toolPurchaseCore";
import { shopEmptySchema } from "@abonten/validation/shopSchemas";
import { toolPurchaseStartSchema } from "@abonten/validation/toolsSchemas";

// GET  /api/mobile/tools/purchases   the account's boosts and featured
//   shops, newest first.
// POST /api/mobile/tools/purchases   starts paying for one { kind,
//   subjectId, tierId, paymentMethodId? | method? }. Refused on iOS
//   (digital goods, App Review 3.1.1). The answer is the attempt and the
//   provider's payment; the app confirms it through /payments/verify.
export const GET = shopRoute<Record<string, never>>()(
  "GET tools.purchases",
  shopEmptySchema,
  async (ctx) => listToolPurchasesCore(ctx.svc, actorOf(ctx)),
  { capability: "promotions.buy" },
);
export const POST = shopRoute<Record<string, never>>()(
  "POST tools.purchases",
  toolPurchaseStartSchema,
  async (ctx) =>
    startToolPurchaseCore(
      sessionOf(ctx).supabase,
      actorOf(ctx),
      ctx.email,
      { ...ctx.data, platform: ctx.platform },
      (purchaseId) =>
        `abonten://organizer/tools/purchases?purchase=${purchaseId}`,
    ),
  { capability: "promotions.buy" },
);
