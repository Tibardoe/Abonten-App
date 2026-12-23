import { actorOf, shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import { getSellerShopCore } from "@abonten/services/shop/shopSellerCore";
import { shopIdSchema } from "@abonten/validation/shopSchemas";

// GET /api/mobile/shop/manage/shops/:shopId
// One of the acting account's shops, as its manage screen shows it.
export const GET = shopRoute<{ shopId: string }>()(
  "GET shop.manage.shop",
  shopIdSchema,
  async (ctx) => getSellerShopCore(ctx.svc, actorOf(ctx), ctx.data.shopId),
  { capability: ["shop.manage", "orders.fulfil"] },
);
