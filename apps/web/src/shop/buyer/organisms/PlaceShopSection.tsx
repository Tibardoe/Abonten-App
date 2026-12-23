"use client";

import { getPlaceShop } from "@/actions/shop/getPlaceShop";
import { answerOrThrow } from "@abonten/core/envelopeFailure";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import Link from "next/link";
import ShopProductGrid from "../molecules/ShopProductGrid";
import { shopHref } from "../shopImages";
import { useShopProgram } from "../useShopProgram";

const PREVIEW = 8;

// A place's Shop, or its Menu when nothing is sold online (docs/
// architecture/shop.md), on the place's page. Hidden while the Shop is
// off for the visitor, while it loads, when the place has no shop, and when
// the read failed (a page section says nothing rather than "no shop").
export default function PlaceShopSection({ placeId }: { placeId: string }) {
  const t = useTranslations("shop");
  const { program, ready } = useShopProgram();
  const query = useQuery({
    queryKey: ["shop", "place", placeId],
    enabled: ready && program.enabled,
    queryFn: async () => {
      const res = answerOrThrow(await getPlaceShop({ placeId }));
      if (res.status !== 200) throw new Error(res.message);
      return res.data;
    },
  });
  const page = query.data;
  if (!ready || !program.enabled || !page) return null;
  const items = page.products.items;
  if (items.length === 0) return null;
  const menuOnly = items.every((p) => !p.sellOnline);

  return (
    <div className="space-y-4 rounded-xl bg-card p-4 text-card-foreground shadow-sm md:p-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold md:text-xl">
          {menuOnly ? t("placeMenuTitle") : t("placeShopTitle")}
        </h2>
        <Link
          href={shopHref(page.shop.slug)}
          className="shrink-0 text-sm font-medium text-primary hover:underline"
        >
          {t("seeWholeShop")}
        </Link>
      </div>
      {!menuOnly && !page.shop.takingOrders ? (
        <p className="text-sm text-muted-foreground">{t("notTakingOrders")}</p>
      ) : null}
      <ShopProductGrid products={items.slice(0, PREVIEW)} />
    </div>
  );
}
