"use client";

import { getShopPhotoUploadSignature } from "@/actions/shop/getShopPhotoUploadSignature";
import { actionUnreachable } from "@/utils/actionUnreachable";
import { uploadToCloudinary } from "@/utils/uploadToCloudinary";
import { formatFileSize } from "@abonten/core/i18n/format";
import { isImageFile } from "@abonten/core/isImageFile";
import { MAX_PLACE_PHOTO_SIZE_BYTES } from "@abonten/core/uploadLimits";
import type { ShopPhoto } from "@abonten/types/shopType";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useState } from "react";

export type ShopPhotoUploadItem = {
  id: string;
  fileName: string;
  progress: number;
  errorMessage: string | null;
};

// Shop and item photos go straight from the browser to Cloudinary, into the
// acting account's shop_photos/<account>/ folder (the signature binds it;
// saveShopCore / saveProductCore refuse a photo from anywhere else). Only
// the resulting {publicId, version} is kept: the form saves it with the
// shop or the item, so an upload nobody saves is never attached.
export function useShopPhotoUpload() {
  const t = useTranslations("shopSeller");
  const locale = useLocale();
  const [items, setItems] = useState<ShopPhotoUploadItem[]>([]);

  const patch = useCallback(
    (id: string, changes: Partial<ShopPhotoUploadItem>) => {
      setItems((prev) =>
        prev.map((item) => (item.id === id ? { ...item, ...changes } : item)),
      );
    },
    [],
  );

  const uploadOne = useCallback(
    async (id: string, file: File): Promise<ShopPhoto | null> => {
      if (!isImageFile(file)) {
        patch(id, { errorMessage: t("photo.notAnImage") });
        return null;
      }
      if (file.size > MAX_PLACE_PHOTO_SIZE_BYTES) {
        patch(id, {
          errorMessage: t("photo.tooLarge", {
            max: formatFileSize(MAX_PLACE_PHOTO_SIZE_BYTES, locale),
          }),
        });
        return null;
      }
      const signed =
        await getShopPhotoUploadSignature().catch(actionUnreachable);
      if (signed.status !== 200 || !signed.data) {
        patch(id, {
          errorMessage: signed.message || t("photo.couldNotStart"),
        });
        return null;
      }
      const {
        timestamp,
        signature,
        apiKey,
        cloudName,
        folder,
        allowedFormats,
      } = signed.data;
      try {
        const { promise } = uploadToCloudinary({
          file,
          cloudName: cloudName as string,
          apiKey: apiKey as string,
          timestamp,
          signature,
          folder,
          allowedFormats,
          resourceType: "image",
          onProgress: (percent) => patch(id, { progress: percent }),
        });
        const result = await promise;
        setItems((prev) => prev.filter((item) => item.id !== id));
        return { publicId: result.public_id, version: String(result.version) };
      } catch {
        patch(id, { errorMessage: t("photo.couldNotUpload") });
        return null;
      }
    },
    [locale, patch, t],
  );

  /**
   * Uploads up to `room` of the files, one after another, and hands each
   * finished photo to `onPhoto` as soon as it is ready.
   */
  const upload = useCallback(
    async (
      files: File[],
      room: number,
      onPhoto: (photo: ShopPhoto) => void,
    ) => {
      const chosen = files.slice(0, Math.max(room, 0));
      const seeded = chosen.map((file) => ({
        id: crypto.randomUUID(),
        fileName: file.name,
        progress: 0,
        errorMessage: null,
      }));
      setItems((prev) => [...prev, ...seeded]);
      for (const [index, file] of chosen.entries()) {
        const photo = await uploadOne(seeded[index].id, file);
        if (photo) onPhoto(photo);
      }
    },
    [uploadOne],
  );

  const dismiss = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  return {
    items,
    upload,
    dismiss,
    isUploading: items.some((item) => !item.errorMessage),
  };
}
