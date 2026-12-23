import PageHeader from "@/components/molecules/PageHeader";
import ToolPurchasesView from "@/tools/organisms/ToolPurchasesView";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("tools");
  return { title: t("meta.purchases") };
}

// TODO: Cache Components adoption. Refactor this route so this opt-out can be removed.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
// export const instant = false;

// Tools › Boosts and featured shops. A payment on a provider's page comes
// back here (?purchase=…&attempt=…) and is confirmed in the browser.
export default async function page() {
  const t = await getTranslations("tools");
  return (
    <div className="flex w-full max-w-2xl flex-col gap-6 md:mx-auto">
      <div className="space-y-1">
        <PageHeader title={t("meta.purchases")} showBackButton />
        <p className="text-sm text-muted-foreground">{t("purchases.intro")}</p>
      </div>
      <Suspense fallback={null}>
        <ToolPurchasesView />
      </Suspense>
    </div>
  );
}
