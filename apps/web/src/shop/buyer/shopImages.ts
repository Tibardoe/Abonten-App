import { buildCloudinaryUrl } from "@abonten/core/cloudinaryUrl";
import type { ShopPhoto } from "@abonten/types/shopType";

/**
 * A shop or product photo at a size (with the branded placeholder when the
 * photo is gone). An upload without a stored version still resolves: the
 * version only busts caches.
 */
export function shopPhotoSrc(
  photo: ShopPhoto | null | undefined,
  width: number,
  height?: number,
): string {
  return buildCloudinaryUrl(photo?.publicId ?? null, photo?.version ?? "1", {
    width,
    height,
  });
}

/** Where a product lives on the website. */
export function productHref(shopSlug: string, productId: string): string {
  return `/shop/${shopSlug}/item/${productId}`;
}

/** A shop's own page. */
export function shopHref(shopSlug: string): string {
  return `/shop/${shopSlug}`;
}

/** A shop's checkout (cart + payment). */
export function checkoutHref(shopSlug: string): string {
  return `/shop/${shopSlug}/checkout`;
}

/** One of the buyer's orders. */
export function orderHref(code: string): string {
  return `/orders/${code}`;
}
