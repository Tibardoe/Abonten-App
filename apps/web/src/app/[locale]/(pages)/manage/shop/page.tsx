import PageHeader from "@/components/molecules/PageHeader";
import SellerShopHome from "@/shop/seller/organisms/SellerShopHome";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("shopSeller");
  return { title: t("meta.home") };
}

// TODO: Cache Components adoption. Refactor this route so this opt-out can be removed.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
// export const instant = false;

// The seller's Shop (docs/architecture/shop.md): the account being
// managed and its shops, read client-side through the shop actions so a
// switch of "Managing as" and a notice's ?shop=…&tab=… link both work
// without a reload. The manage layout keeps it out of search results.
export default async function page() {
  const t = await getTranslations("shopSeller");
  return (
    <div className="flex w-full max-w-3xl flex-col gap-6 md:mx-auto">
      <PageHeader title={t("meta.home")} />
      <Suspense fallback={null}>
        <SellerShopHome />
      </Suspense>
    </div>
  );
}
