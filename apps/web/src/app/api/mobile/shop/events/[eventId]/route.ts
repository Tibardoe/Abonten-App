import { shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import { getEventExtrasCore } from "@abonten/services/shop/shopBuyerCore";
import { shopEventSchema } from "@abonten/validation/shopSchemas";

// GET /api/mobile/shop/events/:eventId
// The event's Extras: items its organizer (or the venue) sells for it,
// picked up at the event (signed out allowed).
export const GET = shopRoute<{ eventId: string }>()(
  "GET shop.event",
  shopEventSchema,
  async ({ svc, userId, data }) =>
    getEventExtrasCore(svc, userId, data.eventId),
  { allowAnonymous: true },
);
