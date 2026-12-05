import {
  fieldOpsRoute,
  routeParams,
} from "@/app/api/mobile/field-ops/_lib/handler";
import {
  listOnboardedEventPhotosCore,
  saveOnboardedEventPhotosCore,
} from "@abonten/services/fieldOps/member/eventPhotosMemberCore";
import { bindLocaleFromRequest } from "@abonten/services/i18n/requestLocale";
import {
  fieldOpsEventPhotosSaveSchema,
  fieldOpsOnboardingRefSchema,
} from "@abonten/validation/fieldOpsSchemas";

// GET /api/mobile/field-ops/onboardings/:onboardingId/photos?campaignId=
// PUT /api/mobile/field-ops/onboardings/:onboardingId/photos
//   { campaignId, photos: [{ publicId, version, kind }], rightsConfirmed? }
// The photos of an event the member listed (docs/architecture/
// event-photos.md). Same services as listFieldOpsEventPhotos /
// saveFieldOpsEventPhotos.
export async function GET(
  req: Request,
  { params }: { params: Promise<{ onboardingId: string }> },
) {
  bindLocaleFromRequest(req);
  const { onboardingId } = await routeParams(params);
  return fieldOpsRoute(
    req,
    {
      schema: fieldOpsOnboardingRefSchema,
      params: { onboardingId },
      label: "GET /field-ops/onboardings/[onboardingId]/photos",
    },
    (svc, userId, data) => listOnboardedEventPhotosCore(svc, userId, data),
  );
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ onboardingId: string }> },
) {
  bindLocaleFromRequest(req);
  const { onboardingId } = await routeParams(params);
  return fieldOpsRoute(
    req,
    {
      schema: fieldOpsEventPhotosSaveSchema,
      params: { onboardingId },
      label: "PUT /field-ops/onboardings/[onboardingId]/photos",
    },
    (svc, userId, data) => saveOnboardedEventPhotosCore(svc, userId, data),
  );
}
