"use client";

import { formatPercent } from "@abonten/core/i18n/format";
import type { ShopPhoto } from "@abonten/types/shopType";
import { useLocale, useTranslations } from "next-intl";
import { useId, useRef } from "react";
import { FaArrowLeft, FaArrowRight } from "react-icons/fa";
import { IoCloudUploadOutline, IoTrashOutline } from "react-icons/io5";
import ShopPhotoImage from "../atoms/ShopPhotoImage";
import { useShopPhotoUpload } from "../hooks/useShopPhotoUpload";

/**
 * Photos of a shop or an item: added straight to Cloudinary on pick, then
 * held in the form until it is saved. Left/right buttons put them in order
 * (the first is the one buyers see first).
 */
export default function ShopPhotosField({
  photos,
  onChange,
  max,
  label,
  hint,
}: {
  photos: ShopPhoto[];
  onChange: (update: (previous: ShopPhoto[]) => ShopPhoto[]) => void;
  max: number;
  label: string;
  hint?: string;
}) {
  const t = useTranslations("shopSeller");
  const locale = useLocale();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const { items, upload, dismiss } = useShopPhotoUpload();
  const room =
    max - photos.length - items.filter((i) => !i.errorMessage).length;

  const onFiles = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) return;
    void upload(files, room, (photo) =>
      onChange((previous) =>
        previous.length >= max ? previous : [...previous, photo],
      ),
    );
  };

  const move = (index: number, direction: -1 | 1) =>
    onChange((previous) => {
      const target = index + direction;
      if (target < 0 || target >= previous.length) return previous;
      const next = [...previous];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <p id={inputId} className="text-sm font-medium">
          {label}
        </p>
        <span className="text-xs text-muted-foreground">
          {t("photo.count", { count: photos.length, max })}
        </span>
      </div>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}

      {photos.length > 0 ? (
        <ul className="flex flex-wrap gap-3">
          {photos.map((photo, index) => (
            <li key={photo.publicId} className="space-y-1">
              <ShopPhotoImage
                photo={photo}
                alt={t("photo.alt", { position: index + 1 })}
                size={88}
              />
              <div className="flex items-center justify-between">
                {max > 1 ? (
                  <span className="flex">
                    <button
                      type="button"
                      onClick={() => move(index, -1)}
                      disabled={index === 0}
                      className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30"
                      aria-label={t("photo.moveEarlier")}
                    >
                      <FaArrowLeft aria-hidden />
                    </button>
                    <button
                      type="button"
                      onClick={() => move(index, 1)}
                      disabled={index === photos.length - 1}
                      className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30"
                      aria-label={t("photo.moveLater")}
                    >
                      <FaArrowRight aria-hidden />
                    </button>
                  </span>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  onClick={() =>
                    onChange((previous) =>
                      previous.filter((p) => p.publicId !== photo.publicId),
                    )
                  }
                  className="p-1 text-destructive hover:text-destructive/80"
                  aria-label={t("photo.remove")}
                >
                  <IoTrashOutline aria-hidden />
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {items.length > 0 ? (
        <ul className="space-y-1" aria-live="polite">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-3 rounded-md bg-muted px-3 py-2 text-sm"
            >
              <span className="truncate">{item.fileName}</span>
              {item.errorMessage ? (
                <span className="flex shrink-0 items-center gap-2 text-destructive">
                  {item.errorMessage}
                  <button
                    type="button"
                    onClick={() => dismiss(item.id)}
                    className="underline"
                  >
                    {t("photo.dismiss")}
                  </button>
                </span>
              ) : (
                <span className="shrink-0 text-muted-foreground">
                  {formatPercent(item.progress, locale)}
                </span>
              )}
            </li>
          ))}
        </ul>
      ) : null}

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple={max > 1}
        hidden
        onChange={onFiles}
      />
      {room > 0 ? (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          aria-describedby={inputId}
          className="flex items-center gap-2 rounded-lg border border-dashed border-border px-4 py-3 text-sm text-muted-foreground transition-colors hover:border-primary hover:text-foreground"
        >
          <IoCloudUploadOutline aria-hidden className="text-lg" />
          {photos.length === 0 ? t("photo.add") : t("photo.addMore")}
        </button>
      ) : null}
    </div>
  );
}
