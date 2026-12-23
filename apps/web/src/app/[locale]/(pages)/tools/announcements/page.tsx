import PageHeader from "@/components/molecules/PageHeader";
import AnnouncementsManager from "@/tools/organisms/AnnouncementsManager";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("tools");
  return { title: t("meta.announcements") };
}

// TODO: Cache Components adoption. Refactor this route so this opt-out can be removed.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
// export const instant = false;

// Tools › Updates to followers: write, follow up, take down, boost.
export default async function page() {
  const t = await getTranslations("tools");
  return (
    <div className="flex w-full max-w-2xl flex-col gap-6 md:mx-auto">
      <div className="space-y-1">
        <PageHeader title={t("meta.announcements")} showBackButton />
        <p className="text-sm text-muted-foreground">
          {t("announcements.intro")}
        </p>
      </div>
      <AnnouncementsManager />
    </div>
  );
}
