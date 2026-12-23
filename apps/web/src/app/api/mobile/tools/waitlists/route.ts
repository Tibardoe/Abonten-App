import { actorOf, shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import { listWaitlistsOrganizerCore } from "@abonten/services/tools/waitlistCore";
import { shopEmptySchema } from "@abonten/validation/shopSchemas";

// GET /api/mobile/tools/waitlists
// The acting account's upcoming events with how many people wait for each.
export const GET = shopRoute<Record<string, never>>()(
  "GET tools.waitlists",
  shopEmptySchema,
  async (ctx) => listWaitlistsOrganizerCore(ctx.svc, actorOf(ctx)),
  { capability: ["events.manage", "attendees.view"] },
);
