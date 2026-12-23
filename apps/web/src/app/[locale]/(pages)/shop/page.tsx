import PageHeader from "@/components/molecules/PageHeader";
import ShopBrowseView from "@/shop/buyer/organisms/ShopBrowseView";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("shop");
  return { title: t("exploreTitle") };
}

// TODO: Cache Components adoption. Refactor this route so this opt-out can be removed.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
// export const instant = false;

// Shop in Explore: products near the reader, by category or a search. Read
// in the browser (the programme and the area are the visitor's own).
export default async function page() {
  const t = await getTranslations("shop");
  return (
    <div className="flex w-full flex-col gap-4">
      <div className="space-y-1">
        <PageHeader title={t("exploreTitle")} />
        <p className="text-sm text-muted-foreground">{t("exploreIntro")}</p>
      </div>
      <Suspense fallback={null}>
        <ShopBrowseView />
      </Suspense>
    </div>
  );
}
