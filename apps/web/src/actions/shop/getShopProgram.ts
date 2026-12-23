"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { resolveShopViewer } from "@/utils/shopAction";
import { getShopProgramCore } from "@abonten/services/shop/shopProgram";

/** The Shop programme as it applies to the visitor. */
export const getShopProgram = withActionLocale(async function getShopProgram() {
  const viewer = await resolveShopViewer();
  return getShopProgramCore(viewer.svc, viewer.userId);
});
