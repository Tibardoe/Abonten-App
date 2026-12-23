import { actorOf, shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import { sellerOrderActionCore } from "@abonten/services/shop/shopSellerCore";
import { shopSellerActionSchema } from "@abonten/validation/shopSchemas";

// POST /api/mobile/shop/manage/orders/:code/action
//   { action, reason?, note?, pickupCode? }
// Accept, ready, on the way, complete (pickup: with the buyer's code),
// decline or cancel; a cancelled paid order is refunded in full.
export const POST = shopRoute<{ code: string }>()(
  "POST shop.manage.order.action",
  shopSellerActionSchema,
  async (ctx) => sellerOrderActionCore(ctx.svc, actorOf(ctx), ctx.data),
  { capability: "orders.fulfil" },
);
