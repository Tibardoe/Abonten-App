import { cn } from "@/components/lib/utils";
import { buildCloudinaryUrl } from "@abonten/core/cloudinaryUrl";
import type { ShopPhoto } from "@abonten/types/shopType";
import Image from "next/image";
import { IoImageOutline } from "react-icons/io5";

/** A shop or item photo in a square box, or a quiet placeholder. */
export default function ShopPhotoImage({
  photo,
  alt,
  size,
  className,
}: {
  photo: ShopPhoto | null | undefined;
  alt: string;
  /** Rendered size in CSS pixels (the image is fetched at twice that). */
  size: number;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "relative shrink-0 overflow-hidden rounded-md bg-muted",
        className,
      )}
      style={{ width: size, height: size }}
    >
      {photo ? (
        <Image
          src={buildCloudinaryUrl(photo.publicId, photo.version ?? null, {
            width: size,
            height: size,
          })}
          alt={alt}
          fill
          sizes={`${size}px`}
          className="object-cover"
        />
      ) : (
        <IoImageOutline
          aria-hidden
          className="absolute inset-0 m-auto text-xl text-muted-foreground"
        />
      )}
    </div>
  );
}
