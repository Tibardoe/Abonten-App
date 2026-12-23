import { AppHeader } from "@/components/app/AppHeader";
import { QueryUnavailable } from "@/components/app/QueryUnavailable";
import {
  useDismissRecommendation,
  useRecommendations,
} from "@/features/alerts/useAlerts";
import { useExploreLocation } from "@/features/discovery/ExploreLocationProvider";
import { SponsoredRow } from "@/features/tools/SponsoredRow";
import { api } from "@/lib/api";
import { useQueryView } from "@/lib/useQueryView";
import { buildCloudinaryUrl } from "@abonten/core/cloudinaryUrl";
import { formatDateWithSuffix } from "@abonten/core/dateFormatter";
import type { RecommendationItem } from "@abonten/types/discoveryType";
import {
  AppText,
  EmptyState,
  Icon,
  Refresher,
  Skeleton,
} from "@abonten/ui-native";
import { useLocale, useTranslations } from "@abonten/ui-native/i18n";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { FlatList, Pressable, View } from "react-native";

// "For you": live picks from the last 30 days that are still worth showing.
// Every card says why it is here and can be dismissed with "Not interested",
// which also tunes what comes next.

function PickRow({
  item,
  onDismiss,
}: {
  item: RecommendationItem;
  onDismiss: () => void;
}) {
  const { locale } = useLocale();

  const t = useTranslations("discovery");

  const router = useRouter();
  const isEvent = item.subjectType === "event" && item.event;
  const title = isEvent ? item.event?.title : item.place?.name;
  const imageId = isEvent
    ? item.event?.flyerPublicId
    : item.place?.coverPublicId;
  const imageVersion = isEvent
    ? item.event?.flyerVersion
    : item.place?.coverVersion;
  const meta = (
    isEvent
      ? [
          item.event?.startsAt
            ? formatDateWithSuffix(item.event.startsAt, undefined, locale)
            : null,
          item.event?.address,
        ]
      : [item.place?.category, item.place?.address]
  )
    .filter(Boolean)
    .join(" · ");

  const open = () => {
    api.recommendations
      .opened(item.subjectType, item.subjectId)
      .catch(() => {});
    router.push(
      isEvent
        ? `/(app)/event/${item.subjectId}`
        : `/(app)/place/${item.subjectId}`,
    );
  };

  return (
    <View className="flex-row gap-3 rounded-2xl border border-border bg-card p-3">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("open", { title: title ?? "" })}
        onPress={open}
      >
        <View className="h-[88px] w-[88px] items-center justify-center overflow-hidden rounded-xl bg-muted">
          <Icon
            name={isEvent ? "calendar-outline" : "storefront-outline"}
            size={24}
            tone="muted"
          />
          {imageId ? (
            <Image
              source={{
                uri: buildCloudinaryUrl(imageId, imageVersion ?? undefined, {
                  width: 112,
                  height: 112,
                }),
              }}
              style={{ position: "absolute", width: 88, height: 88 }}
              contentFit="cover"
            />
          ) : null}
        </View>
      </Pressable>
      <View className="flex-1 gap-1">
        <AppText variant="caption" tone="brand" className="font-semibold">
          {item.reasonLabel}
        </AppText>
        <Pressable accessibilityRole="button" onPress={open}>
          <AppText variant="bodyStrong" numberOfLines={2}>
            {title}
          </AppText>
        </Pressable>
        {meta ? (
          <AppText variant="meta" numberOfLines={1}>
            {meta}
          </AppText>
        ) : null}
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={onDismiss}
          className="mt-auto self-start"
        >
          <AppText variant="small" tone="muted">
            {t("notInterested")}
          </AppText>
        </Pressable>
      </View>
    </View>
  );
}

export default function ForYou() {
  const t = useTranslations("discovery");

  const router = useRouter();
  const recs = useRecommendations();
  const { area } = useExploreLocation();
  const dismiss = useDismissRecommendation();
  const items = recs.data ?? [];
  // "No picks yet" is only ever said for an answer the server gave.
  const view = useQueryView(recs, (list) => list.length === 0);

  return (
    <View className="flex-1 bg-background">
      <AppHeader
        variant="title"
        title={t("forYou")}
        backFallback="/(app)/(tabs)"
      />
      <FlatList
        data={items}
        keyExtractor={(i) => i.id}
        contentContainerClassName="gap-3 p-4 pb-16"
        refreshControl={<Refresher onRefresh={() => recs.refetch()} />}
        ListHeaderComponent={
          <SponsoredRow
            location={area ? { lat: area.lat, lng: area.lng } : null}
            className="-mx-4"
          />
        }
        renderItem={({ item }) => (
          <PickRow item={item} onDismiss={() => dismiss.mutate(item)} />
        )}
        ListEmptyComponent={
          view.kind === "empty" ? (
            <EmptyState
              icon="sparkles-outline"
              title={t("noPicksYet")}
              description={t("turnOnAlertsAfterYouGet2")}
              actionLabel={t("manageNotifications")}
              onAction={() => router.push("/(app)/settings/notifications")}
            />
          ) : (
            <QueryUnavailable
              view={view}
              subject={t("yourPicks")}
              onRetry={() => recs.refetch()}
              loading={
                <View className="gap-3">
                  {["a", "b", "c"].map((k) => (
                    <Skeleton key={k} width="100%" height={112} radius={16} />
                  ))}
                </View>
              }
            />
          )
        }
        ListFooterComponent={
          items.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/(app)/settings/notifications")}
              className="items-center pt-2"
            >
              <AppText variant="small" tone="brand">
                {t("manageNotifications")}
              </AppText>
            </Pressable>
          ) : null
        }
      />
    </View>
  );
}
