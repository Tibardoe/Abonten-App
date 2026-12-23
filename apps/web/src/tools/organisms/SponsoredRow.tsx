"use client";

import { getSponsoredAnnouncements } from "@/actions/tools/getSponsoredAnnouncements";
import { recordSponsoredClick } from "@/actions/tools/recordSponsoredClick";
import { cn } from "@/components/lib/utils";
import { actionUnreachable } from "@/utils/actionUnreachable";
import { answerOrThrow } from "@abonten/core/envelopeFailure";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useToolPrograms } from "../hooks/useToolPrograms";
import AnnouncementCard from "../molecules/AnnouncementCard";
import { rememberedAreaPosition } from "../rememberedArea";
import { toolKeys } from "../toolKeys";

/**
 * Boosted updates near the reader (docs/architecture/business-tools.md),
 * as one row of cards labelled Sponsored in Explore and For you.
 * Each card shown counts an impression on the server, so the answer is
 * kept for a few minutes rather than asked again on every visit; opening
 * one counts a click. Nothing shows while announcements are off for the
 * visitor, while it loads, when there are none or when the read failed.
 *
 * Explore passes the area being explored; For you passes nothing and the
 * area the visitor last explored is used (or their market without one).
 */
export default function SponsoredRow({
  lat,
  lng,
  className,
}: {
  lat?: number | null;
  lng?: number | null;
  className?: string;
}) {
  // The remembered area is read once the page is in the browser.
  const [remembered, setRemembered] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [rememberedRead, setRememberedRead] = useState(false);
  useEffect(() => {
    setRemembered(rememberedAreaPosition());
    setRememberedRead(true);
  }, []);
  const given = lat != null && lng != null;
  const area = given ? { lat, lng } : remembered;
  const areaReady = given || rememberedRead;

  const { programs, ready } = useToolPrograms();
  const on = ready && programs.announcements.enabled;
  const query = useQuery({
    queryKey: toolKeys.sponsored(area?.lat ?? null, area?.lng ?? null),
    enabled: on && areaReady,
    queryFn: async () => {
      const res = answerOrThrow(
        await getSponsoredAnnouncements({
          lat: area?.lat ?? null,
          lng: area?.lng ?? null,
          limit: 3,
        }),
      );
      if (res.status !== 200) throw new Error(res.message);
      return res.data;
    },
    staleTime: 5 * 60 * 1000,
  });
  const items = query.data ?? [];
  if (!on || items.length === 0) return null;

  return (
    <div
      className={cn(
        "-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1",
        className,
      )}
    >
      {items.map((item) => (
        <AnnouncementCard
          key={item.boostId}
          update={item}
          sponsored
          onOpen={() => {
            void recordSponsoredClick({ boostId: item.boostId }).catch(
              actionUnreachable,
            );
          }}
          className={cn(
            "shrink-0 snap-start",
            items.length === 1 ? "w-full" : "w-[85%] sm:w-80",
          )}
        />
      ))}
    </div>
  );
}
