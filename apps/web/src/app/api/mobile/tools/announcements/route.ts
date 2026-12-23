import { actorOf, shopRoute } from "@/app/api/mobile/_lib/shopRoute";
import {
  getAnnouncementsManageCore,
  postAnnouncementCore,
} from "@abonten/services/tools/announcementsCore";
import { shopEmptySchema } from "@abonten/validation/shopSchemas";
import { announcementPostSchema } from "@abonten/validation/toolsSchemas";

// GET  /api/mobile/tools/announcements   the account's updates to
//   followers: this week's allowance, followers, the list with views.
// POST /api/mobile/tools/announcements   posts one { placeId?, body,
//   photo?, link? }. The photo comes from the announcement_photo upload
//   signature (the account's own folder).
export const GET = shopRoute<Record<string, never>>()(
  "GET tools.announcements",
  shopEmptySchema,
  async (ctx) => getAnnouncementsManageCore(ctx.svc, actorOf(ctx)),
  { capability: "announcements.post" },
);
export const POST = shopRoute<Record<string, never>>()(
  "POST tools.announcements",
  announcementPostSchema,
  async (ctx) =>
    postAnnouncementCore(ctx.svc, actorOf(ctx), {
      placeId: ctx.data.placeId ?? null,
      body: ctx.data.body,
      photo: ctx.data.photo
        ? {
            publicId: ctx.data.photo.publicId,
            version: ctx.data.photo.version ?? null,
          }
        : null,
      link: ctx.data.link ?? null,
    }),
  { capability: "announcements.post" },
);
