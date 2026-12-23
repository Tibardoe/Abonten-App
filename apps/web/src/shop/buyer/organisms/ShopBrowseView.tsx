"use client";

import { browseShopProducts } from "@/actions/shop/browseShopProducts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import FeaturedShopsRow from "@/tools/organisms/FeaturedShopsRow";
import { readExploreArea } from "@/utils/exploreArea";
import { answerOrThrow } from "@abonten/core/envelopeFailure";
import { SHOP_CATEGORIES } from "@abonten/core/shop/rules";
import type { ShopCategory, ShopProductPage } from "@abonten/types/shopType";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { IoSearchOutline } from "react-icons/io5";
import CartButton from "../molecules/CartButton";
import ShopProductGrid from "../molecules/ShopProductGrid";
import { useShopProgram } from "../useShopProgram";

// Shop in Explore (docs/architecture/shop.md): products near the
// reader (the area they last explored, or ?lat&lng), by category, or a
// search. Only what the listing rule lets anyone see comes back.

function areaFromExplore(): { lat: number; lng: number } | null {
  const remembered = readExploreArea();
  if (!remembered) return null;
  const query = remembered.split("?")[1];
  if (!query) return null;
  const params = new URLSearchParams(query);
  const lat = Number(params.get("lat"));
  const lng = Number(params.get("lng"));
  return params.get("lat") &&
    params.get("lng") &&
    Number.isFinite(lat) &&
    Number.isFinite(lng)
    ? { lat, lng }
    : null;
}

export default function ShopBrowseView() {
  const t = useTranslations("shop");
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const searchId = useId();
  const { program, ready, isError: programError, refetch } = useShopProgram();

  const categoryParam = params.get("category");
  const category = (SHOP_CATEGORIES as readonly string[]).includes(
    categoryParam ?? "",
  )
    ? (categoryParam as ShopCategory)
    : null;
  const query = params.get("q")?.trim() || null;
  const latParam = Number(params.get("lat"));
  const lngParam = Number(params.get("lng"));
  const fromQuery =
    params.get("lat") &&
    params.get("lng") &&
    Number.isFinite(latParam) &&
    Number.isFinite(lngParam)
      ? { lat: latParam, lng: lngParam }
      : null;

  // The remembered area is read once the page is in the browser.
  const [remembered, setRemembered] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [areaReady, setAreaReady] = useState(false);
  useEffect(() => {
    setRemembered(areaFromExplore());
    setAreaReady(true);
  }, []);
  const area = fromQuery ?? remembered;

  const [typed, setTyped] = useState(query ?? "");
  useEffect(() => setTyped(query ?? ""), [query]);

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const products = useInfiniteQuery({
    queryKey: [
      "shop",
      "browse",
      category,
      query,
      area?.lat ?? null,
      area?.lng ?? null,
    ],
    enabled: ready && program.enabled && areaReady,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }): Promise<ShopProductPage> => {
      const res = answerOrThrow(
        await browseShopProducts({
          category,
          query,
          lat: area?.lat ?? null,
          lng: area?.lng ?? null,
          cursor: pageParam,
        }),
      );
      if (res.status !== 200) throw new Error(res.message);
      return res.data;
    },
    getNextPageParam: (last) => last.nextCursor,
  });

  if (!ready && !programError) {
    return <BrowseSkeleton />;
  }
  if (programError) {
    return (
      <Problem message={t("couldNotLoad")} onRetry={() => void refetch()} />
    );
  }
  if (!program.enabled) {
    return (
      <div className="space-y-2 rounded-2xl border border-border p-6 text-center">
        <p className="font-semibold">{t("notAvailableTitle")}</p>
        <p className="text-sm text-muted-foreground">{t("notAvailableBody")}</p>
      </div>
    );
  }

  const items = products.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <div className="space-y-5">
      {/* Shops that paid to be featured here, nearest first. */}
      <FeaturedShopsRow
        lat={area?.lat ?? null}
        lng={area?.lng ?? null}
        enabled={areaReady}
      />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          setParam("q", typed.trim() || null);
        }}
        className="flex gap-2"
      >
        <label htmlFor={searchId} className="sr-only">
          {t("searchLabel")}
        </label>
        <div className="relative flex-1">
          <IoSearchOutline
            className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            id={searchId}
            type="search"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder={t("searchPlaceholder")}
            maxLength={120}
            className="pl-9"
          />
        </div>
        <Button type="submit" variant="outline">
          {t("search")}
        </Button>
      </form>

      <fieldset className="-mx-4 flex min-w-0 gap-2 overflow-x-auto border-0 px-4 pb-1">
        <legend className="sr-only">{t("categoriesLabel")}</legend>
        <CategoryChip
          label={t("allCategories")}
          selected={category === null}
          onClick={() => setParam("category", null)}
        />
        {SHOP_CATEGORIES.map((code) => (
          <CategoryChip
            key={code}
            label={t(`category.${code}`)}
            selected={category === code}
            onClick={() => setParam("category", code)}
          />
        ))}
      </fieldset>

      {products.isPending ? (
        <GridSkeleton />
      ) : products.isError ? (
        <Problem
          message={t("couldNotLoad")}
          onRetry={() => void products.refetch()}
        />
      ) : items.length === 0 ? (
        <div className="space-y-1 rounded-2xl border border-dashed border-border p-8 text-center">
          <p className="font-semibold">{t("nothingFound")}</p>
          <p className="text-sm text-muted-foreground">
            {t("nothingFoundBody")}
          </p>
        </div>
      ) : (
        <>
          <ShopProductGrid products={items} showShop priorityCount={4} />
          {products.hasNextPage ? (
            <div className="flex justify-center">
              <Button
                variant="outline"
                disabled={products.isFetchingNextPage}
                onClick={() => void products.fetchNextPage()}
              >
                {products.isFetchingNextPage ? t("loading") : t("loadMore")}
              </Button>
            </div>
          ) : null}
        </>
      )}

      <CartButton />
    </div>
  );
}

function CategoryChip({
  label,
  selected,
  onClick,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`shrink-0 rounded-full border px-4 py-1.5 text-sm transition-colors ${
        selected
          ? "border-primary bg-primary/10 font-semibold"
          : "border-border hover:bg-accent"
      }`}
    >
      {label}
    </button>
  );
}

function Problem({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  const t = useTranslations("shop");
  return (
    <div className="space-y-3 py-6 text-center text-muted-foreground">
      <p>{message}</p>
      <button type="button" className="font-medium underline" onClick={onRetry}>
        {t("tryAgain")}
      </button>
    </div>
  );
}

function GridSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: 8 }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: fixed placeholders.
        <Skeleton key={i} className="aspect-[3/4] w-full rounded-xl" />
      ))}
    </div>
  );
}

function BrowseSkeleton() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-10 w-full rounded-lg" />
      <Skeleton className="h-8 w-2/3 rounded-full" />
      <GridSkeleton />
    </div>
  );
}
