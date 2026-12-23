import { actorOf, shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import { getSellerOrderCore } from "@abonten/services/shop/shopSellerCore";
import { shopOrderCodeSchema } from "@abonten/validation/shopSchemas";

// GET /api/mobile/shop/manage/orders/:code
// One order as the seller sees it, with what happened to it.
export const GET = shopRoute<{ code: string }>()(
  "GET shop.manage.order",
  shopOrderCodeSchema,
  async (ctx) => getSellerOrderCore(ctx.svc, actorOf(ctx), ctx.data.code),
  { capability: "orders.fulfil" },
);
