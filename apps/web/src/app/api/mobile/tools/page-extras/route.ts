import { shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import { getPageExtrasCore } from "@abonten/services/tools/pageExtrasCore";
import { pageOwnerSchema } from "@abonten/validation/toolsSchemas";

// GET /api/mobile/tools/page-extras?ownerKind&ownerId
// A profile's, a place's or an event's links and common questions (signed
// out allowed).
export const GET = shopRoute<Record<string, never>>()(
  "GET tools.page-extras",
  pageOwnerSchema,
  async (ctx) => getPageExtrasCore(ctx.svc, ctx.userId, ctx.data),
  { allowAnonymous: true },
);
