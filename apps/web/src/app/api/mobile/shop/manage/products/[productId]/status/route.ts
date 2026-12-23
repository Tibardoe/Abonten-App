import { actorOf, shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import { setProductStatusCore } from "@abonten/services/shop/shopSellerCore";
import { shopProductStatusSchema } from "@abonten/validation/shopSchemas";

// POST /api/mobile/shop/manage/products/:productId/status { status }
// Show, hide or archive an item.
export const POST = shopRoute<{ productId: string }>()(
  "POST shop.manage.product.status",
  shopProductStatusSchema,
  async (ctx) => setProductStatusCore(ctx.svc, actorOf(ctx), ctx.data),
  { capability: "shop.manage" },
);
