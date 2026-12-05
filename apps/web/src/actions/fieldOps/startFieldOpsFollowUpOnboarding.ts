"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import {
  parseFieldOpsInput,
  resolveFieldOpsCaller,
} from "@/utils/fieldOpsAction";
import { startFollowUpOnboardingCore } from "@abonten/services/fieldOps/member/onboardingCore";
import type { FieldOpsOnboarding } from "@abonten/types/fieldOps";
import { fieldOpsFollowUpStartSchema } from "@abonten/validation/fieldOpsSchemas";

/**
 * Opens an event onboarding for the owner of one of the member's
 * onboardings, under the code they already entered (no new code). Same
 * service as POST /api/mobile/field-ops/onboardings/[id]/follow-up.
 */
export const startFieldOpsFollowUpOnboarding = withActionLocale(
  async function startFieldOpsFollowUpOnboarding(input: unknown): Promise<{
    status: number;
    message?: string;
    data?: FieldOpsOnboarding;
  }> {
    const caller = await resolveFieldOpsCaller();
    if (caller.error) return caller.error;
    const { userId, svc } = caller;
    const parsed = parseFieldOpsInput(fieldOpsFollowUpStartSchema, input);
    if (parsed.error) return parsed.error;
    return startFollowUpOnboardingCore(svc, userId, parsed.data);
  },
);
