import PageHeader from "@/components/molecules/PageHeader";
import WaitlistEventView from "@/tools/organisms/WaitlistEventView";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("tools");
  return { title: t("meta.waitlist") };
}

// TODO: Cache Components adoption. Refactor this route so this opt-out can be removed.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
// export const instant = false;

// One event's waiting list, for the account that runs the event.
export default async function page({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = await params;
  if (!UUID.test(eventId)) notFound();
  const t = await getTranslations("tools");
  return (
    <div className="flex w-full max-w-2xl flex-col gap-6 md:mx-auto">
      <PageHeader title={t("meta.waitlist")} showBackButton />
      <WaitlistEventView eventId={eventId} />
    </div>
  );
}
