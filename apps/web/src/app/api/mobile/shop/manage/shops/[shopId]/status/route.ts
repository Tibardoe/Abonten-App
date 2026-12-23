import { actorOf, shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import { setShopStatusCore } from "@abonten/services/shop/shopSellerCore";
import { shopStatusSchema } from "@abonten/validation/shopSchemas";

// POST /api/mobile/shop/manage/shops/:shopId/status { status }
// Open, pause or close the shop (closing needs no open orders).
export const POST = shopRoute<{ shopId: string }>()(
  "POST shop.manage.status",
  shopStatusSchema,
  async (ctx) => setShopStatusCore(ctx.svc, actorOf(ctx), ctx.data),
  { capability: "shop.manage" },
);
