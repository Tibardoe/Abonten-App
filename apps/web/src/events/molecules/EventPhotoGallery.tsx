"use client";

import ReviewPhotoLightbox from "@/components/molecules/ReviewPhotoLightbox";
import { buildCloudinaryUrl } from "@abonten/core/cloudinaryUrl";
import type { EventPhoto } from "@abonten/core/eventPhotos";
import { useTranslations } from "next-intl";
import Image from "next/image";
import { useState } from "react";

// The event page's photos (docs/architecture/event-photos.md): the whole
// flyer first (the hero above crops it), then the organizer's photos, each
// marked when it is from a past edition. A tap opens the full-screen viewer.
export default function EventPhotoGallery({
  title,
  flyer,
  photos,
}: {
  title: string;
  flyer: { publicId: string; version: string } | null;
  photos: EventPhoto[];
}) {
  const t = useTranslations("events");
  const tc = useTranslations("common");
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  const items = [
    ...(flyer
      ? [
          {
            id: `flyer-${flyer.publicId}`,
            public_id: flyer.publicId,
            version: flyer.version,
            badge: t("eventPhotos.flyer"),
            alt: t("eventPhotos.flyerAlt", { title }),
          },
        ]
      : []),
    ...photos.map((p) => ({
      id: p.publicId,
      public_id: p.publicId,
      version: p.version,
      badge: p.kind === "past_edition" ? t("eventPhotos.pastEdition") : null,
      alt:
        p.kind === "past_edition"
          ? t("eventPhotos.pastEditionAlt", { title })
          : t("eventPhotos.photoAlt", { title }),
    })),
  ];

  return (
    <>
      <ul className="grid grid-cols-3 sm:grid-cols-4 gap-2">
        {items.map((item, index) => (
          <li key={item.id}>
            <button
              type="button"
              onClick={() => setOpenIndex(index)}
              aria-label={`${item.alt}. ${tc("viewPhotoLarger")}`}
              className="relative block w-full aspect-square rounded-lg overflow-hidden border border-border bg-muted"
            >
              <Image
                src={buildCloudinaryUrl(item.public_id, item.version, {
                  width: 320,
                  height: 320,
                })}
                alt={item.alt}
                fill
                sizes="(max-width: 640px) 33vw, 200px"
                className="object-cover"
              />
              {item.badge ? (
                <span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-medium text-white">
                  {item.badge}
                </span>
              ) : null}
            </button>
          </li>
        ))}
      </ul>

      {openIndex !== null && (
        <ReviewPhotoLightbox
          photos={items}
          startIndex={openIndex}
          onClose={() => setOpenIndex(null)}
          alts={items.map((item) => item.alt)}
        />
      )}
    </>
  );
}
