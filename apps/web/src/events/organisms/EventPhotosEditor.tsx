"use client";

import { useConfirm } from "@/hooks/useConfirm";
import { useToast } from "@/hooks/useToast";
import { buildCloudinaryUrl } from "@abonten/core/cloudinaryUrl";
import {
  type EventPhoto,
  type EventPhotoKind,
  MAX_EVENT_PHOTOS,
} from "@abonten/core/eventPhotos";
import { isImageFile } from "@abonten/core/isImageFile";
import { MAX_EVENT_PHOTO_SIZE_BYTES } from "@abonten/core/uploadLimits";
import { useTranslations } from "next-intl";
import Image from "next/image";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { FiArrowLeft, FiArrowRight, FiTrash2 } from "react-icons/fi";
import { uploadEventPhoto } from "../uploadEventPhoto";

const MAX_MB = Math.round(MAX_EVENT_PHOTO_SIZE_BYTES / (1024 * 1024));

/** What the editor shows: the photos, and which of them may be removed (null: all). */
export type EventPhotosView = {
  photos: EventPhoto[];
  removable: string[] | null;
};

export type EventPhotosAnswer = {
  status: number;
  message?: string;
  data?: EventPhotosView;
};

// The editor of an event's photos besides the flyer
// (docs/architecture/event-photos.md), for whoever may edit them: the
// organizer (Manage › Details, ManageEventPhotosSection) or the Field Ops
// member who listed the event (FieldOpsEventPhotosCard). Every change saves
// the whole list at once, so what is on screen is what the event page
// shows. Not locked by ticket sales: photos never change what was sold.
export default function EventPhotosEditor({
  load,
  save: saveList,
  title,
  intro,
  rightsLabel,
}: {
  load: () => Promise<EventPhotosAnswer>;
  save: (
    photos: EventPhoto[],
    rightsConfirmed: boolean,
  ) => Promise<EventPhotosAnswer>;
  title: string;
  intro: string;
  rightsLabel: string;
}) {
  const t = useTranslations("events");
  const toast = useToast();
  const confirm = useConfirm();
  const ids = useId();
  const fileInput = useRef<HTMLInputElement>(null);

  const [photos, setPhotos] = useState<EventPhoto[] | null>(null);
  // Public ids this person may remove; null: every photo.
  const [removable, setRemovable] = useState<string[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [newKind, setNewKind] = useState<EventPhotoKind>("event");
  const [rights, setRights] = useState(false);
  const [progress, setProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [saving, startSaving] = useTransition();

  // Loaded once, when the editor opens (the loader is the parent's).
  const loader = useRef(load);
  useEffect(() => {
    let live = true;
    loader.current().then((res) => {
      if (!live) return;
      if (res.status === 200 && res.data) {
        setPhotos(res.data.photos);
        setRemovable(res.data.removable);
      } else setLoadFailed(true);
    });
    return () => {
      live = false;
    };
  }, []);

  const save = (next: EventPhoto[], rightsConfirmed = false) =>
    new Promise<boolean>((resolve) => {
      const before = photos;
      setPhotos(next);
      startSaving(async () => {
        const res = await saveList(next, rightsConfirmed);
        if (res.status === 200 && res.data) {
          setPhotos(res.data.photos);
          setRemovable(res.data.removable);
          resolve(true);
        } else {
          setPhotos(before);
          toast.error(res.message ?? t("eventPhotos.couldNotSave"));
          resolve(false);
        }
      });
    });

  const onFiles = async (list: FileList | null) => {
    if (!list || !photos) return;
    if (!rights) {
      toast.error(t("eventPhotos.confirmRights"));
      return;
    }
    const room = MAX_EVENT_PHOTOS - photos.length;
    const files = Array.from(list);
    const usable: File[] = [];
    for (const file of files) {
      if (!isImageFile(file)) {
        toast.error(t("eventPhotos.notImage", { name: file.name }));
      } else if (file.size > MAX_EVENT_PHOTO_SIZE_BYTES) {
        toast.error(
          t("eventPhotos.tooLarge", { name: file.name, size: MAX_MB }),
        );
      } else {
        usable.push(file);
      }
    }
    if (usable.length > room) {
      toast.error(t("eventPhotos.onlyRoomFor", { count: room }));
    }
    const batch = usable.slice(0, room);
    if (batch.length === 0) return;

    const added: EventPhoto[] = [];
    setProgress({ done: 0, total: batch.length });
    for (const file of batch) {
      const up = await uploadEventPhoto(file, newKind);
      if (up.ok) added.push(up.photo);
      else
        toast.error(
          up.message ?? t("eventPhotos.couldNotUpload", { name: file.name }),
        );
      setProgress((p) => (p ? { ...p, done: p.done + 1 } : p));
    }
    setProgress(null);
    if (fileInput.current) fileInput.current.value = "";
    if (added.length === 0) return;
    if (await save([...photos, ...added], true)) {
      toast.success(t("eventPhotos.saved"));
    }
  };

  const move = (index: number, by: -1 | 1) => {
    if (!photos) return;
    const target = index + by;
    if (target < 0 || target >= photos.length) return;
    const next = [...photos];
    [next[index], next[target]] = [next[target], next[index]];
    void save(next);
  };

  const setKind = (index: number, kind: EventPhotoKind) => {
    if (!photos) return;
    void save(photos.map((p, i) => (i === index ? { ...p, kind } : p)));
  };

  const remove = async (index: number) => {
    if (!photos) return;
    const ok = await confirm({
      title: t("eventPhotos.removeConfirmTitle"),
      message: t("eventPhotos.removeConfirmBody"),
      confirmLabel: t("eventPhotos.remove"),
    });
    if (!ok) return;
    void save(photos.filter((_, i) => i !== index));
  };

  const busy = saving || progress !== null;
  const room = photos ? MAX_EVENT_PHOTOS - photos.length : 0;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-semibold text-lg">{title}</h2>
        <p className="text-sm text-muted-foreground">{intro}</p>
      </div>

      {loadFailed ? (
        <p role="alert" className="text-sm text-destructive">
          {t("eventPhotos.couldNotLoad")}
        </p>
      ) : photos === null ? (
        <p className="text-sm text-muted-foreground">
          {t("eventPhotos.loading")}
        </p>
      ) : (
        <>
          {photos.length > 0 ? (
            <ul className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {photos.map((photo, index) => (
                <li key={photo.publicId} className="space-y-1.5">
                  <div className="relative aspect-square rounded-lg overflow-hidden border border-border bg-muted">
                    <Image
                      src={buildCloudinaryUrl(photo.publicId, photo.version, {
                        width: 320,
                        height: 320,
                      })}
                      alt=""
                      fill
                      sizes="(max-width: 640px) 50vw, 200px"
                      className="object-cover"
                    />
                  </div>
                  <label className="sr-only" htmlFor={`${ids}-kind-${index}`}>
                    {t("eventPhotos.kindLabel")}
                  </label>
                  <select
                    id={`${ids}-kind-${index}`}
                    value={photo.kind}
                    disabled={busy}
                    onChange={(e) =>
                      setKind(index, e.target.value as EventPhotoKind)
                    }
                    className="w-full rounded-md border border-border bg-background px-2 py-1 text-xs"
                  >
                    <option value="event">{t("eventPhotos.kindEvent")}</option>
                    <option value="past_edition">
                      {t("eventPhotos.kindPastEdition")}
                    </option>
                  </select>
                  <div className="flex items-center justify-between">
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => move(index, -1)}
                        disabled={busy || index === 0}
                        aria-label={t("eventPhotos.moveEarlier")}
                        className="rounded-md border border-border p-1.5 disabled:opacity-40"
                      >
                        <FiArrowLeft />
                      </button>
                      <button
                        type="button"
                        onClick={() => move(index, 1)}
                        disabled={busy || index === photos.length - 1}
                        aria-label={t("eventPhotos.moveLater")}
                        className="rounded-md border border-border p-1.5 disabled:opacity-40"
                      >
                        <FiArrowRight />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => remove(index)}
                      disabled={
                        busy ||
                        (removable !== null &&
                          !removable.includes(photo.publicId))
                      }
                      aria-label={t("eventPhotos.remove")}
                      className="rounded-md border border-border p-1.5 text-destructive disabled:opacity-40"
                    >
                      <FiTrash2 />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              {t("eventPhotos.none")}
            </p>
          )}

          {room > 0 ? (
            <div className="space-y-3 rounded-lg border border-dashed border-border p-3">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <label htmlFor={`${ids}-new-kind`}>
                  {t("eventPhotos.newPhotosAre")}
                </label>
                <select
                  id={`${ids}-new-kind`}
                  value={newKind}
                  disabled={busy}
                  onChange={(e) => setNewKind(e.target.value as EventPhotoKind)}
                  className="rounded-md border border-border bg-background px-2 py-1 text-sm"
                >
                  <option value="event">{t("eventPhotos.kindEvent")}</option>
                  <option value="past_edition">
                    {t("eventPhotos.kindPastEdition")}
                  </option>
                </select>
              </div>
              <div className="flex items-start gap-2 text-sm">
                <input
                  id={`${ids}-rights`}
                  type="checkbox"
                  checked={rights}
                  onChange={(e) => setRights(e.target.checked)}
                  className="mt-1"
                />
                <label htmlFor={`${ids}-rights`}>{rightsLabel}</label>
              </div>
              <input
                ref={fileInput}
                id={`${ids}-files`}
                type="file"
                accept="image/*"
                multiple
                className="sr-only"
                disabled={busy || !rights}
                onChange={(e) => onFiles(e.target.files)}
              />
              <div className="flex flex-wrap items-center gap-3">
                <label
                  htmlFor={`${ids}-files`}
                  aria-disabled={busy || !rights}
                  className={`inline-flex cursor-pointer items-center rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground ${
                    busy || !rights
                      ? "pointer-events-none opacity-50"
                      : "hover:bg-primary/90"
                  }`}
                >
                  {t("eventPhotos.add")}
                </label>
                <span className="text-xs text-muted-foreground">
                  {progress
                    ? t("eventPhotos.uploading", {
                        done: progress.done,
                        total: progress.total,
                      })
                    : t("eventPhotos.remaining", { count: room })}
                </span>
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {t("eventPhotos.full")}
            </p>
          )}
        </>
      )}
    </div>
  );
}
