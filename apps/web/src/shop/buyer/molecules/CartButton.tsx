"use client";

import { formatMoney } from "@abonten/core/money/formatMoney";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { IoBagHandleOutline } from "react-icons/io5";
import { cartCount, cartSubtotalMinor, useShopCart } from "../cartStore";
import { checkoutHref } from "../shopImages";

// "View cart" pinned to the bottom of a shop's and a product's page while
// the cart has something in it (from any shop: it goes to that shop's
// checkout, since an order is from one shop).
export default function CartButton() {
  const t = useTranslations("shop");
  const locale = useLocale();
  const { cart } = useShopCart();
  const count = cartCount(cart);
  if (!cart || count === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-30 flex justify-center px-4 md:bottom-6">
      <Link
        href={checkoutHref(cart.shopSlug)}
        className="pointer-events-auto inline-flex items-center gap-3 rounded-full bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground shadow-lg transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        <IoBagHandleOutline className="text-lg" aria-hidden />
        <span>{t("viewCart")}</span>
        <span className="rounded-full bg-primary-foreground/15 px-2 py-0.5 text-xs">
          {t("cartCount", { count })}
        </span>
        <span className="tabular-nums">
          {formatMoney(
            { amountMinor: cartSubtotalMinor(cart), currency: cart.currency },
            { locale },
          )}
        </span>
      </Link>
    </div>
  );
}
