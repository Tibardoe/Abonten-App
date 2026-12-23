import { shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import { sponsoredClickCore } from "@abonten/services/tools/announcementsCore";
import { sponsoredClickSchema } from "@abonten/validation/toolsSchemas";

// POST /api/mobile/tools/sponsored/:boostId/click   counts one opening.
export const POST = shopRoute<{ boostId: string }>()(
  "POST tools.sponsored.click",
  sponsoredClickSchema,
  async (ctx) => sponsoredClickCore(ctx.svc, ctx.data),
  { allowAnonymous: true },
);
