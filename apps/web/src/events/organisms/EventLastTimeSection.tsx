"use client";

import ReviewPhotoLightbox from "@/components/molecules/ReviewPhotoLightbox";
import EventSpotlightRow from "@/spotlight/organisms/EventSpotlightRow";
import { buildCloudinaryUrl } from "@abonten/core/cloudinaryUrl";
import { getFormattedEventDate } from "@abonten/core/dateFormatter";
import type { PreviousEdition } from "@abonten/core/eventEditions";
import { formatRating } from "@abonten/core/i18n/format";
import { eventPath } from "@abonten/core/seo/paths";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

// "Last time" on an event page (docs/architecture/
// event-videos-and-last-time.md): the previous edition the organizer named,
// with its date, its rating, photos (its own, then its reviews') and its
// videos, and a link to its page.
export default function EventLastTimeSection({
  previous,
}: {
  previous: PreviousEdition;
}) {
  const t = useTranslations("events");
  const tc = useTranslations("common");
  const locale = useLocale();
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  const date = previous.firstStart
    ? getFormattedEventDate(
        previous.firstStart,
        previous.firstStart,
        null,
        previous.timezone,
        locale,
      ).date
    : null;
  const alt = t("lastTime.photoAlt", { title: previous.title });
  const items = previous.photos.map((p) => ({
    id: p.publicId,
    public_id: p.publicId,
    version: p.version,
  }));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <Link
            href={eventPath(previous.eventCode)}
            className="font-semibold text-primary hover:underline"
          >
            {previous.title}
          </Link>
          <p className="text-sm text-muted-foreground">
            {[
              date,
              previous.totalRatings > 0
                ? t("lastTime.rating", {
                    rating: formatRating(previous.averageRating, locale),
                    count: previous.totalRatings,
                  })
                : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      </div>

      {items.length > 0 ? (
        <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6">
          {items.map((item, index) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => setOpenIndex(index)}
                aria-label={`${alt}. ${tc("viewPhotoLarger")}`}
                className="relative block w-full aspect-square overflow-hidden rounded-lg border border-border bg-muted"
              >
                <Image
                  src={buildCloudinaryUrl(item.public_id, item.version, {
                    width: 240,
                    height: 240,
                  })}
                  alt={alt}
                  fill
                  sizes="120px"
                  className="object-cover"
                />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <EventSpotlightRow
        eventId={previous.id}
        title={t("lastTime.videos")}
        headingLevel="h3"
      />

      <Link
        href={eventPath(previous.eventCode)}
        className="inline-block text-sm font-medium text-primary hover:underline"
      >
        {t("lastTime.seeIt")}
      </Link>

      {openIndex !== null && (
        <ReviewPhotoLightbox
          photos={items}
          startIndex={openIndex}
          onClose={() => setOpenIndex(null)}
          alts={items.map(() => alt)}
        />
      )}
    </div>
  );
}
