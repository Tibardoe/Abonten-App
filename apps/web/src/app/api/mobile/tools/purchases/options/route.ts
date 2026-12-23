import { actorOf, shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import { getToolPurchaseOptionsCore } from "@abonten/services/tools/toolPurchaseCore";
import { toolOptionsSchema } from "@abonten/validation/toolsSchemas";

// GET /api/mobile/tools/purchases/options?kind&subjectId
// The prices for boosting an update or featuring a shop, and whether this
// app may sell it.
export const GET = shopRoute<Record<string, never>>()(
  "GET tools.purchases.options",
  toolOptionsSchema,
  async (ctx) =>
    getToolPurchaseOptionsCore(ctx.svc, actorOf(ctx), {
      kind: ctx.data.kind,
      subjectId: ctx.data.subjectId,
      platform: ctx.platform,
    }),
  { capability: "promotions.buy" },
);
