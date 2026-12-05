"use client";

import ReviewPhotoLightbox from "@/components/molecules/ReviewPhotoLightbox";
import { buildCloudinaryUrl } from "@abonten/core/cloudinaryUrl";
import { useTranslations } from "next-intl";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { FiChevronLeft, FiChevronRight } from "react-icons/fi";

export type StripPhoto = {
  id: string;
  public_id: string;
  version: string;
  /** What the photo is, for screen readers and the viewer. */
  alt: string;
  /** A short tag on the photo ("Past edition"). */
  badge?: string | null;
};

const HEIGHTS = {
  md: "h-56 md:h-80",
  sm: "h-44 md:h-52",
} as const;

// A row of photos shown whole, each at its own shape and one height (an
// event's photos, a past edition's, a place's): people's photos and the
// posters organizers add come in every shape, and cropping them to squares
// cut off their words. Swipe on a phone, arrows on a wide screen; a tap
// opens the full-screen viewer.
export default function PhotoStrip({
  photos,
  size = "md",
  bleed = true,
}: {
  photos: StripPhoto[];
  size?: keyof typeof HEIGHTS;
  /** Run to the edges of a card with p-4 md:p-6 (the event and place pages). */
  bleed?: boolean;
}) {
  const tc = useTranslations("common");
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const scroller = useRef<HTMLUListElement>(null);
  const [canBack, setCanBack] = useState(false);
  const [canForward, setCanForward] = useState(false);

  const measure = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    setCanBack(el.scrollLeft > 4);
    setCanForward(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    const resize = new ResizeObserver(measure);
    resize.observe(el);
    return () => {
      el.removeEventListener("scroll", measure);
      resize.disconnect();
    };
  }, [measure]);

  const scrollBy = (direction: 1 | -1) => {
    const el = scroller.current;
    if (!el) return;
    el.scrollBy({ left: direction * el.clientWidth * 0.8, behavior: "smooth" });
  };

  if (photos.length === 0) return null;

  return (
    <div className="relative">
      <ul
        ref={scroller}
        className={`flex snap-x snap-mandatory gap-3 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
          bleed ? "-mx-4 px-4 scroll-px-4 md:-mx-6 md:px-6 md:scroll-px-6" : ""
        }`}
      >
        {photos.map((photo, index) => (
          <li key={photo.id} className="shrink-0 snap-start">
            <button
              type="button"
              onClick={() => setOpenIndex(index)}
              aria-label={`${photo.alt}. ${tc("viewPhotoLarger")}`}
              className={`group relative block overflow-hidden rounded-2xl bg-muted ${HEIGHTS[size]}`}
            >
              {/* The size given is only the shape shown until the photo
                  arrives; it then takes its own width at this height. */}
              <Image
                src={buildCloudinaryUrl(photo.public_id, photo.version, {
                  width: 640,
                })}
                alt={photo.alt}
                width={800}
                height={1000}
                sizes="(max-width: 768px) 80vw, 480px"
                className="h-full w-auto max-w-none motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-[1.03]"
              />
              {photo.badge ? (
                <span className="absolute bottom-2.5 left-2.5 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
                  {photo.badge}
                </span>
              ) : null}
            </button>
          </li>
        ))}
      </ul>

      {canBack ? (
        <button
          type="button"
          onClick={() => scrollBy(-1)}
          aria-label={tc("scrollLeft")}
          className="absolute left-2 top-1/2 hidden -translate-y-1/2 items-center justify-center rounded-full bg-popover/95 p-2.5 shadow-lg transition hover:scale-105 md:flex"
        >
          <FiChevronLeft className="text-xl text-popover-foreground" />
        </button>
      ) : null}
      {canForward ? (
        <button
          type="button"
          onClick={() => scrollBy(1)}
          aria-label={tc("scrollRight")}
          className="absolute right-2 top-1/2 hidden -translate-y-1/2 items-center justify-center rounded-full bg-popover/95 p-2.5 shadow-lg transition hover:scale-105 md:flex"
        >
          <FiChevronRight className="text-xl text-popover-foreground" />
        </button>
      ) : null}

      {openIndex !== null && (
        <ReviewPhotoLightbox
          photos={photos}
          startIndex={openIndex}
          onClose={() => setOpenIndex(null)}
          alts={photos.map((p) => p.alt)}
          captions={photos.map((p) => p.badge)}
        />
      )}
    </div>
  );
}
