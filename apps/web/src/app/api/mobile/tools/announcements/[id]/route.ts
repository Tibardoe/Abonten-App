import { actorOf, shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import { deleteAnnouncementCore } from "@abonten/services/tools/announcementsCore";
import { announcementIdSchema } from "@abonten/validation/toolsSchemas";

// DELETE /api/mobile/tools/announcements/:id   takes an update down.
export const DELETE = shopRoute<{ id: string }>()(
  "DELETE tools.announcements",
  announcementIdSchema,
  async (ctx) => deleteAnnouncementCore(ctx.svc, actorOf(ctx), ctx.data),
  { capability: "announcements.post" },
);
