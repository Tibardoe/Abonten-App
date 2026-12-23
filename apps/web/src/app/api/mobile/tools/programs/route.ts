import { shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import { getToolProgramsCore } from "@abonten/services/tools/toolProgram";
import { shopEmptySchema } from "@abonten/validation/shopSchemas";

// GET /api/mobile/tools/programs
// Which business tools are open to the caller (signed out allowed).
export const GET = shopRoute<Record<string, never>>()(
  "GET tools.programs",
  shopEmptySchema,
  async (ctx) => getToolProgramsCore(ctx.svc, ctx.userId),
  { allowAnonymous: true },
);
