"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { requireShopSeller } from "@/utils/shopAction";
import {
  type UploadSignatureResult,
  buildCloudinaryUploadSignature,
} from "@abonten/services/uploads/cloudinaryUploadSignature";

/**
 * Authorizes a direct browser -> Cloudinary upload of a shop or item photo
 * into the acting account's `shop_photos/<account>/` folder (the team's when
 * managing as one). saveShopCore / saveProductCore accept only photos from
 * that folder (isShopPhotoOf), so a signature can't be used to attach
 * someone else's image.
 */
export const getShopPhotoUploadSignature = withActionLocale(
  async function getShopPhotoUploadSignature(): Promise<UploadSignatureResult> {
    const seller = await requireShopSeller("shop.manage");
    if (seller.error) {
      return {
        status: seller.error.status === 401 ? 401 : 403,
        message: seller.error.message,
      };
    }
    return buildCloudinaryUploadSignature(seller.actor.personId, "shop_photo", {
      folderOwnerId: seller.actor.accountId,
    });
  },
);
