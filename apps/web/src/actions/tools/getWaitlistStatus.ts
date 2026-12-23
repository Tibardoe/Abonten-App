"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { resolveShopViewer } from "@/utils/shopAction";
import { getWaitlistStatusCore } from "@abonten/services/tools/waitlistCore";
import { waitlistEventSchema } from "@abonten/validation/toolsSchemas";

/** Whether the reader can wait for a sold-out event, and their place. */
export const getWaitlistStatus = withActionLocale(
  async function getWaitlistStatus(raw: unknown) {
    const viewer = await resolveShopViewer();
    const input = parseDiscoveryInput(waitlistEventSchema, raw);
    if (input.error) return input.error;
    return getWaitlistStatusCore(viewer.svc, viewer.userId, input.data);
  },
);
