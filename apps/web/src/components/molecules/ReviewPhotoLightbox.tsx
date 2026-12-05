"use client";

import {
  Carousel,
  type CarouselApi,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import { buildCloudinaryUrl } from "@abonten/core/cloudinaryUrl";
import { useTranslations } from "next-intl";
import Image from "next/image";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { FiX } from "react-icons/fi";

type ReviewPhoto = { id: string; public_id: string; version: string };

type ReviewPhotoLightboxProps = {
  photos: ReviewPhoto[];
  startIndex: number;
  onClose: () => void;
  /** Words for each photo, in order (event photos); a review photo by default. */
  alts?: string[];
  /** A short tag shown under each photo ("Flyer", "Past edition"), in order. */
  captions?: (string | null | undefined)[];
};

// The full-screen photo viewer: review photos, an event's flyer and photos,
// a place's photos. Built on the same Carousel primitive Featured
// Events/Places use (swipe on phones, arrows and the keyboard elsewhere),
// with where you are ("3 of 6"), each photo's tag, and on wide screens a
// row of small copies to jump to one.
export default function ReviewPhotoLightbox({
  photos,
  startIndex,
  onClose,
  alts,
  captions,
}: ReviewPhotoLightboxProps) {
  const t = useTranslations("common");

  useBodyScrollLock(true);
  const [api, setApi] = useState<CarouselApi>();
  const [current, setCurrent] = useState(startIndex);

  useEffect(() => {
    if (!api) return;
    const onSelect = () => setCurrent(api.selectedScrollSnap());
    onSelect();
    api.on("select", onSelect);
    return () => {
      api.off("select", onSelect);
    };
  }, [api]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
      else if (event.key === "ArrowLeft") api?.scrollPrev();
      else if (event.key === "ArrowRight") api?.scrollNext();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, api]);

  const caption = captions?.[current] ?? null;

  // On document.body: opened from inside a section with its own layer (the
  // event page's poster stage), it would otherwise sit under the site
  // header and the ticket panel.
  return createPortal(
    <div className="fixed inset-0 z-50 flex flex-col bg-black/95">
      {/* Click-outside-to-close backdrop -- a real button so it's keyboard/
          screen-reader accessible too, not just a div with an onClick. */}
      <button
        type="button"
        onClick={onClose}
        aria-label={t("closePhotoViewer")}
        className="absolute inset-0 cursor-default"
      />

      <div className="relative z-10 flex items-center justify-between gap-3 px-4 pt-4 text-white">
        <p
          className="flex min-w-0 items-center gap-2 text-sm"
          aria-live="polite"
        >
          {photos.length > 1 ? (
            <span className="tabular-nums text-white/80">
              {t("photoPosition", {
                current: current + 1,
                total: photos.length,
              })}
            </span>
          ) : null}
          {caption ? (
            <span className="truncate rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold">
              {caption}
            </span>
          ) : null}
        </p>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("close")}
          className="rounded-full bg-white/10 p-2 transition-colors hover:bg-white/20"
        >
          <FiX className="text-xl" />
        </button>
      </div>

      <div className="relative flex flex-1 items-center justify-center">
        <div className="relative w-full max-w-5xl px-4 md:px-16">
          <Carousel
            opts={{ loop: photos.length > 1, startIndex }}
            setApi={setApi}
          >
            <CarouselContent>
              {photos.map((photo, index) => (
                <CarouselItem
                  key={photo.id}
                  className="flex items-center justify-center"
                >
                  <div className="relative h-[72vh] w-full md:h-[76vh]">
                    <Image
                      src={buildCloudinaryUrl(photo.public_id, photo.version, {
                        width: 1200,
                      })}
                      alt={alts?.[index] ?? t("reviewPhoto")}
                      fill
                      sizes="100vw"
                      className="object-contain"
                    />
                  </div>
                </CarouselItem>
              ))}
            </CarouselContent>

            {photos.length > 1 && (
              <>
                <CarouselPrevious />
                <CarouselNext />
              </>
            )}
          </Carousel>
        </div>
      </div>

      {photos.length > 1 ? (
        <ul className="relative z-10 hidden justify-center gap-2 overflow-x-auto px-4 pb-4 md:flex">
          {photos.map((photo, index) => (
            <li key={photo.id} className="shrink-0">
              <button
                type="button"
                onClick={() => api?.scrollTo(index)}
                aria-label={alts?.[index] ?? t("reviewPhoto")}
                aria-current={index === current}
                className={`relative block h-14 w-14 overflow-hidden rounded-lg transition ${
                  index === current
                    ? "ring-2 ring-white"
                    : "opacity-50 hover:opacity-90"
                }`}
              >
                <Image
                  src={buildCloudinaryUrl(photo.public_id, photo.version, {
                    width: 56,
                    height: 56,
                  })}
                  alt=""
                  fill
                  sizes="56px"
                  className="object-cover"
                />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="pb-4" />
      )}
    </div>,
    document.body,
  );
}
