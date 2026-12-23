import { actorOf, shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import { getSellerHomeCore } from "@abonten/services/shop/shopSellerCore";
import { shopEmptySchema } from "@abonten/validation/shopSchemas";

// GET /api/mobile/shop/manage
// The seller's Shop home for the account acting ("Managing as"): its shops,
// the places that could have one, whether it can open its own.
export const GET = shopRoute<Record<string, never>>()(
  "GET shop.manage.home",
  shopEmptySchema,
  async (ctx) => getSellerHomeCore(ctx.svc, actorOf(ctx)),
  { capability: ["shop.manage", "orders.fulfil"] },
);
