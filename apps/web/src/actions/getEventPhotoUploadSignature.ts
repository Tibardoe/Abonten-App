"use server";

import { createClient } from "@/config/supabase/server";
import { withActionLocale } from "@/i18n/withActionLocale";
import { actingFor } from "@/utils/teamActor";
import { tr } from "@abonten/services/i18n/requestLocale";
import {
  type UploadSignatureResult,
  buildCloudinaryUploadSignature,
} from "@abonten/services/uploads/cloudinaryUploadSignature";

// Authorizes a direct browser -> Cloudinary upload of an event photo
// (docs/architecture/event-photos.md) into the acting account's own folder,
// event_photos/<account id>/. The organizer's Manage page and the Field Ops
// event wizard use it; the services then accept only photos from that
// folder.
export default withActionLocale(
  async function getEventPhotoUploadSignature(): Promise<UploadSignatureResult> {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { status: 401, message: tr("userNotAuthenticated") };
    // Managing as a team: the chosen team, if the person's role covers this.
    const actor = await actingFor(user.id, "events.manage");
    if (actor.error) return actor.error;
    return buildCloudinaryUploadSignature(user.id, "event_photo", {
      folderOwnerId: actor.accountId,
    });
  },
);
