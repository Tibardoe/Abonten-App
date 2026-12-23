"use client";

import { getAnnouncementPhotoUploadSignature } from "@/actions/tools/getAnnouncementPhotoUploadSignature";
import { actionUnreachable } from "@/utils/actionUnreachable";
import { uploadToCloudinary } from "@/utils/uploadToCloudinary";
import { formatFileSize } from "@abonten/core/i18n/format";
import { isImageFile } from "@abonten/core/isImageFile";
import { MAX_PLACE_PHOTO_SIZE_BYTES } from "@abonten/core/uploadLimits";
import type { ShopPhoto } from "@abonten/types/shopType";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useState } from "react";

// An update's photo goes straight from the browser to Cloudinary, into the
// acting account's announcement_photos/<account>/ folder (the signature
// binds it; postAnnouncementCore refuses a photo from anywhere else). Only
// {publicId, version} is kept, and only posting attaches it.
export function useAnnouncementPhotoUpload() {
  const t = useTranslations("tools");
  const locale = useLocale();
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const upload = useCallback(
    async (file: File): Promise<ShopPhoto | null> => {
      setError(null);
      if (!isImageFile(file)) {
        setError(t("composer.photoNotAnImage"));
        return null;
      }
      if (file.size > MAX_PLACE_PHOTO_SIZE_BYTES) {
        setError(
          t("composer.photoTooLarge", {
            max: formatFileSize(MAX_PLACE_PHOTO_SIZE_BYTES, locale),
          }),
        );
        return null;
      }
      setProgress(0);
      const signed =
        await getAnnouncementPhotoUploadSignature().catch(actionUnreachable);
      if (signed.status !== 200 || !signed.data) {
        setProgress(null);
        setError(signed.message || t("composer.photoCouldNotStart"));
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
          onProgress: (percent) => setProgress(percent),
        });
        const result = await promise;
        setProgress(null);
        return { publicId: result.public_id, version: String(result.version) };
      } catch {
        setProgress(null);
        setError(t("composer.photoCouldNotUpload"));
        return null;
      }
    },
    [locale, t],
  );

  return {
    upload,
    progress,
    error,
    isUploading: progress !== null,
    clearError: () => setError(null),
  };
}
