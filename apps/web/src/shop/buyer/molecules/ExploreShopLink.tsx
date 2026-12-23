import { getShopProgram } from "@/actions/shop/getShopProgram";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { IoBagHandleOutline, IoChevronForward } from "react-icons/io5";

// Explore's way into the Shop (docs/architecture/shop.md): products
// near the area being explored. Shown once the Shop is open to the visitor
// (asked on the server while the page streams, not from the browser).
export default async function ExploreShopLink({
  lat,
  lng,
}: {
  lat: number | null;
  lng: number | null;
}) {
  const { data: program } = await getShopProgram();
  if (!program.enabled) return null;
  const t = await getTranslations("shop");
  const href =
    lat != null && lng != null
      ? `/shop?${new URLSearchParams({ lat: String(lat), lng: String(lng) }).toString()}`
      : "/shop";

  return (
    <Link
      href={href}
      className="my-3 flex items-center gap-3 rounded-xl border border-border bg-card p-4 text-card-foreground transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
        <IoBagHandleOutline className="text-xl" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{t("exploreShopCta")}</span>
        <span className="block text-sm text-muted-foreground">
          {t("exploreShopBody")}
        </span>
      </span>
      <IoChevronForward
        className="shrink-0 text-muted-foreground"
        aria-hidden
      />
    </Link>
  );
}
