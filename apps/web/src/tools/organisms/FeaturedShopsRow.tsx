"use client";

import { getFeaturedShops } from "@/actions/tools/getFeaturedShops";
import { shopHref, shopPhotoSrc } from "@/shop/buyer/shopImages";
import { answerOrThrow } from "@abonten/core/envelopeFailure";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import Image from "next/image";
import Link from "next/link";
import { useToolPrograms } from "../hooks/useToolPrograms";
import { toolKeys } from "../toolKeys";

/**
 * The Featured row at the top of Shop (docs/architecture/business-tools.md):
 * shops that paid to be shown there, nearest first. Says that they
 * paid. Hidden while paid tools are off for the visitor, while it loads,
 * when none run here and when the read failed.
 */
export default function FeaturedShopsRow({
  lat,
  lng,
  enabled = true,
}: {
  lat: number | null;
  lng: number | null;
  /** False until the page knows which area it is about. */
  enabled?: boolean;
}) {
  const t = useTranslations("tools");
  const { programs, ready } = useToolPrograms();
  const on = ready && programs.paidTools.enabled;
  const query = useQuery({
    queryKey: toolKeys.featuredShops(lat, lng),
    enabled: on && enabled,
    queryFn: async () => {
      const res = answerOrThrow(await getFeaturedShops({ lat, lng, limit: 6 }));
      if (res.status !== 200) throw new Error(res.message);
      return res.data;
    },
    staleTime: 5 * 60 * 1000,
  });
  const shops = query.data ?? [];
  if (!on || shops.length === 0) return null;

  return (
    <section aria-labelledby="featured-shops" className="space-y-2">
      <div>
        <h2 id="featured-shops" className="font-semibold">
          {t("public.featuredShopsTitle")}
        </h2>
        <p className="text-xs text-muted-foreground">
          {t("public.featuredShopsNote")}
        </p>
      </div>
      <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1">
        {shops.map((shop) => {
          const photo = shop.image ?? shop.productPhotos[0] ?? null;
          return (
            <li key={shop.shopId} className="w-44 shrink-0 snap-start">
              <Link
                href={shopHref(shop.slug)}
                className="block space-y-2 rounded-xl border border-border bg-card p-2 text-card-foreground transition-colors hover:bg-accent/50"
              >
                <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-muted">
                  <Image
                    src={shopPhotoSrc(photo, 352, 352)}
                    alt=""
                    fill
                    sizes="176px"
                    className="object-cover"
                  />
                </div>
                <div className="px-1 pb-1">
                  <p className="truncate text-sm font-semibold">{shop.name}</p>
                  {shop.placeName ? (
                    <p className="truncate text-xs text-muted-foreground">
                      {shop.placeName}
                    </p>
                  ) : null}
                  {shop.distanceKm != null ? (
                    <p className="text-xs text-muted-foreground">
                      {shop.distanceKm < 1
                        ? t("public.distanceUnderOne")
                        : t("public.distanceKm", {
                            km: Math.round(shop.distanceKm),
                          })}
                    </p>
                  ) : null}
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
