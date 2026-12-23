"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { resolveShopViewer } from "@/utils/shopAction";
import { sponsoredAnnouncementsCore } from "@abonten/services/tools/announcementsCore";
import { sponsoredSchema } from "@abonten/validation/toolsSchemas";

/** Boosted updates near the reader, for Explore and For you. */
export const getSponsoredAnnouncements = withActionLocale(
  async function getSponsoredAnnouncements(raw: unknown) {
    const viewer = await resolveShopViewer();
    const input = parseDiscoveryInput(sponsoredSchema, raw ?? {});
    if (input.error) return input.error;
    return sponsoredAnnouncementsCore(viewer.svc, viewer.userId, input.data);
  },
);
