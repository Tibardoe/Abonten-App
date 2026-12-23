import { actorOf, shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import { getWaitlistOrganizerCore } from "@abonten/services/tools/waitlistCore";
import { waitlistEventSchema } from "@abonten/validation/toolsSchemas";

// GET /api/mobile/tools/waitlists/:eventId
// How many wait for one of the account's events, and when tickets came back.
export const GET = shopRoute<{ eventId: string }>()(
  "GET tools.waitlists.event",
  waitlistEventSchema,
  async (ctx) => getWaitlistOrganizerCore(ctx.svc, actorOf(ctx), ctx.data),
  { capability: ["events.manage", "attendees.view"] },
);
