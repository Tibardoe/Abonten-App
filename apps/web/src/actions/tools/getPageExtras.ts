"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { resolveShopViewer } from "@/utils/shopAction";
import { getPageExtrasCore } from "@abonten/services/tools/pageExtrasCore";
import { pageOwnerSchema } from "@abonten/validation/toolsSchemas";

/** A page's links and common questions (works signed out). */
export const getPageExtras = withActionLocale(async function getPageExtras(
  raw: unknown,
) {
  const viewer = await resolveShopViewer();
  const input = parseDiscoveryInput(pageOwnerSchema, raw);
  if (input.error) return input.error;
  return getPageExtrasCore(viewer.svc, viewer.userId, input.data);
});
