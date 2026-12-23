import { sessionOf, shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import { reportShopProblemCore } from "@abonten/services/shop/shopBuyerCore";
import { shopProblemSchema } from "@abonten/validation/shopSchemas";

// POST /api/mobile/shop/orders/:code/problem { note }
// The buyer reports a problem (not received, not as described); the order's
// money is held until staff decide.
export const POST = shopRoute<{ code: string }>()(
  "POST shop.order.problem",
  shopProblemSchema,
  async (ctx) =>
    reportShopProblemCore(ctx.svc, sessionOf(ctx).userId, ctx.data),
);
