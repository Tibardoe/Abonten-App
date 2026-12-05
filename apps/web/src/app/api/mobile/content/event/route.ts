import { discoveryRoute } from "@/app/api/mobile/_lib/discoveryRoute";
import { listEventPostsCore } from "@abonten/services/content/contentPostCore";
import { bindLocaleFromRequest } from "@abonten/services/i18n/requestLocale";
import { eventPostsRequestSchema } from "@abonten/validation/contentSchemas";

// GET /api/mobile/content/event?eventId= — the Spotlights linked to one
// event (docs/architecture/event-videos-and-last-time.md). Same service as
// the website's listEventContent.
export async function GET(req: Request) {
  bindLocaleFromRequest(req);
  return discoveryRoute(
    req,
    {
      schema: eventPostsRequestSchema,
      label: "GET /content/event",
      allowAnonymous: true,
    },
    ({ svc, userId, data }) => listEventPostsCore(svc, userId, data),
  );
}
