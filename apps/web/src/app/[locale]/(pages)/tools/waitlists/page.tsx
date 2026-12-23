import PageHeader from "@/components/molecules/PageHeader";
import WaitlistsView from "@/tools/organisms/WaitlistsView";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("tools");
  return { title: t("meta.waitlists") };
}

// TODO: Cache Components adoption. Refactor this route so this opt-out can be removed.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
// export const instant = false;

// Tools › Waiting lists: the account's upcoming events and who waits.
export default async function page() {
  const t = await getTranslations("tools");
  return (
    <div className="flex w-full max-w-2xl flex-col gap-6 md:mx-auto">
      <PageHeader title={t("meta.waitlists")} showBackButton />
      <WaitlistsView />
    </div>
  );
}
