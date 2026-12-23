"use client";

import { deleteAnnouncement } from "@/actions/tools/deleteAnnouncement";
import { getAnnouncementsManage } from "@/actions/tools/getAnnouncementsManage";
import { getToolsOverview } from "@/actions/tools/getToolsOverview";
import { Skeleton } from "@/components/ui/skeleton";
import { SectionTitle } from "@/components/ui/typography";
import { useConfirm } from "@/hooks/useConfirm";
import { useToast } from "@/hooks/useToast";
import { answerOrThrow } from "@abonten/core/envelopeFailure";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import ManagedAnnouncementRow from "../molecules/ManagedAnnouncementRow";
import { toolKeys } from "../toolKeys";
import AnnouncementComposer from "./AnnouncementComposer";
import ToolPurchaseDialog from "./ToolPurchaseDialog";

/**
 * Tools › Updates to followers (docs/architecture/business-tools.md):
 * write one, see who each reached, take one down, and boost one as a
 * Sponsored card (paid, BT4) when the account's role may buy promotions.
 */
export default function AnnouncementsManager() {
  const t = useTranslations("tools");
  const toast = useToast();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const [boosting, setBoosting] = useState<string | null>(null);

  const manage = useQuery({
    queryKey: toolKeys.announcements(),
    queryFn: async () => answerOrThrow(await getAnnouncementsManage()),
  });
  const overview = useQuery({
    queryKey: toolKeys.overview(),
    queryFn: async () => answerOrThrow(await getToolsOverview()),
  });
  const tools = overview.data?.status === 200 ? overview.data.data.tools : [];
  const canBoost = tools.some(
    (card) => card.id === "announcement_boost" && card.state !== "off",
  );
  const withProducts =
    tools.some((card) => card.id === "shop") &&
    overview.data?.status === 200 &&
    overview.data.data.counts.shops > 0;

  const remove = useMutation({
    mutationFn: async (id: string) => deleteAnnouncement({ id }),
    onSuccess: (res) => {
      if (res.status === 200) {
        qc.setQueryData(toolKeys.announcements(), res);
        toast.success(t("announcements.takenDownToast"));
      } else {
        toast.error(res.message ?? t("announcements.couldNotTakeDown"));
      }
    },
    onError: () => toast.error(t("announcements.couldNotTakeDown")),
  });

  const askDelete = async (id: string) => {
    const ok = await confirm({
      title: t("announcements.takeDownTitle"),
      message: t("announcements.takeDownBody"),
      confirmLabel: t("announcements.takeDown"),
    });
    if (ok) remove.mutate(id);
  };

  if (manage.isPending) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-64 w-full rounded-2xl" />
        <Skeleton className="h-40 w-full rounded-2xl" />
      </div>
    );
  }
  const res = manage.data;
  if (manage.isError || !res || res.status !== 200) {
    return (
      <div className="space-y-3 py-6 text-center text-muted-foreground">
        <p>
          {(res && res.status !== 200 ? res.message : null) ||
            t("announcements.couldNotLoad")}
        </p>
        <button
          type="button"
          className="font-medium underline"
          onClick={() => void manage.refetch()}
        >
          {t("tryAgain")}
        </button>
      </div>
    );
  }
  const data = res.data;

  return (
    <div className="space-y-8">
      <AnnouncementComposer manage={data} withProducts={withProducts} />

      <section className="space-y-4">
        <SectionTitle>{t("announcements.yourUpdates")}</SectionTitle>
        {data.items.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            {t("announcements.none")}
          </p>
        ) : (
          <ul className="space-y-6">
            {data.items.map((item) => (
              <ManagedAnnouncementRow
                key={item.id}
                item={item}
                canBoost={canBoost}
                onBoost={() => setBoosting(item.id)}
                onDelete={() => void askDelete(item.id)}
                deleting={remove.isPending && remove.variables === item.id}
              />
            ))}
          </ul>
        )}
      </section>

      {boosting ? (
        <ToolPurchaseDialog
          open
          onOpenChange={(open) => {
            if (!open) setBoosting(null);
          }}
          kind="announcement_boost"
          subjectId={boosting}
        />
      ) : null}
    </div>
  );
}
