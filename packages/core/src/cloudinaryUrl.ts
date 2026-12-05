const CLOUDINARY_BASE_URL = "https://res.cloudinary.com/abonten/image/upload/";

type CloudinaryImageOptions = {
  /** Rendered width in CSS px. A transformation is requested at 2x this for retina. */
  width: number;
  /** Rendered height in CSS px, if the image is cropped to a fixed box (e.g. an avatar). */
  height?: number;
  /**
   * Skip q_auto/f_auto lossy compression — for images where exactness
   * matters more than payload size (namely QR codes, where compression
   * artifacts on the fine pixel pattern risk making it unscannable).
   */
  lossless?: boolean;
  /**
   * Image Cloudinary serves instead when this one no longer exists (its
   * `d_` parameter): a public id with ":" for "/" and a format extension.
   * Defaults to the neutral branded placeholder; QR codes (`lossless`) get
   * none, because a placeholder must never stand in for a scannable code.
   */
  fallback?: string | null;
  /**
   * A fixed format instead of `f_auto`, for a reader that is not a browser:
   * the website's share-image renderer can draw only PNG and JPEG, and
   * `f_auto` may answer it with WebP or AVIF.
   */
  format?: "jpg" | "png";
  /**
   * A heavily blurred copy, for a backdrop behind the image itself (the
   * event page's poster stage). Blurred by Cloudinary, so a small width is
   * enough: the browser or phone only stretches a few kilobytes.
   */
  blur?: boolean;
};

/**
 * The neutral branded placeholder, uploaded 2026-09-26. Fourteen past events
 * lost their flyer files before the draft clean-up was fixed; without this
 * they rendered as broken images on every card, ticket and receipt that
 * showed them. The file is drawn by apps/web/scripts/gen-brand-assets.mjs
 * (the new mark on a Night square) and replaced in place with
 * apps/web/scripts/upload-image-fallback.mjs — the id never changes, so apps
 * already installed pick up a new placeholder without a release.
 */
export const IMAGE_FALLBACK_ID = "branding:image-fallback.png";

/**
 * Builds a Cloudinary delivery URL with a size/quality transformation, so
 * the origin serves an appropriately-sized asset instead of the full
 * original (flyers in particular can be far larger than any card/hero
 * actually renders them at). `q_auto,f_auto` lets Cloudinary pick the best
 * quality/format (e.g. WebP/AVIF) for the requesting browser.
 */
export function buildCloudinaryUrl(
  publicId: string | null | undefined,
  version: string | number | null | undefined,
  {
    width,
    height,
    lossless = false,
    fallback,
    format,
    blur = false,
  }: CloudinaryImageOptions,
): string {
  const targetWidth = Math.round(width * 2); // 2x for retina displays
  const transformParts = lossless
    ? []
    : ["q_auto", format ? `f_${format}` : "f_auto"];
  if (lossless && format) transformParts.push(`f_${format}`);
  transformParts.push(`w_${targetWidth}`);

  if (height) {
    transformParts.push(`h_${Math.round(height * 2)}`, "c_fill");
  } else {
    transformParts.push("c_limit");
  }
  if (blur) transformParts.push("e_blur:1200");

  const defaultImage =
    fallback === undefined ? (lossless ? null : IMAGE_FALLBACK_ID) : fallback;
  if (defaultImage) transformParts.push(`d_${defaultImage}`);

  return `${CLOUDINARY_BASE_URL}${transformParts.join(",")}/v${version}/${publicId}.jpg`;
}

/** The shared "no photo yet" avatar every surface falls back to. */
export const DEFAULT_AVATAR = {
  publicId: "AnonymousProfile_rn6qez",
  version: "1743533914",
} as const;

/**
 * A person's avatar at a size, or the default avatar when they have none —
 * never a `/vnull/null.jpg` URL that 404s.
 */
export function buildAvatarUrl(
  publicId: string | null | undefined,
  version: string | number | null | undefined,
  options: CloudinaryImageOptions,
): string {
  // A photo that has since been deleted falls back to the same default
  // avatar as having none, not to the generic placeholder.
  const withDefault = {
    fallback: `${DEFAULT_AVATAR.publicId}.jpg`,
    ...options,
  };
  return publicId
    ? buildCloudinaryUrl(publicId, version ?? 1, withDefault)
    : buildCloudinaryUrl(
        DEFAULT_AVATAR.publicId,
        DEFAULT_AVATAR.version,
        withDefault,
      );
}
