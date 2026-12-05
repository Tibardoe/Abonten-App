"use client";

import { listEventContent } from "@/actions/content/listEventContent";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { spotlightPath } from "@abonten/core/content/links";
import { formatCount } from "@abonten/core/i18n/format";
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import Link from "next/link";
import { IoPlay } from "react-icons/io5";
import { useContentProgram } from "../hooks/useContentProgram";
import { dataOf, messageOf } from "../lib/result";

// The Spotlights linked to one event (docs/architecture/
// event-videos-and-last-time.md): the event page's Videos row, and the
// videos of the previous edition inside "Last time". Hidden while Spotlight
// is off for the visitor, while it loads and when there are none, so the
// page never shows an empty heading.
export default function EventSpotlightRow({
  eventId,
  title,
  headingLevel = "h2",
  className,
}: {
  eventId: string;
  title: string;
  headingLevel?: "h2" | "h3";
  /** The outer box (a page card), drawn only when there are videos. */
  className?: string;
}) {
  const locale = useLocale();
  const t = useTranslations("spotlight");
  const { program, ready } = useContentProgram();
  const { data: user } = useCurrentUser();

  const query = useQuery({
    queryKey: ["content", "event", eventId, user?.id ?? null],
    enabled: ready && program.spotlight,
    queryFn: async () => {
      const res = await listEventContent({ eventId });
      const data = dataOf(res);
      if (!data) throw new Error(messageOf(res));
      return data.posts;
    },
  });

  if (!ready || !program.spotlight) return null;
  const posts = query.data ?? [];
  if (query.isLoading || query.isError || posts.length === 0) return null;
  const Heading = headingLevel;

  return (
    <section className={`space-y-3 ${className ?? ""}`}>
      <Heading
        className={
          headingLevel === "h2"
            ? "text-lg md:text-xl font-semibold text-card-foreground"
            : "text-base font-semibold"
        }
      >
        {title}
      </Heading>
      <ul className="flex gap-2 overflow-x-auto pb-1">
        {posts.map((post) => {
          const cover = post.media[0];
          const src =
            cover?.type === "video"
              ? (cover.thumbnailUrl ?? cover.posterUrl)
              : (cover?.thumbnailUrl ?? cover?.mediaUrl);
          return (
            <li key={post.id} className="w-28 shrink-0 sm:w-32">
              <Link
                href={spotlightPath(post.id)}
                className="relative block aspect-[9/16] overflow-hidden rounded-lg bg-muted"
              >
                {src ? (
                  <Image
                    src={src}
                    alt={post.caption?.slice(0, 80) ?? t("spotlight")}
                    fill
                    sizes="128px"
                    className="object-cover"
                  />
                ) : null}
                <span className="absolute bottom-1 left-1 flex items-center gap-0.5 text-xs font-semibold text-white drop-shadow">
                  <IoPlay aria-hidden />
                  {formatCount(post.counts.views, locale)}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
