import { buildCloudinaryUrl } from "@abonten/core/cloudinaryUrl";
import { formatMoney } from "@abonten/core/money/formatMoney";
import type { ShopPhoto } from "@abonten/types/shopType";
import { useLocale } from "@abonten/ui-native/i18n";
import { useCallback } from "react";

// Small shared pieces of the buyer's Shop screens.

/** A shop photo's address at a size (Cloudinary; the branded fallback). */
export function shopPhotoUrl(
  photo: ShopPhoto | null | undefined,
  width: number,
  height?: number,
): string | null {
  if (!photo?.publicId) return null;
  return buildCloudinaryUrl(photo.publicId, photo.version ?? 1, {
    width,
    height,
  });
}

/** Writes a minor-unit amount in the app's language. */
export function useSayMoney(currency: string | null | undefined) {
  const { locale } = useLocale();
  return useCallback(
    (amountMinor: number) =>
      currency ? formatMoney({ amountMinor, currency }, { locale }) : "",
    [currency, locale],
  );
}

const SITE = "https://abontenhub.com";

/** A shop's public address, for sharing. */
export function shopShareUrl(slug: string): string {
  return `${SITE}/shop/${encodeURIComponent(slug)}`;
}

/** An item's public address, for sharing. */
export function shopItemShareUrl(slug: string, productId: string): string {
  return `${SITE}/shop/${encodeURIComponent(slug)}/item/${productId}`;
}
