import { mobileActingFor } from "@/app/api/mobile/_lib/actor";
import { getMobileAuth } from "@/app/api/mobile/_lib/authedClient";
import { apiJson, fromActionResult } from "@/app/api/mobile/_lib/response";
import { logger } from "@abonten/core/logger";
import {
  listEventPhotosForManageCore,
  saveEventPhotosCore,
} from "@abonten/services/events/eventPhotosCore";
import {
  bindLocaleFromRequest,
  tr,
} from "@abonten/services/i18n/requestLocale";
import { saveEventPhotosSchema } from "@abonten/validation/eventPhotoSchemas";

// GET /api/mobile/organizer/events/:eventId/photos
// PUT /api/mobile/organizer/events/:eventId/photos
//   { photos: [{ publicId, version, kind, width?, height? }], rightsConfirmed? }
//
// The event's photos besides the flyer (docs/architecture/event-photos.md).
// Same eventPhotosCore as the website's listEventPhotos / saveEventPhotos.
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
      await listEventPhotosForManageCore(
        auth.supabase,
        actor.accountId,
        eventId,
      ),
    );
  } catch (error) {
    logger.error("mobile GET /organizer/events/:eventId/photos failed", error);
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
    const parsed = saveEventPhotosSchema.safeParse({
      ...(body && typeof body === "object" ? body : {}),
      eventId,
    });
    if (!parsed.success) {
      return apiJson({ status: 400, message: tr("invalidRequestBody") });
    }
    return fromActionResult(
      await saveEventPhotosCore(
        auth.supabase,
        actor.accountId,
        auth.user.id,
        parsed.data,
      ),
    );
  } catch (error) {
    logger.error("mobile PUT /organizer/events/:eventId/photos failed", error);
    return apiJson({ status: 500, message: tr("somethingWentWrong") });
  }
}
