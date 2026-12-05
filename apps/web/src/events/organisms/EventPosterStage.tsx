import EventHeroFlyer from "@/events/molecules/EventHeroFlyer";
import { buildCloudinaryUrl } from "@abonten/core/cloudinaryUrl";
import type { EventPhoto } from "@abonten/core/eventPhotos";
import Image from "next/image";
import type { ReactNode } from "react";
import { IoLocationOutline } from "react-icons/io5";
import { MdOutlineDateRange } from "react-icons/md";
import { PiTicketBold } from "react-icons/pi";

// The top of the event page: the flyer, whole, on a blurred copy of itself
// (each page takes its flyer's colours), beside the title, when, where,
// the price and who's going. Side by side on a wide screen, stacked on a
// phone. The stage is always dark, so its words are always white.
export default function EventPosterStage({
  title,
  category,
  when,
  where,
  priceLabel,
  badges,
  flyer,
  photos,
}: {
  title: string;
  category: string | null;
  when: string;
  where: string;
  priceLabel: string;
  /** Live "N going" / "Sold out" chips. */
  badges: ReactNode;
  flyer: { publicId: string; version: string } | null;
  photos: EventPhoto[];
}) {
  return (
    <section className="relative isolate overflow-hidden rounded-2xl bg-overlay md:rounded-3xl">
      {flyer ? (
        <Image
          src={buildCloudinaryUrl(flyer.publicId, flyer.version, {
            width: 120,
            blur: true,
          })}
          alt=""
          aria-hidden
          fill
          unoptimized
          className="-z-10 scale-125 object-cover"
        />
      ) : (
        <div
          aria-hidden
          className="absolute inset-0 -z-10 bg-gradient-to-br from-primary/40 via-overlay to-overlay"
        />
      )}
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-gradient-to-b from-black/35 via-black/45 to-black/70"
      />

      <div className="mx-auto grid max-w-7xl items-center gap-6 px-5 py-6 md:grid-cols-[minmax(0,400px)_minmax(0,1fr)] md:gap-12 md:p-12">
        <div className="flex justify-center">
          <EventHeroFlyer title={title} flyer={flyer} photos={photos} />
        </div>

        <div className="min-w-0 space-y-4 text-white">
          {category ? (
            <p className="text-xs font-semibold uppercase tracking-widest text-white/70">
              {category}
            </p>
          ) : null}
          <h1 className="text-balance text-3xl font-bold tracking-tight drop-shadow-sm md:text-5xl">
            {title}
          </h1>
          <div className="space-y-2 text-[15px] text-white/90 md:text-base">
            <p className="flex items-start gap-2">
              <MdOutlineDateRange
                className="mt-0.5 shrink-0 text-lg text-white/70"
                aria-hidden
              />
              <span>{when}</span>
            </p>
            {where ? (
              <p className="flex items-start gap-2">
                <IoLocationOutline
                  className="mt-0.5 shrink-0 text-lg text-white/70"
                  aria-hidden
                />
                <span className="line-clamp-2">{where}</span>
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="flex items-center gap-2 rounded-full bg-white/15 px-3 py-1.5 text-sm text-white backdrop-blur-sm">
              <PiTicketBold className="text-white/80" aria-hidden />
              <span>{priceLabel}</span>
            </span>
            {badges}
          </div>
        </div>
      </div>
    </section>
  );
}
