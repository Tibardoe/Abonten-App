import PageHeader from "@/components/molecules/PageHeader";
import BuyerOrdersList from "@/shop/buyer/organisms/BuyerOrdersList";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("shop");
  return { title: t("ordersTitle") };
}

// TODO: Cache Components adoption. Refactor this route so this opt-out can be removed.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
// export const instant = false;

// The signed-in buyer's shop orders (docs/architecture/shop.md).
export default async function page() {
  const t = await getTranslations("shop");
  return (
    <div className="flex w-full max-w-2xl flex-col gap-6 md:mx-auto">
      <PageHeader title={t("ordersTitle")} />
      <BuyerOrdersList />
    </div>
  );
}
