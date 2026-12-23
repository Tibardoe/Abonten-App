"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseDiscoveryInput } from "@/utils/discoveryAction";
import { resolveShopViewer } from "@/utils/shopAction";
import { listUpdatesCore } from "@abonten/services/tools/announcementsCore";
import { updatesListSchema } from "@abonten/validation/toolsSchemas";

/** The Updates on a profile or a place page (works signed out). */
export const listUpdates = withActionLocale(async function listUpdates(
  raw: unknown,
) {
  const viewer = await resolveShopViewer();
  const input = parseDiscoveryInput(updatesListSchema, raw);
  if (input.error) return input.error;
  return listUpdatesCore(viewer.svc, viewer.userId, input.data);
});
