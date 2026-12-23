import { AppText, SectionTitle } from "@abonten/ui-native";
import { useTranslations } from "@abonten/ui-native/i18n";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { AnnouncementCard } from "./AnnouncementCard";
import { useToolPrograms, useUpdates } from "./useTools";

// "Updates" on a profile or a place page (docs/architecture/business-
// tools.md §4.1): what the account or the place told its followers in the
// last 30 days, newest first. Nothing at all is shown when there are none,
// when the tool is off for the reader, or when the read failed: the page
// is about the place or the person, the updates are an addition.

const FIRST = 2;

export function UpdatesSection({
  owner,
  className,
}: {
  owner: { accountId: string } | { placeId: string };
  className?: string;
}) {
  const t = useTranslations("toolsApp");
  const programs = useToolPrograms();
  const q = useUpdates(owner, programs.announcements.enabled);
  const [all, setAll] = useState(false);
  const items = q.data?.status === 200 ? q.data.data : [];
  if (!programs.announcements.enabled || items.length === 0) return null;
  const shown = all ? items : items.slice(0, FIRST);

  return (
    <View className={["gap-3", className ?? ""].join(" ")}>
      <SectionTitle>{t("updates.title")}</SectionTitle>
      {shown.map((item) => (
        <AnnouncementCard key={item.id} item={item} />
      ))}
      {items.length > FIRST ? (
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => setAll((v) => !v)}
          className="items-center py-1 active:opacity-60"
        >
          <AppText variant="small" tone="brand" className="font-semibold">
            {all
              ? t("updates.showFewer")
              : t("updates.showAll", { count: items.length })}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}
