import { shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import { listUpdatesCore } from "@abonten/services/tools/announcementsCore";
import { updatesListSchema } from "@abonten/validation/toolsSchemas";

// GET /api/mobile/tools/updates?accountId|placeId
// The Updates on a profile or a place (signed out allowed).
export const GET = shopRoute<Record<string, never>>()(
  "GET tools.updates",
  updatesListSchema,
  async (ctx) => listUpdatesCore(ctx.svc, ctx.userId, ctx.data),
  { allowAnonymous: true },
);
