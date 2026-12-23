import PageHeader from "@/components/molecules/PageHeader";
import ToolsHub from "@/tools/organisms/ToolsHub";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("tools");
  return { title: t("meta.hub") };
}

// TODO: Cache Components adoption. Refactor this route so this opt-out can be removed.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
// export const instant = false;

// The Tools hub: every tool the account being managed may use, read in the
// browser so a switch of "Managing as" shows the new account's at once.
export default async function page() {
  const t = await getTranslations("tools");
  return (
    <div className="flex w-full max-w-3xl flex-col gap-6 md:mx-auto">
      <PageHeader title={t("meta.hub")} />
      <ToolsHub />
    </div>
  );
}
