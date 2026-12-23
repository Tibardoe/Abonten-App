import { actorOf, shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import { listSellerOrdersCore } from "@abonten/services/shop/shopSellerCore";
import { shopOrderListSchema } from "@abonten/validation/shopSchemas";

// GET /api/mobile/shop/manage/orders?shopId&view&cursor
// The acting account's paid orders: open (oldest first), done or all.
export const GET = shopRoute<Record<string, never>>()(
  "GET shop.manage.orders",
  shopOrderListSchema,
  async (ctx) => listSellerOrdersCore(ctx.svc, actorOf(ctx), ctx.data),
  { capability: "orders.fulfil" },
);
