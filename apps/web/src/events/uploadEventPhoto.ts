import getEventPhotoUploadSignature from "@/actions/getEventPhotoUploadSignature";
import { actionUnreachable } from "@/utils/actionUnreachable";
import { uploadToCloudinary } from "@/utils/uploadToCloudinary";
import type { EventPhotoKind } from "@abonten/core/eventPhotos";

export type UploadedEventPhoto = {
  publicId: string;
  version: string;
  kind: EventPhotoKind;
  width: number | null;
  height: number | null;
};

/**
 * One event photo straight from the browser to Cloudinary, into the acting
 * account's own folder (docs/architecture/event-photos.md). Nothing is saved
 * on the event here: the caller adds it to the list and saves the list.
 * Used by the organizer's Manage page and the Field Ops event wizard.
 */
export async function uploadEventPhoto(
  file: File,
  kind: EventPhotoKind,
  onProgress?: (percent: number) => void,
): Promise<
  { ok: true; photo: UploadedEventPhoto } | { ok: false; message?: string }
> {
  const sig = await getEventPhotoUploadSignature().catch(actionUnreachable);
  if (sig.status !== 200 || !sig.data) {
    return { ok: false, message: sig.message };
  }
  try {
    const { promise } = uploadToCloudinary({
      file,
      cloudName: sig.data.cloudName as string,
      apiKey: sig.data.apiKey as string,
      timestamp: sig.data.timestamp,
      signature: sig.data.signature,
      folder: sig.data.folder,
      allowedFormats: sig.data.allowedFormats,
      resourceType: "image",
      onProgress,
    });
    const result = await promise;
    return {
      ok: true,
      photo: {
        publicId: result.public_id,
        version: String(result.version),
        kind,
        width: result.width ?? null,
        height: result.height ?? null,
      },
    };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : undefined,
    };
  }
}
