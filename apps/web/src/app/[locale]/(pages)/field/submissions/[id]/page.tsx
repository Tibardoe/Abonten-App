import { getFieldOpsOnboardingDetail } from "@/actions/fieldOps/getFieldOpsOnboardingDetail";
import { Button } from "@/components/ui/button";
import { PageTitle } from "@/components/ui/typography";
import { loadFieldOpsMe } from "@/fieldOps/lib/loadFieldOpsMe";
import AddAnotherEventButton from "@/fieldOps/molecules/AddAnotherEventButton";
import FieldOpsEventPhotosCard from "@/fieldOps/organisms/FieldOpsEventPhotosCard";
import OnboardingDetailView from "@/fieldOps/organisms/OnboardingDetailView";
import {
  canAddFollowUp,
  followUpOpenUntil,
} from "@abonten/core/fieldOps/followUp";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function FieldSubmissionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const t = await getTranslations("fieldOps");

  const { id } = await params;
  const me = await loadFieldOpsMe();
  const current = me.data?.current;
  if (!current) notFound();
  if (current.isLead) redirect(`/field/lead/review/${id}`);

  const res = await getFieldOpsOnboardingDetail({
    campaignId: current.campaign.id,
    onboardingId: id,
  });
  if (res.status !== 200 || !res.data) notFound();
  const status = res.data.onboarding.status;
  // More events with one code: the owner's code covers their other events
  // for a while (@abonten/core/fieldOps/followUp).
  // Photos the organiser gave, added after the event went live: the same
  // window, on an event this member listed.
  const canAddPhotos =
    res.data.onboarding.kind === "event" &&
    !!res.data.onboarding.eventId &&
    canAddFollowUp(res.data.onboarding);
  const followUpUntil = canAddFollowUp(res.data.onboarding)
    ? followUpOpenUntil(res.data.onboarding.ownerPhoneVerifiedAt)
    : null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PageTitle>
          {res.data.onboarding.businessName ?? t("onboarding")}
        </PageTitle>
        {status === "draft" || status === "needs_changes" ? (
          <Button asChild size="sm">
            <Link href={`/field/onboard/${id}`}>
              {status === "needs_changes"
                ? t("fixAndResubmit")
                : t("continueText")}
            </Link>
          </Button>
        ) : null}
      </div>
      <OnboardingDetailView detail={res.data} viewer="member" />
      {canAddPhotos ? (
        <FieldOpsEventPhotosCard
          campaignId={current.campaign.id}
          onboardingId={id}
        />
      ) : null}
      {followUpUntil ? (
        <AddAnotherEventButton
          campaignId={current.campaign.id}
          onboardingId={id}
          ownerName={res.data.onboarding.ownerFullName}
          openUntil={followUpUntil.toISOString()}
        />
      ) : null}
      <Link
        href="/field/submissions"
        className="text-sm text-primary hover:underline"
      >
        {t("allSubmissions")}
      </Link>
    </div>
  );
}
