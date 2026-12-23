import { shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import { getShopProgramCore } from "@abonten/services/shop/shopProgram";
import { shopEmptySchema } from "@abonten/validation/shopSchemas";

// GET /api/mobile/shop/program
// The Shop programme as it applies to the caller (signed out allowed): on or
// off, selling, delivery, the limits. Screens hide the Shop when it is off.
export const GET = shopRoute<Record<string, never>>()(
  "GET shop.program",
  shopEmptySchema,
  async ({ svc, userId }) => getShopProgramCore(svc, userId),
  { allowAnonymous: true },
);
