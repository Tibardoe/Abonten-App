"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { resolveShopViewer } from "@/utils/shopAction";
import { featuredShopsCore } from "@abonten/services/tools/toolPurchaseCore";
import { sponsoredSchema } from "@abonten/validation/toolsSchemas";

/** Featured shops near the reader, for the top of Shop. */
export const getFeaturedShops = withActionLocale(
  async function getFeaturedShops(raw: unknown) {
    const viewer = await resolveShopViewer();
    const input = parseDiscoveryInput(sponsoredSchema, raw ?? {});
    if (input.error) return input.error;
    return featuredShopsCore(viewer.svc, viewer.userId, input.data);
  },
);
