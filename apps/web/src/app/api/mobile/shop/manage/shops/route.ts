import { actorOf, shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import { saveShopCore } from "@abonten/services/shop/shopSellerCore";
import { shopSaveSchema } from "@abonten/validation/shopSchemas";

// POST /api/mobile/shop/manage/shops { shopId?, placeId?, name, … }
// Opens a shop (no shopId) or saves its details.
export const POST = shopRoute<Record<string, never>>()(
  "POST shop.manage.save",
  shopSaveSchema,
  async (ctx) => saveShopCore(ctx.svc, actorOf(ctx), ctx.data),
  { capability: "shop.manage" },
);
