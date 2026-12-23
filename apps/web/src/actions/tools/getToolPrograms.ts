"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { resolveShopViewer } from "@/utils/shopAction";
import { getToolProgramsCore } from "@abonten/services/tools/toolProgram";

/** Which business tools are open to the visitor. */
export const getToolPrograms = withActionLocale(
  async function getToolPrograms() {
    const viewer = await resolveShopViewer();
    return getToolProgramsCore(viewer.svc, viewer.userId);
  },
);
