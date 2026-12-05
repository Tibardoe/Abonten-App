"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import {
  parseFieldOpsInput,
  resolveFieldOpsCaller,
} from "@/utils/fieldOpsAction";
import {
  type OnboardedEventPhotos,
  listOnboardedEventPhotosCore,
} from "@abonten/services/fieldOps/member/eventPhotosMemberCore";
import { fieldOpsOnboardingRefSchema } from "@abonten/validation/fieldOpsSchemas";

/**
 * The photos of an event the member listed, and which ones they added.
 * Same service as GET /api/mobile/field-ops/onboardings/[id]/photos.
 */
export const listFieldOpsEventPhotos = withActionLocale(
  async function listFieldOpsEventPhotos(input: unknown): Promise<{
    status: number;
    message?: string;
    data?: OnboardedEventPhotos;
  }> {
    const caller = await resolveFieldOpsCaller();
    if (caller.error) return caller.error;
    const parsed = parseFieldOpsInput(fieldOpsOnboardingRefSchema, input);
    if (parsed.error) return parsed.error;
    return listOnboardedEventPhotosCore(caller.svc, caller.userId, parsed.data);
  },
);
