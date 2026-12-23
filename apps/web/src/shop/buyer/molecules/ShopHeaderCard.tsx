"use client";

import ReportButton from "@/components/atoms/ReportButton";
import { formatPercent } from "@abonten/core/i18n/format";
import { formatMoney } from "@abonten/core/money/formatMoney";
import { placePath, profilePath } from "@abonten/core/seo/paths";
import type { ShopPublic } from "@abonten/types/shopType";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import Link from "next/link";
import {
  IoBicycleOutline,
  IoStorefrontOutline,
  IoTimeOutline,
} from "react-icons/io5";
import { shopPhotoSrc } from "../shopImages";

// A shop's header: who sells, where to collect, whether they deliver and
// for how much, and whether orders are open now. The service fee is said
// up front (BT1: the buyer pays it on top).
export default function ShopHeaderCard({
  shop,
  menuOnly,
}: {
  shop: ShopPublic;
  /** Every product is a menu item: the shop reads as a menu. */
  menuOnly: boolean;
}) {
  const t = useTranslations("shop");
  const locale = useLocale();
  const fee = formatMoney(
    { amountMinor: shop.deliveryFeeMinor, currency: shop.currency },
    { locale, trimZeroFraction: true },
  );

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card p-4 text-card-foreground md:p-6">
      <div className="flex items-start gap-4">
        <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-muted md:h-20 md:w-20">
          <Image
            src={shopPhotoSrc(shop.image, 80, 80)}
            alt=""
            fill
            sizes="80px"
            className="object-cover"
          />
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <h1 className="text-xl font-bold text-balance md:text-2xl">
            {shop.name}
          </h1>
          {shop.sellerName ? (
            <p className="text-sm text-muted-foreground">
              {shop.sellerUsername ? (
                <Link
                  href={profilePath(shop.sellerUsername)}
                  className="hover:underline"
                >
                  {t("shopBy", { seller: shop.sellerName })}
                </Link>
              ) : (
                t("shopBy", { seller: shop.sellerName })
              )}
            </p>
          ) : null}
          {shop.placeName && shop.placeSlug ? (
            <p className="text-sm">
              <Link
                href={placePath(shop.placeSlug)}
                className="font-medium text-primary hover:underline"
              >
                {t("atPlace", { place: shop.placeName })}
              </Link>
            </p>
          ) : null}
        </div>
        <ReportButton
          targetType="shop"
          targetId={shop.id}
          targetLabel={shop.name}
          ownerId={shop.accountId}
          variant="icon"
        />
      </div>

      {shop.about ? (
        <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
          {shop.about}
        </p>
      ) : null}

      {menuOnly ? (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm">{t("menuNote")}</p>
      ) : (
        <ul className="space-y-2 text-sm">
          {shop.pickupEnabled ? (
            <li className="flex gap-2">
              <IoStorefrontOutline
                className="mt-0.5 shrink-0 text-muted-foreground"
                aria-hidden
              />
              <span>
                {shop.pickupAddress
                  ? t("pickupAt", { address: shop.pickupAddress })
                  : t("pickupAvailable")}
                {shop.pickupInstructions ? (
                  <span className="block text-xs text-muted-foreground">
                    {shop.pickupInstructions}
                  </span>
                ) : null}
              </span>
            </li>
          ) : null}
          {shop.deliveryEnabled ? (
            <li className="flex gap-2">
              <IoBicycleOutline
                className="mt-0.5 shrink-0 text-muted-foreground"
                aria-hidden
              />
              <span>
                {shop.deliveryFeeMinor > 0
                  ? t("deliveryFor", { fee })
                  : t("deliveryFree")}
                {shop.deliveryAreas ? (
                  <span className="block text-xs text-muted-foreground">
                    {t("deliveryAreas", { areas: shop.deliveryAreas })}
                  </span>
                ) : null}
                {shop.deliveryNote ? (
                  <span className="block text-xs text-muted-foreground">
                    {shop.deliveryNote}
                  </span>
                ) : null}
              </span>
            </li>
          ) : null}
          {shop.readyMinutes ? (
            <li className="flex gap-2">
              <IoTimeOutline
                className="mt-0.5 shrink-0 text-muted-foreground"
                aria-hidden
              />
              <span>{t("readyIn", { minutes: shop.readyMinutes })}</span>
            </li>
          ) : null}
        </ul>
      )}

      {!menuOnly && !shop.takingOrders ? (
        <p className="rounded-lg border border-warning/50 bg-warning/5 px-3 py-2 text-sm">
          {t("notTakingOrders")}
        </p>
      ) : null}
      {!menuOnly && shop.takingOrders && shop.serviceFeeRate > 0 ? (
        <p className="text-xs text-muted-foreground">
          {t("serviceFeeNote", {
            rate: formatPercent(shop.serviceFeeRate * 100, locale, {
              maximumFractionDigits: 2,
            }),
          })}
        </p>
      ) : null}
    </section>
  );
}
