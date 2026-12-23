import { QueryUnavailable } from "@/components/app/QueryUnavailable";
import { ManagingAsCard } from "@/features/teams/ManagingAs";
import { ToolCardRow } from "@/features/tools/ToolCardRow";
import {
  TOOL_GROUPS,
  TOOL_ICON,
  openToolCard,
} from "@/features/tools/toolRoutes";
import { useToolsOverview } from "@/features/tools/useTools";
import { useQueryView } from "@/lib/useQueryView";
import { formatCount } from "@abonten/core/i18n/format";
import type { ToolsOverview } from "@abonten/types/toolsType";
import {
  AppText,
  EmptyState,
  Overline,
  Refresher,
  Skeleton,
} from "@abonten/ui-native";
import { useLocale, useTranslations } from "@abonten/ui-native/i18n";
import { Stack, useRouter } from "expo-router";
import { ScrollView, View } from "react-native";

// Tools (docs/architecture/business-tools.md): everything the account
// acting ("Managing as") can set up or buy to reach more people and sell
// more, grouped by goal. The server decides which cards show — the
// account's role, each tool's programme — and how far each one is set up;
// a card opens the app's own screen for that tool.

function Glance({ overview }: { overview: ToolsOverview }) {
  const t = useTranslations("toolsApp");
  const { locale } = useLocale();
  const items: { key: string; label: string; value: number }[] = [
    {
      key: "followers",
      label: t("hub.followers"),
      value: overview.counts.followers,
    },
    {
      key: "events",
      label: t("hub.upcomingEvents"),
      value: overview.counts.upcomingEvents,
    },
    { key: "places", label: t("hub.places"), value: overview.counts.places },
    { key: "shops", label: t("hub.shops"), value: overview.counts.shops },
  ];
  return (
    <View className="flex-row flex-wrap gap-2">
      {items.map((item) => (
        <View
          key={item.key}
          className="min-w-[46%] flex-1 gap-0.5 rounded-2xl border border-border bg-card p-3"
        >
          <AppText variant="sectionTitle">
            {formatCount(item.value, locale)}
          </AppText>
          <AppText variant="caption">{item.label}</AppText>
        </View>
      ))}
    </View>
  );
}

export default function ToolsHubScreen() {
  const t = useTranslations("toolsApp");
  const router = useRouter();
  const q = useToolsOverview();
  const view = useQueryView(q);
  const overview = q.data?.status === 200 ? q.data.data : null;

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ title: t("hub.title") }} />
      <ScrollView
        className="flex-1 bg-background"
        contentContainerClassName="gap-5 p-4 pb-16"
        refreshControl={<Refresher onRefresh={() => q.refetch()} />}
      >
        <ManagingAsCard />

        <View className="gap-1">
          <AppText variant="sectionTitle">{t("hub.heading")}</AppText>
          <AppText variant="body" tone="muted">
            {t("hub.intro")}
          </AppText>
        </View>

        {q.data && q.data.status !== 200 ? (
          <EmptyState
            icon="alert-circle-outline"
            title={t("hub.couldNotLoad")}
            description={q.data.message}
            actionLabel={t("retry")}
            onAction={() => q.refetch()}
          />
        ) : !overview ? (
          <QueryUnavailable
            view={view}
            subject={t("hub.subject")}
            onRetry={() => q.refetch()}
            loading={
              <View className="gap-3">
                {["a", "b", "c", "d"].map((k) => (
                  <Skeleton key={k} width="100%" height={76} radius={16} />
                ))}
              </View>
            }
          />
        ) : (
          <>
            <Glance overview={overview} />
            {TOOL_GROUPS.map((group) => {
              // A card a newer server added that this build can't word yet
              // stays out rather than showing a raw message key.
              const cards = overview.tools.filter(
                (c) => c.group === group && c.id in TOOL_ICON,
              );
              if (cards.length === 0) return null;
              return (
                <View key={group} className="gap-2">
                  <View className="gap-0.5">
                    <Overline>{t(`group.${group}.title`)}</Overline>
                    <AppText variant="meta">{t(`group.${group}.body`)}</AppText>
                  </View>
                  {cards.map((card) => (
                    <ToolCardRow
                      key={card.id}
                      card={card}
                      onPress={() => openToolCard(router, card)}
                    />
                  ))}
                </View>
              );
            })}
            {overview.tools.length === 0 ? (
              <EmptyState
                icon="construct-outline"
                title={t("hub.noneTitle")}
                description={t("hub.noneBody")}
              />
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}
