"use client";

import PhotoStrip from "@/components/molecules/PhotoStrip";
import type { EventPhoto } from "@abonten/core/eventPhotos";
import { useTranslations } from "next-intl";

// The event page's photos (docs/architecture/event-photos.md), each whole
// at its own shape, marked when it is from a past edition. The flyer is not
// repeated here: the poster stage at the top shows it whole.
export default function EventPhotoGallery({
  title,
  photos,
}: {
  title: string;
  photos: EventPhoto[];
}) {
  const t = useTranslations("events");
  return (
    <PhotoStrip
      photos={photos.map((p) => ({
        id: p.publicId,
        public_id: p.publicId,
        version: p.version,
        badge: p.kind === "past_edition" ? t("eventPhotos.pastEdition") : null,
        alt:
          p.kind === "past_edition"
            ? t("eventPhotos.pastEditionAlt", { title })
            : t("eventPhotos.photoAlt", { title }),
      }))}
    />
  );
}
