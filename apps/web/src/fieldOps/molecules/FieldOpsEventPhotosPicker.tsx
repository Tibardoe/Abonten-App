"use client";

import { uploadEventPhoto } from "@/events/uploadEventPhoto";
import type { UploadedEventPhoto } from "@/events/uploadEventPhoto";
import { useToast } from "@/hooks/useToast";
import { buildCloudinaryUrl } from "@abonten/core/cloudinaryUrl";
import {
  type EventPhotoKind,
  MAX_EVENT_PHOTOS,
} from "@abonten/core/eventPhotos";
import { isImageFile } from "@abonten/core/isImageFile";
import { MAX_EVENT_PHOTO_SIZE_BYTES } from "@abonten/core/uploadLimits";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { FiTrash2 } from "react-icons/fi";

const MAX_MB = Math.round(MAX_EVENT_PHOTO_SIZE_BYTES / (1024 * 1024));

// The Field Ops event wizard's optional photos besides the flyer
// (docs/architecture/event-photos.md): uploaded now into the member's own
// folder, saved on the event when it is submitted. Only photos the
// organiser gave, which the member confirms.
export default function FieldOpsEventPhotosPicker({
  photos,
  onChange,
  rightsConfirmed,
  onRightsConfirmed,
}: {
  photos: UploadedEventPhoto[];
  onChange: (next: UploadedEventPhoto[]) => void;
  rightsConfirmed: boolean;
  onRightsConfirmed: (value: boolean) => void;
}) {
  const t = useTranslations("fieldOps");
  const te = useTranslations("events");
  const toast = useToast();
  const ids = useId();
  const [kind, setKind] = useState<EventPhotoKind>("past_edition");
  const [uploading, setUploading] = useState<{
    done: number;
    total: number;
  } | null>(null);

  const room = MAX_EVENT_PHOTOS - photos.length;

  const onFiles = async (list: FileList | null) => {
    if (!list) return;
    const usable = Array.from(list).filter((file) => {
      if (!isImageFile(file)) {
        toast.error(te("eventPhotos.notImage", { name: file.name }));
        return false;
      }
      if (file.size > MAX_EVENT_PHOTO_SIZE_BYTES) {
        toast.error(
          te("eventPhotos.tooLarge", { name: file.name, size: MAX_MB }),
        );
        return false;
      }
      return true;
    });
    if (usable.length > room) {
      toast.error(te("eventPhotos.onlyRoomFor", { count: room }));
    }
    const batch = usable.slice(0, room);
    if (batch.length === 0) return;
    const added: UploadedEventPhoto[] = [];
    setUploading({ done: 0, total: batch.length });
    for (const file of batch) {
      const up = await uploadEventPhoto(file, kind);
      if (up.ok) added.push(up.photo);
      else
        toast.error(
          up.message ?? te("eventPhotos.couldNotUpload", { name: file.name }),
        );
      setUploading((u) => (u ? { ...u, done: u.done + 1 } : u));
    }
    setUploading(null);
    if (added.length > 0) onChange([...photos, ...added]);
  };

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-dashed p-3">
      <div>
        <p className="text-sm font-medium">{t("morePhotosOptional")}</p>
        <p className="text-xs text-muted-foreground">
          {t("morePhotosHint", { max: MAX_EVENT_PHOTOS })}
        </p>
      </div>

      {photos.length > 0 ? (
        <ul className="grid grid-cols-3 gap-2">
          {photos.map((photo, index) => (
            <li key={photo.publicId} className="space-y-1">
              <img
                src={buildCloudinaryUrl(photo.publicId, photo.version, {
                  width: 240,
                  height: 240,
                })}
                alt=""
                className="aspect-square w-full rounded-md border object-cover"
              />
              <div className="flex items-center justify-between gap-1">
                <select
                  aria-label={te("eventPhotos.kindLabel")}
                  value={photo.kind}
                  onChange={(e) =>
                    onChange(
                      photos.map((p, i) =>
                        i === index
                          ? { ...p, kind: e.target.value as EventPhotoKind }
                          : p,
                      ),
                    )
                  }
                  className="min-w-0 flex-1 rounded border bg-background px-1 py-0.5 text-[11px]"
                >
                  <option value="event">{te("eventPhotos.kindEvent")}</option>
                  <option value="past_edition">
                    {te("eventPhotos.kindPastEdition")}
                  </option>
                </select>
                <button
                  type="button"
                  aria-label={te("eventPhotos.remove")}
                  onClick={() => onChange(photos.filter((_, i) => i !== index))}
                  className="rounded border p-1 text-destructive"
                >
                  <FiTrash2 />
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {room > 0 ? (
        <>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <label htmlFor={`${ids}-kind`}>
              {te("eventPhotos.newPhotosAre")}
            </label>
            <select
              id={`${ids}-kind`}
              value={kind}
              onChange={(e) => setKind(e.target.value as EventPhotoKind)}
              className="rounded border bg-background px-2 py-1 text-sm"
            >
              <option value="past_edition">
                {te("eventPhotos.kindPastEdition")}
              </option>
              <option value="event">{te("eventPhotos.kindEvent")}</option>
            </select>
          </div>
          <input
            type="file"
            accept="image/*"
            multiple
            disabled={uploading !== null}
            onChange={(e) => {
              void onFiles(e.target.files);
              e.target.value = "";
            }}
            className="text-sm"
          />
          {uploading ? (
            <p className="text-xs text-muted-foreground">
              {te("eventPhotos.uploading", {
                done: uploading.done,
                total: uploading.total,
              })}
            </p>
          ) : null}
        </>
      ) : null}

      {photos.length > 0 ? (
        <div className="flex items-start gap-2 text-sm">
          <input
            id={`${ids}-rights`}
            type="checkbox"
            checked={rightsConfirmed}
            onChange={(e) => onRightsConfirmed(e.target.checked)}
            className="mt-1"
          />
          <label htmlFor={`${ids}-rights`}>
            {t("organiserGaveMeThesePhotos")}
          </label>
        </div>
      ) : null}
    </div>
  );
}
