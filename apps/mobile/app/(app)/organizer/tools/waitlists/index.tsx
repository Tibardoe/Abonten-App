import { QueryUnavailable } from "@/components/app/QueryUnavailable";
import { ManagingAsCard, TeamRoleBlocked } from "@/features/teams/ManagingAs";
import { useActingTeams } from "@/features/teams/useTeams";
import {
  useOrganizerWaitlists,
  useToolPrograms,
} from "@/features/tools/useTools";
import { useQueryView } from "@/lib/useQueryView";
import { formatDateTimeIn } from "@abonten/core/i18n/format";
import type { WaitlistEventRow } from "@abonten/types/toolsType";
import {
  AppText,
  Badge,
  EmptyState,
  Icon,
  Refresher,
} from "@abonten/ui-native";
import { useLocale, useTranslations } from "@abonten/ui-native/i18n";
import { Stack, useRouter } from "expo-router";
import { FlatList, Pressable, View } from "react-native";

// Waiting lists (docs/architecture/business-tools.md): the account's
// upcoming events, how many people wait for each and whether it is sold
// out. When tickets come back, everyone waiting is told once, in the order
// they joined, the first ones with a head start (BT11).

function EventRow({ row }: { row: WaitlistEventRow }) {
  const t = useTranslations("toolsApp");
  const { locale } = useLocale();
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() =>
        router.push({
          pathname: "/(app)/organizer/tools/waitlists/[eventId]",
          params: {
            eventId: row.eventId,
            title: row.title,
            tz: row.timezone,
          },
        })
      }
      className="flex-row items-center gap-3 rounded-2xl border border-border bg-card p-4 active:opacity-80"
    >
      <View className="flex-1 gap-1">
        <AppText variant="bodyStrong" numberOfLines={2}>
          {row.title}
        </AppText>
        {row.startsAt ? (
          <AppText variant="caption">
            {formatDateTimeIn(row.startsAt, locale, row.timezone)}
          </AppText>
        ) : null}
        <View className="flex-row flex-wrap items-center gap-2 pt-0.5">
          {row.soldOut ? (
            <Badge label={t("waitlists.soldOut")} tone="warning" />
          ) : (
            <Badge label={t("waitlists.onSale")} tone="success" />
          )}
          <AppText variant="small" tone={row.waiting > 0 ? "brand" : "muted"}>
            {t("waitlists.waiting", { count: row.waiting })}
          </AppText>
        </View>
      </View>
      <Icon name="chevron-forward" size={18} tone="muted" />
    </Pressable>
  );
}

export default function WaitlistsScreen() {
  const t = useTranslations("toolsApp");
  const { current, can } = useActingTeams();
  const programs = useToolPrograms();
  const q = useOrganizerWaitlists();
  const rows = q.data?.status === 200 ? q.data.data : [];
  const view = useQueryView(q, (res) =>
    res.status === 200 ? res.data.length === 0 : false,
  );

  if (current && !can("events.manage", "attendees.view")) {
    return (
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ title: t("waitlists.title") }} />
        <TeamRoleBlocked />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ title: t("waitlists.title") }} />
      <FlatList
        data={q.data?.status === 200 ? rows : []}
        keyExtractor={(r) => r.eventId}
        contentContainerClassName="gap-3 p-4 pb-16"
        refreshControl={<Refresher onRefresh={() => q.refetch()} />}
        ListHeaderComponent={
          <View className="gap-3 pb-2">
            <ManagingAsCard />
            <AppText variant="body" tone="muted">
              {t("waitlists.intro", {
                minutes: programs.waitlist.headStartMinutes,
                people: programs.waitlist.headStartPeople,
              })}
            </AppText>
          </View>
        }
        renderItem={({ item }) => <EventRow row={item} />}
        ListEmptyComponent={
          q.data && q.data.status !== 200 ? (
            <EmptyState
              icon="hourglass-outline"
              title={t("waitlists.unavailableTitle")}
              description={q.data.message}
              actionLabel={t("retry")}
              onAction={() => q.refetch()}
            />
          ) : view.kind === "empty" ? (
            <EmptyState
              icon="calendar-outline"
              title={t("waitlists.noneTitle")}
              description={t("waitlists.noneBody")}
            />
          ) : (
            <QueryUnavailable
              view={view}
              subject={t("waitlists.subject")}
              onRetry={() => q.refetch()}
            />
          )
        }
      />
    </View>
  );
}
