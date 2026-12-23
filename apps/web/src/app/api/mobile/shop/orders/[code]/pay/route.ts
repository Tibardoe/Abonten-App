import { sessionOf, shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import { payShopOrderCore } from "@abonten/services/shop/shopBuyerCore";
import { shopPayOrderSchema } from "@abonten/validation/shopSchemas";

// POST /api/mobile/shop/orders/:code/pay { paymentMethodId? | method? }
// Pays an order still waiting for payment (its stock is held until then).
export const POST = shopRoute<{ code: string }>()(
  "POST shop.order.pay",
  shopPayOrderSchema,
  async (ctx) => {
    const { supabase, userId } = sessionOf(ctx);
    return payShopOrderCore(
      supabase,
      userId,
      ctx.email,
      { ...ctx.data, platform: ctx.platform },
      (code) => `abonten://orders/${code}`,
    );
  },
);
