import { shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import { sponsoredAnnouncementsCore } from "@abonten/services/tools/announcementsCore";
import { sponsoredSchema } from "@abonten/validation/toolsSchemas";

// GET /api/mobile/tools/sponsored?countryCode&lat&lng&limit
// Boosted updates near the reader, for Explore and For you (signed out
// allowed). The market is the reader's own when no country is given.
export const GET = shopRoute<Record<string, never>>()(
  "GET tools.sponsored",
  sponsoredSchema,
  async (ctx) => sponsoredAnnouncementsCore(ctx.svc, ctx.userId, ctx.data),
  { allowAnonymous: true },
);
