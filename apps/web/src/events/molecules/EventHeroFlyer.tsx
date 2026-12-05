"use client";

import ReviewPhotoLightbox from "@/components/molecules/ReviewPhotoLightbox";
import { buildCloudinaryUrl } from "@abonten/core/cloudinaryUrl";
import type { EventPhoto } from "@abonten/core/eventPhotos";
import { useTranslations } from "next-intl";
import Image from "next/image";
import { useState } from "react";
import { FiImage } from "react-icons/fi";
import { MdOutlinePhotoLibrary } from "react-icons/md";

// The flyer on the event page's poster stage (EventPosterStage): whole, at
// its own shape (nearly every flyer is a tall poster, and cropping it to a
// banner cut off its words). A tap opens it full screen, to read the small
// print, followed by the event's photos; "N photos" opens the photos.
export default function EventHeroFlyer({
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
  const firstPhoto = flyer ? 1 : 0;

  return (
    <div className="relative max-w-[78%] md:max-w-full">
      {flyer ? (
        <button
          type="button"
          onClick={() => setOpenIndex(0)}
          aria-label={`${t("eventPhotos.flyerAlt", { title })}. ${tc("viewPhotoLarger")}`}
          className="block cursor-zoom-in rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          {/* The size given is only the shape shown until the flyer
              arrives; it then keeps its own, within the stage's limits. */}
          <Image
            src={buildCloudinaryUrl(flyer.publicId, flyer.version, {
              width: 480,
            })}
            alt={t("eventPhotos.flyerAlt", { title })}
            width={800}
            height={1000}
            priority
            sizes="(max-width: 768px) 78vw, 400px"
            className="block h-auto max-h-[400px] w-auto max-w-full rounded-2xl shadow-[0_30px_60px_-15px_rgba(0,0,0,0.65)] ring-1 ring-white/15 md:max-h-[560px]"
          />
        </button>
      ) : (
        <div className="flex aspect-[4/5] w-56 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/15 md:w-80">
          <FiImage className="text-3xl text-white/60" aria-hidden />
        </div>
      )}

      {photos.length > 0 ? (
        <button
          type="button"
          onClick={() => setOpenIndex(firstPhoto)}
          className="absolute bottom-3 right-3 flex items-center gap-1.5 rounded-full bg-black/65 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm transition hover:bg-black/80"
        >
          <MdOutlinePhotoLibrary className="text-sm" aria-hidden />
          {t("eventPhotos.count", { count: photos.length })}
        </button>
      ) : null}

      {openIndex !== null && (
        <ReviewPhotoLightbox
          photos={items}
          startIndex={openIndex}
          onClose={() => setOpenIndex(null)}
          alts={items.map((item) => item.alt)}
          captions={items.map((item) => item.badge)}
        />
      )}
    </div>
  );
}
