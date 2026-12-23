"use client";

import { getSellerShopHome } from "@/actions/shop/getSellerShopHome";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useActingContext } from "@/teams/useActingContext";
import { answerOrThrow } from "@abonten/core/envelopeFailure";
import type { ShopManage } from "@abonten/types/shopType";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { FaChevronRight } from "react-icons/fa";
import {
  IoAddOutline,
  IoArrowBack,
  IoStorefrontOutline,
} from "react-icons/io5";
import ShopPhotoImage from "../atoms/ShopPhotoImage";
import ShopStatusBadge from "../atoms/ShopStatusBadge";
import { sellerShopKeys } from "../sellerShopKeys";
import ShopManager from "./ShopManager";
import ShopSettingsForm from "./ShopSettingsForm";

type Opening = {
  placeId: string | null;
  placeName: string | null;
  /** The currency the new shop will sell in. */
  currency: string;
};

/**
 * /manage/shop: the shops of the account being managed (its own shop and
 * one per place), where it could open one, and, once one is chosen (or
 * there is only one), that shop's manager.
 */
export default function SellerShopHome() {
  const t = useTranslations("shopSeller");
  const params = useSearchParams();
  const router = useRouter();
  const qc = useQueryClient();
  const acting = useActingContext();
  const shopParam = params.get("shop");
  const tabParam = params.get("tab");
  const [opening, setOpening] = useState<Opening | null>(null);

  const query = useQuery({
    queryKey: sellerShopKeys.home(),
    queryFn: async () => answerOrThrow(await getSellerShopHome()),
  });

  if (query.isPending) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-24 w-full rounded-lg" />
        <Skeleton className="h-24 w-full rounded-lg" />
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className="space-y-2 py-8 text-center text-sm text-muted-foreground">
        <p>{query.error.message || t("home.couldNotLoad")}</p>
        <button
          type="button"
          className="font-medium underline"
          onClick={() => void query.refetch()}
        >
          {t("common.tryAgain")}
        </button>
      </div>
    );
  }
  const res = query.data;
  if (res.status !== 200 || !("data" in res) || !res.data) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        {("message" in res && res.message) || t("home.couldNotLoad")}
      </p>
    );
  }
  const home = res.data;
  const { program } = home;
  const canManage = acting.can("shop.manage");
  const openChoices: Opening[] =
    canManage && program.enabled
      ? [
          ...(home.canOpenOwnShop
            ? [
                {
                  placeId: null,
                  placeName: null,
                  currency: home.ownShopCurrency,
                },
              ]
            : []),
          ...home.places.map((p) => ({
            placeId: p.id,
            placeName: p.name,
            currency: p.currency,
          })),
        ]
      : [];

  const opened = (shop: ShopManage) => {
    setOpening(null);
    qc.setQueryData(sellerShopKeys.shop(shop.id), {
      status: 200 as const,
      data: shop,
    });
    void qc.invalidateQueries({ queryKey: sellerShopKeys.home() });
    router.replace(`/manage/shop?shop=${shop.id}&tab=products`);
  };

  const banners = (
    <>
      {!program.enabled ? (
        <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">
          {home.shops.length > 0 ? t("home.offWithShops") : t("home.offBody")}
        </p>
      ) : null}
      {program.enabled && !program.sellingEnabled ? (
        <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">
          {t("home.sellingPaused")}
        </p>
      ) : null}
    </>
  );

  if (opening) {
    return (
      <div className="flex flex-col gap-5">
        <button
          type="button"
          onClick={() => setOpening(null)}
          className="flex items-center gap-1 self-start text-sm text-muted-foreground hover:text-foreground"
        >
          <IoArrowBack aria-hidden />
          {t("home.back")}
        </button>
        <div>
          <h2 className="text-lg font-bold">
            {opening.placeName
              ? t("home.openForPlace", { place: opening.placeName })
              : t("home.openOwn")}
          </h2>
          <p className="text-sm text-muted-foreground">{t("home.openIntro")}</p>
        </div>
        <ShopSettingsForm
          mode="create"
          placeId={opening.placeId}
          placeName={opening.placeName}
          currency={opening.currency}
          program={program}
          onSaved={opened}
          onCancel={() => setOpening(null)}
        />
      </div>
    );
  }

  const chosenId =
    shopParam ??
    (home.shops.length === 1 && openChoices.length === 0
      ? home.shops[0].id
      : null);
  const singleShop = home.shops.length === 1 ? home.shops[0] : null;

  if (chosenId || singleShop) {
    const id = chosenId ?? singleShop?.id ?? "";
    return (
      <div className="flex flex-col gap-5">
        {banners}
        {home.shops.length > 1 || (shopParam && home.shops.length !== 1) ? (
          <Link
            href="/manage/shop"
            className="flex items-center gap-1 self-start text-sm text-muted-foreground hover:text-foreground"
          >
            <IoArrowBack aria-hidden />
            {t("home.allShops")}
          </Link>
        ) : null}
        <ShopManager
          key={id}
          shopId={id}
          initial={home.shops.find((s) => s.id === id)}
          program={program}
        />
        {openChoices.length > 0 ? (
          <OpenChoices choices={openChoices} onOpen={setOpening} compact />
        ) : null}
      </div>
    );
  }

  if (home.shops.length === 0 && openChoices.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        {banners}
        {program.enabled ? (
          <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            <IoStorefrontOutline
              aria-hidden
              className="mx-auto mb-2 text-3xl"
            />
            <p>
              {canManage ? t("home.nothingToOpen") : t("home.noShopForRole")}
            </p>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {banners}
      {home.shops.length === 0 ? (
        <div className="space-y-1">
          <h2 className="text-lg font-bold">{t("home.introTitle")}</h2>
          <p className="text-sm text-muted-foreground">{t("home.introBody")}</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {home.shops.map((shop) => (
            <li key={shop.id}>
              <Link
                href={`/manage/shop?shop=${shop.id}${tabParam ? `&tab=${encodeURIComponent(tabParam)}` : ""}`}
                className="flex items-center gap-3 rounded-md border border-border bg-card p-4 text-card-foreground shadow-sm transition-colors hover:bg-accent/40"
              >
                <ShopPhotoImage photo={shop.image} alt={shop.name} size={56} />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate font-bold">{shop.name}</span>
                    <ShopStatusBadge
                      status={shop.status}
                      pausedReason={shop.pausedReason}
                      moderationState={shop.moderationState}
                    />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {shop.placeName
                      ? t("shop.placeShop", { place: shop.placeName })
                      : t("shop.ownShop")}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t("shop.counts", {
                      products: shop.productCount,
                      waiting: shop.waitingCount,
                      open: shop.openOrderCount,
                    })}
                  </p>
                </div>
                <FaChevronRight
                  aria-hidden
                  className="shrink-0 text-muted-foreground"
                />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {openChoices.length > 0 ? (
        <OpenChoices choices={openChoices} onOpen={setOpening} />
      ) : null}
      <p className="text-xs text-muted-foreground">{t("home.rulesNote")}</p>
    </div>
  );
}

function OpenChoices({
  choices,
  onOpen,
  compact = false,
}: {
  choices: Opening[];
  onOpen: (choice: Opening) => void;
  compact?: boolean;
}) {
  const t = useTranslations("shopSeller");
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold">
        {compact ? t("home.openAnother") : t("home.openTitle")}
      </h3>
      <div className="flex flex-wrap gap-2">
        {choices.map((choice) => (
          <Button
            key={choice.placeId ?? "own"}
            type="button"
            variant="outline"
            onClick={() => onOpen(choice)}
          >
            <IoAddOutline aria-hidden />
            {choice.placeName
              ? t("home.openForPlace", { place: choice.placeName })
              : t("home.openOwn")}
          </Button>
        ))}
      </div>
    </section>
  );
}
