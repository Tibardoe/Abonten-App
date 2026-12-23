"use client";

import ReportButton from "@/components/atoms/ReportButton";
import PhotoStrip from "@/components/molecules/PhotoStrip";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/hooks/useConfirm";
import { useToast } from "@/hooks/useToast";
import { formatMoney } from "@abonten/core/money/formatMoney";
import { eventPath } from "@abonten/core/seo/paths";
import type {
  ShopOptionView,
  ShopProductDetail,
} from "@abonten/types/shopType";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import Link from "next/link";
import { useId, useState } from "react";
import { IoAdd, IoRemove } from "react-icons/io5";
import { useShopCart } from "../cartStore";
import CartButton from "../molecules/CartButton";
import { shopHref, shopPhotoSrc } from "../shopImages";

// One product (docs/architecture/shop.md): its photos, what it is,
// its options, how many, and "Add to cart" when it is sold online and the
// shop takes orders. A menu item shows its price and is never put in a cart.
export default function ProductView({ detail }: { detail: ShopProductDetail }) {
  const t = useTranslations("shop");
  const locale = useLocale();
  const toast = useToast();
  const confirm = useConfirm();
  const { add, cart } = useShopCart();
  const optionsId = useId();
  const { product, shop } = detail;
  const options = product.options ?? [];

  const firstInStock = options.find((o) => o.inStock) ?? null;
  const [optionId, setOptionId] = useState<string | null>(
    firstInStock?.id ?? null,
  );
  const option: ShopOptionView | null =
    options.find((o) => o.id === optionId) ?? null;
  const [quantity, setQuantity] = useState(1);

  const unitMinor = option?.priceMinor ?? product.priceMinor;
  const say = (amountMinor: number) =>
    formatMoney({ amountMinor, currency: product.currency }, { locale });

  const stockLeft = options.length > 0 ? (option?.stock ?? null) : null;
  const maxQuantity = Math.max(
    1,
    Math.min(product.maxPerOrder ?? 100, stockLeft ?? 100, 100),
  );
  const canOrder =
    product.sellOnline &&
    shop.takingOrders &&
    (options.length > 0 ? !!option?.inStock : product.inStock);

  const addToCart = async () => {
    if (!canOrder) return;
    const line = {
      productId: product.id,
      optionId: option?.id ?? null,
      quantity,
      name: product.name,
      optionName: option?.name ?? null,
      unitMinor,
      photo: product.photos[0] ?? null,
      maxPerOrder: product.maxPerOrder,
    };
    const target = {
      shopId: shop.id,
      shopSlug: shop.slug,
      shopName: shop.name,
      currency: shop.currency,
    };
    if (add(target, line)) {
      toast.success(t("addedToCart"));
      return;
    }
    const ok = await confirm({
      title: t("replaceCartTitle"),
      message: t("replaceCartBody", { shop: cart?.shopName ?? "" }),
      confirmLabel: t("replaceCartConfirm"),
      cancelLabel: t("keepCart"),
    });
    if (!ok) return;
    add(target, line, { replace: true });
    toast.success(t("addedToCart"));
  };

  return (
    <div className="flex flex-col gap-6">
      <nav className="text-sm">
        <Link
          href={shopHref(shop.slug)}
          className="font-medium text-primary hover:underline"
        >
          {shop.name}
        </Link>
      </nav>

      <div className="grid gap-6 md:grid-cols-2">
        <div>
          {product.photos.length > 1 ? (
            <PhotoStrip
              bleed={false}
              photos={product.photos.map((photo, index) => ({
                id: `${photo.publicId}-${index}`,
                public_id: photo.publicId,
                version: photo.version ?? "1",
                alt: t("photoOf", { name: product.name }),
              }))}
            />
          ) : (
            <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-muted">
              <Image
                src={shopPhotoSrc(product.photos[0], 600, 600)}
                alt={t("photoOf", { name: product.name })}
                fill
                priority
                sizes="(min-width: 768px) 50vw, 100vw"
                className="object-cover"
              />
            </div>
          )}
        </div>

        <div className="space-y-5">
          <div className="space-y-2">
            <div className="flex items-start justify-between gap-3">
              <h1 className="text-xl font-bold text-balance md:text-2xl">
                {product.name}
              </h1>
              <ReportButton
                targetType="shop_product"
                targetId={product.id}
                targetLabel={product.name}
                ownerId={shop.accountId}
                variant="icon"
              />
            </div>
            <p className="text-lg font-semibold tabular-nums">
              {say(unitMinor)}
            </p>
            <p className="text-xs text-muted-foreground">
              {t(`category.${product.category}`)}
            </p>
          </div>

          {product.description ? (
            <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
              {product.description}
            </p>
          ) : null}

          {product.pickupAtEvent ? (
            <div className="space-y-1 rounded-lg bg-muted px-3 py-2 text-sm">
              <p>
                {detail.event
                  ? t("pickupAtNamedEvent", { title: detail.event.title })
                  : t("pickupAtEventNote")}
              </p>
              {detail.event ? (
                <Link
                  href={eventPath(detail.event.code)}
                  className="font-medium text-primary underline-offset-4 hover:underline"
                >
                  {t("seeTheEvent")}
                </Link>
              ) : null}
            </div>
          ) : null}

          {!product.sellOnline ? (
            <p className="rounded-lg bg-muted px-3 py-2 text-sm">
              {t("menuItemNote")}
            </p>
          ) : (
            <>
              {options.length > 0 ? (
                <fieldset className="space-y-2">
                  <legend id={optionsId} className="mb-1 text-sm font-medium">
                    {t("optionsLegend")}
                  </legend>
                  {options.map((o) => (
                    <label
                      key={o.id}
                      className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
                        optionId === o.id
                          ? "border-primary bg-primary/5"
                          : "border-border"
                      } ${o.inStock ? "" : "cursor-not-allowed opacity-60"}`}
                    >
                      <span className="flex items-center gap-3">
                        <input
                          type="radio"
                          name={optionsId}
                          checked={optionId === o.id}
                          disabled={!o.inStock}
                          onChange={() => {
                            setOptionId(o.id);
                            setQuantity(1);
                          }}
                        />
                        {o.name}
                      </span>
                      <span className="flex items-center gap-2 tabular-nums">
                        {o.inStock ? null : (
                          <span className="text-xs text-destructive">
                            {t("soldOut")}
                          </span>
                        )}
                        {say(o.priceMinor ?? product.priceMinor)}
                      </span>
                    </label>
                  ))}
                </fieldset>
              ) : null}

              {canOrder ? (
                <div className="space-y-2">
                  <p className="text-sm font-medium">{t("quantity")}</p>
                  <div className="flex items-center gap-3">
                    <Button
                      variant="outline"
                      size="icon"
                      aria-label={t("fewer")}
                      disabled={quantity <= 1}
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    >
                      <IoRemove />
                    </Button>
                    <span
                      className="w-8 text-center text-base font-semibold tabular-nums"
                      aria-live="polite"
                    >
                      {quantity}
                    </span>
                    <Button
                      variant="outline"
                      size="icon"
                      aria-label={t("more")}
                      disabled={quantity >= maxQuantity}
                      onClick={() =>
                        setQuantity((q) => Math.min(maxQuantity, q + 1))
                      }
                    >
                      <IoAdd />
                    </Button>
                  </div>
                  {product.maxPerOrder != null ? (
                    <p className="text-xs text-muted-foreground">
                      {t("maxPerOrderNote", { max: product.maxPerOrder })}
                    </p>
                  ) : null}
                </div>
              ) : null}

              {!shop.takingOrders ? (
                <p className="rounded-lg border border-warning/50 bg-warning/5 px-3 py-2 text-sm">
                  {t("notTakingOrders")}
                </p>
              ) : !canOrder ? (
                <p className="text-sm font-medium text-destructive">
                  {t("soldOut")}
                </p>
              ) : (
                <Button
                  className="w-full"
                  size="lg"
                  onClick={() => void addToCart()}
                >
                  {t("addToCartFor", { price: say(unitMinor * quantity) })}
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      <CartButton />
    </div>
  );
}
