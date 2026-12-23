import { shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import { featuredShopsCore } from "@abonten/services/tools/toolPurchaseCore";
import { sponsoredSchema } from "@abonten/validation/toolsSchemas";

// GET /api/mobile/tools/featured-shops?countryCode&lat&lng&limit
// Featured shops near the reader, for the top of the Shop tab (signed out
// allowed).
export const GET = shopRoute<Record<string, never>>()(
  "GET tools.featured-shops",
  sponsoredSchema,
  async (ctx) => featuredShopsCore(ctx.svc, ctx.userId, ctx.data),
  { allowAnonymous: true },
);
