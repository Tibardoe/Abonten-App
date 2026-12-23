"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { resolveShopViewer } from "@/utils/shopAction";
import { getEventExtrasCore } from "@abonten/services/shop/shopBuyerCore";
import { shopEventSchema } from "@abonten/validation/shopSchemas";

/** An event's Extras: items sold for it, picked up at the event. */
export const getEventExtras = withActionLocale(async function getEventExtras(
  raw: unknown,
) {
  const viewer = await resolveShopViewer();
  const input = parseDiscoveryInput(shopEventSchema, raw);
  if (input.error) return input.error;
  return getEventExtrasCore(viewer.svc, viewer.userId, input.data.eventId);
});
