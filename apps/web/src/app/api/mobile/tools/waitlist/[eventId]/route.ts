import { sessionOf, shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import {
  getWaitlistStatusCore,
  joinWaitlistCore,
  leaveWaitlistCore,
} from "@abonten/services/tools/waitlistCore";
import { waitlistEventSchema } from "@abonten/validation/toolsSchemas";

// GET    /api/mobile/tools/waitlist/:eventId   whether the caller can wait
//   for this sold-out event, and their place (signed out allowed).
// POST   joins the waiting list.
// DELETE leaves it.
export const GET = shopRoute<{ eventId: string }>()(
  "GET tools.waitlist",
  waitlistEventSchema,
  async (ctx) => getWaitlistStatusCore(ctx.svc, ctx.userId, ctx.data),
  { allowAnonymous: true },
);
export const POST = shopRoute<{ eventId: string }>()(
  "POST tools.waitlist",
  waitlistEventSchema,
  async (ctx) => joinWaitlistCore(ctx.svc, sessionOf(ctx).userId, ctx.data),
);
export const DELETE = shopRoute<{ eventId: string }>()(
  "DELETE tools.waitlist",
  waitlistEventSchema,
  async (ctx) => leaveWaitlistCore(ctx.svc, sessionOf(ctx).userId, ctx.data),
);
