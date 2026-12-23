"use client";

import { cn } from "@/components/lib/utils";
import {
  buildAvatarUrl,
  buildCloudinaryUrl,
} from "@abonten/core/cloudinaryUrl";
import { getRelativeTime } from "@abonten/core/dateFormatter";
import type { AnnouncementView } from "@abonten/types/toolsType";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import Link from "next/link";
import { IoChevronForward } from "react-icons/io5";
import SponsoredBadge from "../atoms/SponsoredBadge";
import { publisherPath } from "../toolPaths";

/**
 * One update to followers as people see it: who posted it, when, the
 * words, the photo and the link it points at. `sponsored` marks a boosted
 * one shown to people who do not follow the account (Explore, For you);
 * `onOpen` is told when its link or its publisher is opened.
 */
export default function AnnouncementCard({
  update,
  sponsored = false,
  onOpen,
  className,
}: {
  update: AnnouncementView;
  sponsored?: boolean;
  onOpen?: () => void;
  className?: string;
}) {
  const t = useTranslations("tools");
  const locale = useLocale();
  const publisher = publisherPath(update);
  const image = update.publisherImage
    ? update.placeId
      ? buildCloudinaryUrl(
          update.publisherImage.publicId,
          update.publisherImage.version ?? null,
          { width: 80, height: 80 },
        )
      : buildAvatarUrl(
          update.publisherImage.publicId,
          update.publisherImage.version ?? null,
          { width: 80, height: 80 },
        )
    : buildAvatarUrl(null, null, { width: 80, height: 80 });

  const header = (
    <span className="flex min-w-0 items-center gap-3">
      <Image
        src={image}
        alt=""
        width={40}
        height={40}
        className="h-10 w-10 shrink-0 rounded-full object-cover"
      />
      <span className="min-w-0">
        <span className="block truncate font-semibold">
          {update.publisherName}
        </span>
        <span className="block text-xs text-muted-foreground">
          {getRelativeTime(update.createdAt, undefined, locale)}
        </span>
      </span>
    </span>
  );

  return (
    <article
      className={cn(
        "space-y-3 rounded-xl border border-border bg-card p-4 text-card-foreground",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        {publisher ? (
          <Link
            href={publisher}
            onClick={onOpen}
            className="min-w-0 rounded-md hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {header}
          </Link>
        ) : (
          header
        )}
        {sponsored ? <SponsoredBadge /> : null}
      </div>

      <p className="whitespace-pre-line break-words text-sm leading-relaxed">
        {update.body}
      </p>

      {update.photo ? (
        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg bg-muted">
          <Image
            src={buildCloudinaryUrl(
              update.photo.publicId,
              update.photo.version ?? null,
              { width: 720 },
            )}
            alt={t("public.updatePhotoAlt", { name: update.publisherName })}
            fill
            sizes="(min-width: 768px) 480px, 100vw"
            className="object-cover"
          />
        </div>
      ) : null}

      {update.link ? (
        <Link
          href={update.link.path}
          onClick={onOpen}
          className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 text-sm transition-colors hover:bg-accent"
        >
          <span className="min-w-0">
            <span className="block text-xs text-muted-foreground">
              {t(`public.linkKind.${update.link.kind}`)}
            </span>
            <span className="block truncate font-medium">
              {update.link.title}
            </span>
          </span>
          <IoChevronForward
            className="shrink-0 text-muted-foreground"
            aria-hidden
          />
        </Link>
      ) : null}
    </article>
  );
}
