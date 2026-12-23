"use client";

import { formatMoney } from "@abonten/core/money/formatMoney";
import type { ShopProductView } from "@abonten/types/shopType";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import Link from "next/link";
import { productHref, shopPhotoSrc } from "../shopImages";

// One product in a grid (Explore › Shop, a shop's page, a place's Shop, an
// event's Extras): its photo, name, price ("from" when its options cost
// different amounts), and whether it is a menu item or sold out.
export default function ShopProductCard({
  product,
  showShop = false,
  priority = false,
}: {
  product: ShopProductView;
  /** Name the shop under the product (lists across shops). */
  showShop?: boolean;
  priority?: boolean;
}) {
  const t = useTranslations("shop");
  const locale = useLocale();
  const price = formatMoney(
    { amountMinor: product.minPriceMinor, currency: product.currency },
    { locale, trimZeroFraction: true },
  );
  const fromPrice =
    product.hasOptions && product.minPriceMinor !== product.priceMinor;

  return (
    <Link
      href={productHref(product.shopSlug, product.id)}
      className="group flex w-full flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="relative aspect-square w-full overflow-hidden bg-muted">
        <Image
          src={shopPhotoSrc(product.photos[0], 320, 320)}
          alt={product.name}
          fill
          sizes="(min-width: 1024px) 240px, (min-width: 640px) 33vw, 50vw"
          className="object-cover transition-transform group-hover:scale-[1.02]"
          priority={priority}
        />
        <div className="absolute left-2 top-2 flex flex-wrap gap-1">
          {!product.sellOnline ? (
            <span className="rounded-full bg-background/90 px-2 py-0.5 text-[11px] font-medium">
              {t("menuOnly")}
            </span>
          ) : null}
          {product.sellOnline && !product.inStock ? (
            <span className="rounded-full bg-background/90 px-2 py-0.5 text-[11px] font-medium text-destructive">
              {t("soldOut")}
            </span>
          ) : null}
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-0.5 p-3">
        <p className="line-clamp-2 text-sm font-medium">{product.name}</p>
        <p className="text-sm font-semibold tabular-nums">
          {fromPrice ? t("fromPrice", { price }) : price}
        </p>
        {showShop ? (
          <p className="truncate text-xs text-muted-foreground">
            {product.shopName}
          </p>
        ) : null}
        {showShop && product.distanceKm != null ? (
          <p className="text-xs text-muted-foreground">
            {product.distanceKm < 1
              ? t("distanceUnderOne")
              : t("distanceKm", { km: product.distanceKm })}
          </p>
        ) : null}
      </div>
    </Link>
  );
}
