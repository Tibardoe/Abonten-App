import { actorOf, shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import { reorderProductsCore } from "@abonten/services/shop/shopSellerCore";
import { shopProductOrderSchema } from "@abonten/validation/shopSchemas";

// POST /api/mobile/shop/manage/shops/:shopId/products/order { productIds }
// The order the shop's items are shown in.
export const POST = shopRoute<{ shopId: string }>()(
  "POST shop.manage.products.order",
  shopProductOrderSchema,
  async (ctx) => reorderProductsCore(ctx.svc, actorOf(ctx), ctx.data),
  { capability: "shop.manage" },
);
