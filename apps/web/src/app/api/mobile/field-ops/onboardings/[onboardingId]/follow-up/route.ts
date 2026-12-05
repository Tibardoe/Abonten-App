import {
  fieldOpsRoute,
  routeParams,
} from "@/app/api/mobile/field-ops/_lib/handler";
import { startFollowUpOnboardingCore } from "@abonten/services/fieldOps/member/onboardingCore";
import { bindLocaleFromRequest } from "@abonten/services/i18n/requestLocale";
import { fieldOpsFollowUpStartSchema } from "@abonten/validation/fieldOpsSchemas";

// POST /api/mobile/field-ops/onboardings/:onboardingId/follow-up
// { campaignId, clientRequestId? }: another event for this onboarding's
// owner, under the code they already entered. Same service as
// startFieldOpsFollowUpOnboarding.
export async function POST(
  req: Request,
  { params }: { params: Promise<{ onboardingId: string }> },
) {
  bindLocaleFromRequest(req);
  const { onboardingId } = await routeParams(params);
  return fieldOpsRoute(
    req,
    {
      schema: fieldOpsFollowUpStartSchema,
      params: { fromOnboardingId: onboardingId },
      label: "POST /field-ops/onboardings/[onboardingId]/follow-up",
    },
    (svc, userId, data) => startFollowUpOnboardingCore(svc, userId, data),
  );
}
