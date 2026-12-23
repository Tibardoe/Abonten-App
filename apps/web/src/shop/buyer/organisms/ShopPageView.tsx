"use client";

import { getShopPage } from "@/actions/shop/getShopPage";
import { Button } from "@/components/ui/button";
import { SectionTitle } from "@/components/ui/typography";
import { useToast } from "@/hooks/useToast";
import { actionUnreachable } from "@/utils/actionUnreachable";
import type { ShopPage, ShopProductView } from "@abonten/types/shopType";
import { useTranslations } from "next-intl";
import { useState } from "react";
import CartButton from "../molecules/CartButton";
import ShopHeaderCard from "../molecules/ShopHeaderCard";
import ShopProductGrid from "../molecules/ShopProductGrid";

// A shop's page (docs/architecture/shop.md): the shop, then its
// products. A shop whose every product is a menu item reads as a menu.
export default function ShopPageView({ initial }: { initial: ShopPage }) {
  const t = useTranslations("shop");
  const toast = useToast();
  const { shop } = initial;
  const [items, setItems] = useState<ShopProductView[]>(initial.products.items);
  const [cursor, setCursor] = useState(initial.products.nextCursor);
  const [loadingMore, setLoadingMore] = useState(false);

  const menuOnly = items.length > 0 && items.every((p) => !p.sellOnline);

  const loadMore = async () => {
    if (!cursor) return;
    setLoadingMore(true);
    const res = await getShopPage({ slug: shop.slug, cursor }).catch(
      actionUnreachable,
    );
    setLoadingMore(false);
    if (res.status !== 200 || !("data" in res) || !res.data) {
      toast.error(res.message ?? t("couldNotLoad"));
      return;
    }
    setItems((prev) => [...prev, ...res.data.products.items]);
    setCursor(res.data.products.nextCursor);
  };

  return (
    <div className="flex flex-col gap-6">
      <ShopHeaderCard shop={shop} menuOnly={menuOnly} />

      <section className="space-y-3">
        <SectionTitle>
          {menuOnly ? t("menuHeading") : t("productsHeading")}
        </SectionTitle>
        {items.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            {t("noProducts")}
          </p>
        ) : (
          <ShopProductGrid products={items} priorityCount={4} />
        )}
        {cursor ? (
          <div className="flex justify-center">
            <Button
              variant="outline"
              disabled={loadingMore}
              onClick={() => void loadMore()}
            >
              {loadingMore ? t("loading") : t("loadMore")}
            </Button>
          </div>
        ) : null}
      </section>

      <CartButton />
    </div>
  );
}
