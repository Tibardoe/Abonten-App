import PageHeader from "@/components/molecules/PageHeader";
import PageExtrasEditor from "@/tools/organisms/PageExtrasEditor";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("tools");
  return { title: t("meta.page") };
}

// TODO: Cache Components adoption. Refactor this route so this opt-out can be removed.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
// export const instant = false;

// Tools › Links and questions, for a profile, a place or an event
// (?kind=…&id=… picks which).
export default async function page() {
  const t = await getTranslations("tools");
  return (
    <div className="flex w-full max-w-2xl flex-col gap-6 md:mx-auto">
      <div className="space-y-1">
        <PageHeader title={t("meta.page")} showBackButton />
        <p className="text-sm text-muted-foreground">{t("page.intro")}</p>
      </div>
      <Suspense fallback={null}>
        <PageExtrasEditor />
      </Suspense>
    </div>
  );
}
