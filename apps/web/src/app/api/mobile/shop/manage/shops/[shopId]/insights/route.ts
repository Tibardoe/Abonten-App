import { actorOf, shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import { shopInsightsCore } from "@abonten/services/shop/shopSellerCore";
import { shopInsightsSchema } from "@abonten/validation/shopSchemas";

// GET /api/mobile/shop/manage/shops/:shopId/insights?days
// Sales, orders and best sellers over the last days (per currency).
export const GET = shopRoute<{ shopId: string }>()(
  "GET shop.manage.insights",
  shopInsightsSchema,
  async (ctx) => shopInsightsCore(ctx.svc, actorOf(ctx), ctx.data),
  { capability: "shop.manage" },
);
