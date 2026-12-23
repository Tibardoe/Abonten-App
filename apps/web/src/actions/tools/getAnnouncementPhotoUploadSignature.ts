"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { requireToolActor } from "@/utils/toolAction";
import {
  type UploadSignatureResult,
  buildCloudinaryUploadSignature,
} from "@abonten/services/uploads/cloudinaryUploadSignature";

/**
 * Authorizes a direct browser -> Cloudinary upload of an update's photo
 * into the acting account's `announcement_photos/<account>/` folder.
 * postAnnouncementCore accepts only photos from that folder
 * (isAnnouncementPhotoOf).
 */
export const getAnnouncementPhotoUploadSignature = withActionLocale(
  async function getAnnouncementPhotoUploadSignature(): Promise<UploadSignatureResult> {
    const caller = await requireToolActor("announcements.post");
    if (caller.error) return caller.error;
    return buildCloudinaryUploadSignature(
      caller.actor.personId,
      "announcement_photo",
      { folderOwnerId: caller.actor.accountId },
    );
  },
);
