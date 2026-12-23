import PageHeader from "@/components/molecules/PageHeader";
import BuyerOrderView from "@/shop/buyer/organisms/BuyerOrderView";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

const ORDER_CODE = /^SHP-[23456789A-HJ-NP-Z]{8}$/;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ code: string }>;
}): Promise<Metadata> {
  const { code } = await params;
  const t = await getTranslations("shop");
  return { title: t("orderTitle", { code: code.toUpperCase() }) };
}

// TODO: Cache Components adoption. Refactor this route so this opt-out can be removed.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
// export const instant = false;

// One of the signed-in buyer's orders (the notices link here). Read in the
// browser through the order's own action, so a payment's return
// (?attempt=…) is confirmed right here.
export default async function page({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code: raw } = await params;
  const code = decodeURIComponent(raw).trim().toUpperCase();
  if (!ORDER_CODE.test(code)) notFound();
  const t = await getTranslations("shop");
  return (
    <div className="flex w-full max-w-2xl flex-col gap-6 md:mx-auto">
      <PageHeader title={t("orderTitle", { code })} showBackButton />
      <Suspense fallback={null}>
        <BuyerOrderView code={code} />
      </Suspense>
    </div>
  );
}
