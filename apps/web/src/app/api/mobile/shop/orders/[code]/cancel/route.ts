import { sessionOf, shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import { cancelBuyerOrderCore } from "@abonten/services/shop/shopBuyerCore";
import { shopOrderCodeSchema } from "@abonten/validation/shopSchemas";

// POST /api/mobile/shop/orders/:code/cancel
// The buyer cancels: an unpaid order at once; a paid one only before the
// seller accepts it, refunded in full.
export const POST = shopRoute<{ code: string }>()(
  "POST shop.order.cancel",
  shopOrderCodeSchema,
  async (ctx) =>
    cancelBuyerOrderCore(ctx.svc, sessionOf(ctx).userId, ctx.data.code),
);
