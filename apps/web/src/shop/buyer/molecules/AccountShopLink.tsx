"use client";

import { getAccountShop } from "@/actions/shop/getAccountShop";
import { answerOrThrow } from "@abonten/core/envelopeFailure";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { IoStorefrontOutline } from "react-icons/io5";
import { shopHref } from "../shopImages";
import { useShopProgram } from "../useShopProgram";

// "Shop" on a host's profile, when they have a shop of their own with
// something in it (a place's shop is on the place's page). Hidden while the
// Shop is off for the visitor, while it loads, and when the read failed.
export default function AccountShopLink({
  accountId,
  className,
}: {
  accountId: string;
  className?: string;
}) {
  const t = useTranslations("shop");
  const { program, ready } = useShopProgram();
  const query = useQuery({
    queryKey: ["shop", "account", accountId],
    enabled: ready && program.enabled,
    queryFn: async () => {
      const res = answerOrThrow(await getAccountShop({ accountId }));
      if (res.status !== 200) throw new Error(res.message);
      return res.data;
    },
  });
  const shop = query.data;
  if (!ready || !program.enabled || !shop) return null;

  return (
    <Link
      href={shopHref(shop.slug)}
      className={
        className ??
        "inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-4 text-sm font-medium transition-colors hover:bg-accent"
      }
    >
      <IoStorefrontOutline aria-hidden />
      {t("profileShopLink")}
    </Link>
  );
}
