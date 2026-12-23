"use client";

import { getPageExtrasManage } from "@/actions/tools/getPageExtrasManage";
import { getToolsOverview } from "@/actions/tools/getToolsOverview";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useActingContext } from "@/teams/useActingContext";
import { answerOrThrow } from "@abonten/core/envelopeFailure";
import { profilePath } from "@abonten/core/seo/paths";
import type { PageOwnerKind } from "@abonten/types/toolsType";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useId } from "react";
import { FiArrowUpRight } from "react-icons/fi";
import { useOwnListings } from "../hooks/useOwnListings";
import { toolKeys } from "../toolKeys";
import PageExtrasForm from "./PageExtrasForm";

const OWNER_KINDS: readonly PageOwnerKind[] = ["account", "place", "event"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Tools › Links and questions: which page (the profile of the account being
 * managed, one of its places, one of its events), then that page's links
 * and questions. The page chosen is in the address (?kind=…&id=…), so a
 * link from a place's or an event's own screen opens on it.
 */
export default function PageExtrasEditor() {
  const t = useTranslations("tools");
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const pickerId = useId();
  const acting = useActingContext();
  const own = useOwnListings();
  const overview = useQuery({
    queryKey: toolKeys.overview(),
    queryFn: async () => answerOrThrow(await getToolsOverview()),
  });
  const accountId =
    overview.data?.status === 200 ? overview.data.data.accountId : null;

  const kindParam = params.get("kind") as PageOwnerKind | null;
  const idParam = params.get("id");
  const owner =
    kindParam &&
    OWNER_KINDS.includes(kindParam) &&
    idParam &&
    UUID.test(idParam)
      ? { kind: kindParam, id: idParam }
      : accountId
        ? { kind: "account" as const, id: accountId }
        : null;

  const manage = useQuery({
    queryKey: owner
      ? toolKeys.pageExtrasManage(owner.kind, owner.id)
      : [...toolKeys.all, "page-extras-manage", "none"],
    enabled: !!owner,
    queryFn: async () =>
      answerOrThrow(
        await getPageExtrasManage({
          ownerKind: owner?.kind ?? "account",
          ownerId: owner?.id ?? "",
        }),
      ),
  });

  const choose = (value: string) => {
    const [kind, id] = value.split(":");
    const next = new URLSearchParams(params.toString());
    next.set("kind", kind);
    next.set("id", id);
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  };

  const team = acting.current;
  const ownerPath =
    owner?.kind === "account"
      ? team?.username
        ? profilePath(team.username)
        : null
      : owner?.kind === "place"
        ? (own.places.find((p) => p.id === owner.id)?.path ?? null)
        : owner?.kind === "event"
          ? (own.events.find((e) => e.id === owner.id)?.path ?? null)
          : null;

  if (overview.isPending || !owner) {
    return <Skeleton className="h-64 w-full rounded-2xl" />;
  }
  const res = manage.data;

  return (
    <div className="space-y-6">
      <div className="space-y-2 rounded-2xl border border-border bg-card p-4 text-card-foreground">
        <Label htmlFor={pickerId}>{t("page.whichPage")}</Label>
        <Select
          id={pickerId}
          value={`${owner.kind}:${owner.id}`}
          onChange={(e) => choose(e.target.value)}
        >
          {accountId ? (
            <option value={`account:${accountId}`}>
              {team ? (team.name ?? team.username) : t("page.yourProfile")}
            </option>
          ) : null}
          {own.places.length > 0 ? (
            <optgroup label={t("page.placesGroup")}>
              {own.places.map((place) => (
                <option key={place.id} value={`place:${place.id}`}>
                  {place.title}
                </option>
              ))}
            </optgroup>
          ) : null}
          {own.events.length > 0 ? (
            <optgroup label={t("page.eventsGroup")}>
              {own.events.map((event) => (
                <option key={event.id} value={`event:${event.id}`}>
                  {event.title}
                </option>
              ))}
            </optgroup>
          ) : null}
        </Select>
        {owner.kind === "event" ? (
          <p className="text-xs text-muted-foreground">
            {t("page.eventsHaveNoLinks")}
          </p>
        ) : null}
        {ownerPath ? (
          <Link
            href={ownerPath}
            className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
          >
            {t("page.seeThePage")}
            <FiArrowUpRight aria-hidden />
          </Link>
        ) : null}
      </div>

      {manage.isPending ? (
        <Skeleton className="h-64 w-full rounded-2xl" />
      ) : manage.isError || !res || res.status !== 200 ? (
        <div className="space-y-3 py-6 text-center text-muted-foreground">
          <p>
            {(res && res.status !== 200 ? res.message : null) ||
              t("page.couldNotLoad")}
          </p>
          <button
            type="button"
            className="font-medium underline"
            onClick={() => void manage.refetch()}
          >
            {t("tryAgain")}
          </button>
        </div>
      ) : (
        <PageExtrasForm
          key={`${res.data.ownerKind}:${res.data.ownerId}`}
          data={res.data}
        />
      )}
    </div>
  );
}
