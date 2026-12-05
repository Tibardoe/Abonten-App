"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import {
  parseFieldOpsInput,
  resolveFieldOpsCaller,
} from "@/utils/fieldOpsAction";
import {
  type OnboardedEventPhotos,
  saveOnboardedEventPhotosCore,
} from "@abonten/services/fieldOps/member/eventPhotosMemberCore";
import { fieldOpsEventPhotosSaveSchema } from "@abonten/validation/fieldOpsSchemas";

/**
 * The member saves the photos of an event they listed (the organiser's own
 * stay). Same service as PUT /api/mobile/field-ops/onboardings/[id]/photos.
 */
export const saveFieldOpsEventPhotos = withActionLocale(
  async function saveFieldOpsEventPhotos(input: unknown): Promise<{
    status: number;
    message?: string;
    data?: OnboardedEventPhotos;
  }> {
    const caller = await resolveFieldOpsCaller();
    if (caller.error) return caller.error;
    const parsed = parseFieldOpsInput(fieldOpsEventPhotosSaveSchema, input);
    if (parsed.error) return parsed.error;
    return saveOnboardedEventPhotosCore(caller.svc, caller.userId, parsed.data);
  },
);
