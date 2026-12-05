"use client";

import { startFieldOpsFollowUpOnboarding } from "@/actions/fieldOps/startFieldOpsFollowUpOnboarding";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/useToast";
import { actionUnreachable } from "@/utils/actionUnreachable";
import { formatDate } from "@abonten/core/i18n/format";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useRef, useTransition } from "react";

/**
 * More events with one code (@abonten/core/fieldOps/followUp): opens an
 * event onboarding for this onboarding's owner under the code they already
 * entered, and jumps into the wizard at the event step. Shown only while
 * canAddFollowUp holds; the service checks it again.
 */
export default function AddAnotherEventButton({
  campaignId,
  onboardingId,
  ownerName,
  openUntil,
}: {
  campaignId: string;
  onboardingId: string;
  ownerName: string | null;
  /** When adding more events stops (ISO). */
  openUntil: string;
}) {
  const t = useTranslations("fieldOps");
  const locale = useLocale();
  const toast = useToast();
  const router = useRouter();
  const [pending, start] = useTransition();
  const requestId = useRef(crypto.randomUUID());
  const name = ownerName?.trim() || t("thisOrganiser");

  const go = () =>
    start(async () => {
      const res = await startFieldOpsFollowUpOnboarding({
        campaignId,
        fromOnboardingId: onboardingId,
        clientRequestId: requestId.current,
      }).catch(actionUnreachable);
      if (res.status === 200 && res.data) {
        router.push(`/field/onboard/${res.data.id}`);
      } else {
        toast.error(res.message ?? t("couldnTStartTheOnboarding"));
      }
    });

  return (
    <div className="flex flex-col gap-2 rounded-xl border p-4">
      <p className="text-sm font-medium">{t("moreEventsFromName", { name })}</p>
      <p className="text-sm text-muted-foreground">
        {t("noNewCodeNeededUntil", {
          name,
          date: formatDate(openUntil, locale, {
            day: "numeric",
            month: "long",
          }),
        })}
      </p>
      <div>
        <Button size="sm" onClick={go} disabled={pending}>
          {pending ? t("opening") : t("addAnotherEventForName", { name })}
        </Button>
      </div>
    </div>
  );
}
