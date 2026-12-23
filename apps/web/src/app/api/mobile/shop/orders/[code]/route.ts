import { sessionOf, shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import { getBuyerOrderCore } from "@abonten/services/shop/shopBuyerCore";
import { shopOrderCodeSchema } from "@abonten/validation/shopSchemas";

// GET /api/mobile/shop/orders/:code
// One of the buyer's orders: status, items, the pickup code once it can be
// used, what they can still do.
export const GET = shopRoute<{ code: string }>()(
  "GET shop.order",
  shopOrderCodeSchema,
  async (ctx) =>
    getBuyerOrderCore(ctx.svc, sessionOf(ctx).userId, ctx.data.code),
);
