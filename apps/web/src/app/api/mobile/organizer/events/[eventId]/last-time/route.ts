import { mobileActingFor } from "@/app/api/mobile/_lib/actor";
import { getMobileAuth } from "@/app/api/mobile/_lib/authedClient";
import { apiJson, fromActionResult } from "@/app/api/mobile/_lib/response";
import { logger } from "@abonten/core/logger";
import {
  previousEditionOptionsCore,
  setPreviousEditionCore,
} from "@abonten/services/events/eventEditionsCore";
import {
  bindLocaleFromRequest,
  tr,
} from "@abonten/services/i18n/requestLocale";
import { setPreviousEditionSchema } from "@abonten/validation/eventEditionSchemas";

// GET /api/mobile/organizer/events/:eventId/last-time
// PUT /api/mobile/organizer/events/:eventId/last-time { previousEventId | null }
//
// "Last time": the event's previous edition, one of the organizer's
// earlier events (docs/architecture/event-videos-and-last-time.md). Same
// eventEditionsCore as the website's getPreviousEditionOptions /
// setPreviousEdition.
export async function GET(
  req: Request,
  { params }: { params: Promise<{ eventId: string }> },
) {
  bindLocaleFromRequest(req);
  const auth = await getMobileAuth(req);
  if (auth.response) return auth.response;
  const actor = await mobileActingFor(req, auth.user.id, "events.manage");
  if (actor.error) return apiJson(actor.error);
  try {
    const { eventId } = await params;
    return fromActionResult(
      await previousEditionOptionsCore(auth.supabase, actor.accountId, eventId),
    );
  } catch (error) {
    logger.error(
      "mobile GET /organizer/events/:eventId/last-time failed",
      error,
    );
    return apiJson({ status: 500, message: tr("somethingWentWrong") });
  }
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ eventId: string }> },
) {
  bindLocaleFromRequest(req);
  const auth = await getMobileAuth(req);
  if (auth.response) return auth.response;
  // Managing as a team: the named team, if the person's role covers this.
  const actor = await mobileActingFor(req, auth.user.id, "events.manage");
  if (actor.error) return apiJson(actor.error);
  try {
    const { eventId } = await params;
    const body = await req.json().catch(() => null);
    const parsed = setPreviousEditionSchema.safeParse({
      ...(body && typeof body === "object" ? body : {}),
      eventId,
    });
    if (!parsed.success) {
      return apiJson({ status: 400, message: tr("invalidRequestBody") });
    }
    return fromActionResult(
      await setPreviousEditionCore(auth.supabase, actor.accountId, parsed.data),
    );
  } catch (error) {
    logger.error(
      "mobile PUT /organizer/events/:eventId/last-time failed",
      error,
    );
    return apiJson({ status: 500, message: tr("somethingWentWrong") });
  }
}
