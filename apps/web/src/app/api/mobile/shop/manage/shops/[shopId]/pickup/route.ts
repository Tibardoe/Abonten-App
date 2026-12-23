import { actorOf, shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import { findPickupOrdersCore } from "@abonten/services/shop/shopSellerCore";
import { shopPickupLookupSchema } from "@abonten/validation/shopSchemas";

// POST /api/mobile/shop/manage/shops/:shopId/pickup { pickupCode }
// The orders a buyer's 6-digit pickup code opens, to hand them over.
export const POST = shopRoute<{ shopId: string }>()(
  "POST shop.manage.pickup",
  shopPickupLookupSchema,
  async (ctx) => findPickupOrdersCore(ctx.svc, actorOf(ctx), ctx.data),
  { capability: "orders.fulfil" },
);
