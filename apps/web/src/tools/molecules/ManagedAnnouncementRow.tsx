"use client";

import { Button } from "@/components/ui/button";
import { formatDateTime } from "@abonten/core/i18n/format";
import type { AnnouncementManage } from "@abonten/types/toolsType";
import { useLocale, useTranslations } from "next-intl";
import { IoRocketOutline, IoTrashOutline } from "react-icons/io5";
import AnnouncementCard from "./AnnouncementCard";

/**
 * One of the account's updates as its author sees it: the update, who was
 * told and what it did, its boost, and what can still be done with it.
 */
export default function ManagedAnnouncementRow({
  item,
  canBoost,
  onBoost,
  onDelete,
  deleting,
}: {
  item: AnnouncementManage;
  canBoost: boolean;
  onBoost: () => void;
  onDelete: () => void;
  deleting: boolean;
}) {
  const t = useTranslations("tools");
  const locale = useLocale();
  const published = item.status === "published";
  const visible = item.moderationState === "visible";
  const showing = new Date(item.expiresAt).getTime() > Date.now();
  const live = published && visible && showing;

  return (
    <li className="space-y-3">
      <AnnouncementCard update={item} />
      <div className="space-y-2 px-1 text-sm">
        {!published ? (
          <p className="font-medium text-muted-foreground">
            {t("announcements.takenDown")}
          </p>
        ) : !visible ? (
          <p className="font-medium text-destructive">
            {t("announcements.hiddenByAbonten")}
          </p>
        ) : showing ? (
          <p className="text-muted-foreground">
            {t("announcements.showsUntil", {
              when: formatDateTime(item.expiresAt, locale),
            })}
          </p>
        ) : (
          <p className="text-muted-foreground">
            {t("announcements.noLongerShown")}
          </p>
        )}
        <p className="text-muted-foreground">
          {t("announcements.stats", {
            recipients: item.recipients,
            pushed: item.pushed,
            opened: item.opened,
          })}
        </p>
        {item.boost ? (
          <p className="text-muted-foreground">
            {item.boost.active && item.boost.endsAt
              ? t("announcements.boostActive", {
                  when: formatDateTime(item.boost.endsAt, locale),
                  impressions: item.boost.impressions,
                  clicks: item.boost.clicks,
                })
              : t("announcements.boostEnded", {
                  impressions: item.boost.impressions,
                  clicks: item.boost.clicks,
                })}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2 pt-1">
          {canBoost && live ? (
            <Button type="button" size="sm" onClick={onBoost}>
              <IoRocketOutline aria-hidden />
              {item.boost?.active
                ? t("announcements.boostMore")
                : t("announcements.boost")}
            </Button>
          ) : null}
          {published ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={deleting}
              onClick={onDelete}
            >
              <IoTrashOutline aria-hidden />
              {t("announcements.takeDown")}
            </Button>
          ) : null}
        </div>
      </div>
    </li>
  );
}
