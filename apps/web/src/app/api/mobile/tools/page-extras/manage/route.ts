import { actorOf, shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import {
  PAGE_EXTRAS_CAPABILITY,
  getPageExtrasManageCore,
  savePageExtrasCore,
} from "@abonten/services/tools/pageExtrasCore";
import {
  pageExtrasSaveSchema,
  pageOwnerSchema,
} from "@abonten/validation/toolsSchemas";

// GET /api/mobile/tools/page-extras/manage?ownerKind&ownerId   the links
//   and questions for the person editing them.
// PUT saves them { ownerKind, ownerId, links?, faqs? }.
// The capability follows the owner: team.profile for the account,
// places.manage for a place, events.manage for an event.
export const GET = shopRoute<Record<string, never>>()(
  "GET tools.page-extras.manage",
  pageOwnerSchema,
  async (ctx) => getPageExtrasManageCore(ctx.svc, actorOf(ctx), ctx.data),
  { capability: (data) => PAGE_EXTRAS_CAPABILITY[data.ownerKind] },
);
export const PUT = shopRoute<Record<string, never>>()(
  "PUT tools.page-extras.manage",
  pageExtrasSaveSchema,
  async (ctx) => savePageExtrasCore(ctx.svc, actorOf(ctx), ctx.data),
  { capability: (data) => PAGE_EXTRAS_CAPABILITY[data.ownerKind] },
);
