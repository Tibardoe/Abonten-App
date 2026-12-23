import { useMarket } from "@/features/markets/MarketProvider";
import { api } from "@/lib/api";
import type { SponsoredAnnouncement } from "@abonten/types/toolsType";
import { AppText, SectionTitle } from "@abonten/ui-native";
import { useTranslations } from "@abonten/ui-native/i18n";
import { useRouter } from "expo-router";
import { FlatList, Pressable, View, useWindowDimensions } from "react-native";
import { AnnouncementCard } from "./AnnouncementCard";
import { announcementLinkRoute, publisherRoute } from "./toolRoutes";
import { useSponsored, useToolPrograms } from "./useTools";

// Boosted updates near the area being explored, on Explore and For you
// (docs/architecture/business-tools.md). Each card says "Sponsored"
// (legal Q7). Opening one counts a click for its author and opens what it
// links to, or the page of whoever posted it. Nothing is shown when there
// are none, when the tool is off for the reader, or when the read failed.

function recordClick(boostId: string) {
  api.tools.sponsoredClick(boostId).catch(() => {});
}

function SponsoredItem({
  item,
  width,
}: {
  item: SponsoredAnnouncement;
  width: number;
}) {
  const t = useTranslations("toolsApp");
  const router = useRouter();
  const target = item.link
    ? announcementLinkRoute(item.link)
    : publisherRoute(item);
  const open = () => {
    if (!target) return;
    recordClick(item.boostId);
    router.push(target as never);
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("updates.sponsoredBy", {
        name: item.publisherName,
      })}
      disabled={!target}
      onPress={open}
      style={{ width }}
      className="active:opacity-90"
    >
      <AnnouncementCard
        item={item}
        sponsored
        compact
        photoWidth={width}
        onOpen={() => recordClick(item.boostId)}
      />
    </Pressable>
  );
}

export function SponsoredRow({
  location,
  className,
}: {
  location: { lat: number; lng: number } | null;
  className?: string;
}) {
  const t = useTranslations("toolsApp");
  const { width } = useWindowDimensions();
  const { market } = useMarket();
  const programs = useToolPrograms();
  const q = useSponsored(
    location,
    market?.countryCode ?? null,
    programs.announcements.enabled,
  );
  const items = q.data?.status === 200 ? q.data.data : [];
  if (!programs.announcements.enabled || items.length === 0) return null;
  const cardWidth = Math.min(320, Math.round(width * 0.78));

  return (
    <View className={["gap-3 py-3", className ?? ""].join(" ")}>
      <View className="px-4">
        <SectionTitle>{t("updates.sponsoredTitle")}</SectionTitle>
        <AppText variant="meta">{t("updates.sponsoredBody")}</AppText>
      </View>
      <FlatList
        horizontal
        data={items}
        keyExtractor={(i) => i.boostId}
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="gap-3 px-4"
        renderItem={({ item }) => (
          <SponsoredItem item={item} width={cardWidth} />
        )}
      />
    </View>
  );
}
