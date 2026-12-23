import PageHeader from "@/components/molecules/PageHeader";
import SellerOrderView from "@/shop/seller/organisms/SellerOrderView";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ code: string }>;
}): Promise<Metadata> {
  const t = await getTranslations("shopSeller");
  const { code } = await params;
  return { title: t("meta.order", { code: code.toUpperCase() }) };
}

// TODO: Cache Components adoption. Refactor this route so this opt-out can be removed.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
// export const instant = false;

// One order for its seller (the link of the seller's "New order" notice).
// Read client-side so the actions refresh it in place.
export default async function page({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const t = await getTranslations("shopSeller");
  return (
    <div className="flex w-full max-w-2xl flex-col gap-6 md:mx-auto">
      <PageHeader title={t("meta.orderTitle")} showBackButton />
      <SellerOrderView code={decodeURIComponent(code).toUpperCase()} />
    </div>
  );
}
