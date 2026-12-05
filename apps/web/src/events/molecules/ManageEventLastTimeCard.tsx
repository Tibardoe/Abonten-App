"use client";

import getPreviousEditionOptions from "@/actions/getPreviousEditionOptions";
import setPreviousEdition from "@/actions/setPreviousEdition";
import { useToast } from "@/hooks/useToast";
import { actionUnreachable } from "@/utils/actionUnreachable";
import { getFormattedEventDate } from "@abonten/core/dateFormatter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useState, useTransition } from "react";

// Manage › Details: "Last time" (docs/architecture/event-videos-and-last-
// time.md). The organizer names which of their earlier events this one
// follows; the event page then shows how that one went, and the old page
// points here. The likeliest earlier events come first.
export default function ManageEventLastTimeCard({
  eventId,
  timeZone,
}: {
  eventId: string;
  timeZone: string | null;
}) {
  const t = useTranslations("events");
  const locale = useLocale();
  const toast = useToast();
  const qc = useQueryClient();
  const ids = useId();
  const [saving, start] = useTransition();

  const key = ["manage", "event", eventId, "last-time"];
  const q = useQuery({
    queryKey: key,
    queryFn: async () => {
      const res = await getPreviousEditionOptions({ eventId });
      if (res.status !== 200 || !res.data) {
        throw new Error(res.message ?? t("lastTime.couldNotLoad"));
      }
      return res.data;
    },
  });
  const [choice, setChoice] = useState("");
  useEffect(() => {
    if (q.data) setChoice(q.data.current ?? "");
  }, [q.data]);

  if (q.isLoading) return null;
  if (q.isError || !q.data) {
    return (
      <div className="rounded-xl border p-4 text-sm text-muted-foreground">
        {t("lastTime.couldNotLoad")}
      </div>
    );
  }
  const { options, current } = q.data;
  // Nothing to choose from and nothing chosen: the card would be noise.
  if (options.length === 0 && !current) return null;

  const save = () =>
    start(async () => {
      const res = await setPreviousEdition({
        eventId,
        previousEventId: choice || null,
      }).catch(actionUnreachable);
      if (res.status === 200) {
        toast.success(t("lastTime.saved"));
        qc.invalidateQueries({ queryKey: key });
      } else {
        toast.error(res.message ?? t("lastTime.couldNotSave"));
      }
    });

  const dateOf = (iso: string | null, zone: string | null) =>
    iso
      ? getFormattedEventDate(iso, iso, null, zone ?? timeZone, locale).date
      : null;

  return (
    <div className="space-y-3 rounded-xl border p-4">
      <div>
        <h2 className="font-semibold text-lg">{t("lastTime.manageTitle")}</h2>
        <p className="text-sm text-muted-foreground">
          {t("lastTime.manageIntro")}
        </p>
      </div>
      <label htmlFor={`${ids}-prev`} className="sr-only">
        {t("lastTime.manageTitle")}
      </label>
      <select
        id={`${ids}-prev`}
        value={choice}
        disabled={saving}
        onChange={(e) => setChoice(e.target.value)}
        className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
      >
        <option value="">{t("lastTime.none")}</option>
        {options.map((o) => {
          const date = dateOf(o.startsAt, o.timezone);
          return (
            <option key={o.id} value={o.id}>
              {date ? t("lastTime.option", { title: o.title, date }) : o.title}
            </option>
          );
        })}
      </select>
      <button
        type="button"
        onClick={save}
        disabled={saving || choice === (current ?? "")}
        className="rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
      >
        {saving ? t("saving") : t("lastTime.save")}
      </button>
    </div>
  );
}
