import { actorOf, shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import { TEAM_CAPABILITIES } from "@abonten/core/teams/roles";
import { toolsOverviewCore } from "@abonten/services/tools/toolsOverviewCore";
import { shopEmptySchema } from "@abonten/validation/shopSchemas";

// GET /api/mobile/tools
// The Tools hub for the account acting ("Managing as", x-abonten-team):
// every tool its role can use, with its state and a count where one helps.
// Any role opens the hub; the cards are filtered by role in the service.
export const GET = shopRoute<Record<string, never>>()(
  "GET tools.overview",
  shopEmptySchema,
  async (ctx) => {
    const actor = actorOf(ctx);
    return toolsOverviewCore(ctx.svc, actor);
  },
  { capability: TEAM_CAPABILITIES },
);
