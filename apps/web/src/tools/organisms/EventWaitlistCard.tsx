"use client";

import { getWaitlistStatus } from "@/actions/tools/getWaitlistStatus";
import { joinWaitlist } from "@/actions/tools/joinWaitlist";
import { leaveWaitlist } from "@/actions/tools/leaveWaitlist";
import { Button } from "@/components/ui/button";
import { useSignInHref } from "@/hooks/useSignInHref";
import { useToast } from "@/hooks/useToast";
import { actionUnreachable } from "@/utils/actionUnreachable";
import { answerOrThrow } from "@abonten/core/envelopeFailure";
import type { WaitlistStatus } from "@abonten/types/toolsType";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { IoNotificationsOutline } from "react-icons/io5";
import { useToolPrograms } from "../hooks/useToolPrograms";
import { toolKeys } from "../toolKeys";

/**
 * The waiting list of a sold-out event (docs/architecture/business-tools.md),
 * in the event page's ticket panel. When tickets come back,
 * everyone waiting is told in the order they joined, the first ones a few
 * minutes earlier. `soldOut` is the page's own reading: a signed-out
 * visitor is asked about the list only when the event looks sold out,
 * while a signed-in one is always asked, so someone already waiting still
 * sees their place (and can leave) after tickets come back.
 */
export default function EventWaitlistCard({
  eventId,
  soldOut,
}: {
  eventId: string;
  soldOut: boolean;
}) {
  const t = useTranslations("tools");
  const toast = useToast();
  const qc = useQueryClient();
  const signInHref = useSignInHref();
  const { programs, ready, signedIn } = useToolPrograms();
  const key = toolKeys.waitlistStatus(eventId);
  const ask = ready && (signedIn || (programs.waitlist.enabled && soldOut));

  const query = useQuery({
    queryKey: key,
    enabled: ask,
    queryFn: async (): Promise<WaitlistStatus> => {
      const res = answerOrThrow(await getWaitlistStatus({ eventId }));
      if (res.status !== 200) throw new Error(res.message);
      return res.data;
    },
  });

  const change = useMutation({
    mutationFn: async (join: boolean) =>
      join ? joinWaitlist({ eventId }) : leaveWaitlist({ eventId }),
    onSuccess: (res, join) => {
      if (res.status === 200) {
        qc.setQueryData(key, res.data);
        toast.success(join ? t("waitlist.joined") : t("waitlist.left"));
      } else {
        toast.error(res.message ?? t("waitlist.couldNotChange"));
      }
    },
    onError: () => toast.error(t("waitlist.couldNotChange")),
  });

  const status = query.data;
  if (!ask || !status) return null;
  if (!status.joined && !status.canJoin) return null;

  if (status.joined) {
    return (
      <div className="space-y-2 rounded-lg border border-primary/30 bg-primary/5 p-4">
        <p className="flex items-center gap-2 font-semibold">
          <IoNotificationsOutline aria-hidden className="text-lg" />
          {status.soldOut
            ? t("waitlist.youAreWaiting")
            : t("waitlist.ticketsAreBack")}
        </p>
        {status.soldOut && status.position != null ? (
          <p className="text-sm">
            {t("waitlist.position", {
              position: status.position,
              waiting: status.waiting,
            })}
          </p>
        ) : null}
        <p className="text-sm text-muted-foreground">
          {status.soldOut
            ? t("waitlist.weWillTellYou")
            : t("waitlist.ticketsAreBackBody")}
        </p>
        <button
          type="button"
          disabled={change.isPending}
          onClick={() => change.mutate(false)}
          className="text-sm font-medium text-muted-foreground underline disabled:opacity-50"
        >
          {t("waitlist.leave")}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-lg border border-border p-4">
      <div className="space-y-1">
        <p className="font-semibold">{t("waitlist.soldOutTitle")}</p>
        <p className="text-sm text-muted-foreground">
          {t("waitlist.soldOutBody")}
        </p>
        {status.waiting > 0 ? (
          <p className="text-xs text-muted-foreground">
            {t("waitlist.peopleWaiting", { count: status.waiting })}
          </p>
        ) : null}
      </div>
      {signedIn ? (
        <Button
          type="button"
          className="w-full"
          disabled={change.isPending}
          onClick={() => change.mutate(true)}
        >
          <IoNotificationsOutline aria-hidden />
          {change.isPending ? t("waitlist.joining") : t("waitlist.join")}
        </Button>
      ) : (
        <Button asChild className="w-full">
          <Link href={signInHref}>{t("waitlist.signInToJoin")}</Link>
        </Button>
      )}
    </div>
  );
}
