import { sessionOf, shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import {
  listBuyerOrdersCore,
  placeShopOrderCore,
} from "@abonten/services/shop/shopBuyerCore";
import {
  shopBuyerOrderListSchema,
  shopCheckoutSchema,
} from "@abonten/validation/shopSchemas";

// GET  /api/mobile/shop/orders?cursor   the buyer's orders, newest first.
// POST /api/mobile/shop/orders           places an order and starts its
//   payment { shopId, lines, fulfilment, delivery?, buyerNote?,
//   paymentMethodId? | method? }. The answer is the attempt and the
//   provider's payment, like /checkout/attempt; the app confirms it through
//   /payments/verify. The provider's callback is a deep link to the order.
export const GET = shopRoute<Record<string, never>>()(
  "GET shop.orders.list",
  shopBuyerOrderListSchema,
  async (ctx) => listBuyerOrdersCore(ctx.svc, sessionOf(ctx).userId, ctx.data),
);
export const POST = shopRoute<Record<string, never>>()(
  "POST shop.orders.place",
  shopCheckoutSchema,
  async (ctx) => {
    const { supabase, userId } = sessionOf(ctx);
    return placeShopOrderCore(
      supabase,
      userId,
      ctx.email,
      { ...ctx.data, platform: ctx.platform },
      (code) => `abonten://orders/${code}`,
    );
  },
);
