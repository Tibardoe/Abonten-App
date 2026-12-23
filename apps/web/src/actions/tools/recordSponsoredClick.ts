"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { resolveShopViewer } from "@/utils/shopAction";
import { sponsoredClickCore } from "@abonten/services/tools/announcementsCore";
import { sponsoredClickSchema } from "@abonten/validation/toolsSchemas";

/** Counts one opening of a Sponsored card. */
export const recordSponsoredClick = withActionLocale(
  async function recordSponsoredClick(raw: unknown) {
    const viewer = await resolveShopViewer();
    const input = parseDiscoveryInput(sponsoredClickSchema, raw);
    if (input.error) return input.error;
    return sponsoredClickCore(viewer.svc, input.data);
  },
);
