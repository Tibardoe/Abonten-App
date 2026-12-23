import { QueryUnavailable } from "@/components/app/QueryUnavailable";
import { TeamRoleBlocked } from "@/features/teams/ManagingAs";
import { useActingTeams } from "@/features/teams/useTeams";
import { useToolPrograms, useWaitlistEvent } from "@/features/tools/useTools";
import { useQueryView } from "@/lib/useQueryView";
import { formatCount, formatDateTimeIn } from "@abonten/core/i18n/format";
import {
  AppText,
  Badge,
  Button,
  Card,
  EmptyState,
  Overline,
  Refresher,
} from "@abonten/ui-native";
import { useLocale, useTranslations } from "@abonten/ui-native/i18n";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { ScrollView, View } from "react-native";

// One event's waiting list: how many wait, whether it is sold out, and
// every time tickets came back — how many were told first (the head start)
// and how many after it. Times are on the event's own clock.

export default function WaitlistEventScreen() {
  const t = useTranslations("toolsApp");
  const { locale } = useLocale();
  const router = useRouter();
  const params = useLocalSearchParams<{
    eventId: string;
    title?: string;
    tz?: string;
  }>();
  const { current, can } = useActingTeams();
  const programs = useToolPrograms();
  const q = useWaitlistEvent(params.eventId ?? "");
  const view = useQueryView(q);
  const data = q.data?.status === 200 ? q.data.data : null;
  // The list passes the name and zone for the first paint; the detail's
  // own answer wins (a cold deep link has no params).
  const title = data?.title ?? params.title ?? t("waitlists.eventTitle");
  const zone = data?.timezone ?? params.tz;

  if (current && !can("events.manage", "attendees.view")) {
    return (
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ title }} />
        <TeamRoleBlocked />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ title }} />
      <ScrollView
        className="flex-1 bg-background"
        contentContainerClassName="gap-5 p-4 pb-16"
        refreshControl={<Refresher onRefresh={() => q.refetch()} />}
      >
        {q.data && q.data.status !== 200 ? (
          <EmptyState
            icon="hourglass-outline"
            title={t("waitlists.unavailableTitle")}
            description={q.data.message}
            actionLabel={t("retry")}
            onAction={() => q.refetch()}
          />
        ) : !data ? (
          <QueryUnavailable
            view={view}
            subject={t("waitlists.subject")}
            onRetry={() => q.refetch()}
          />
        ) : (
          <>
            <Card className="gap-2">
              {data.startsAt ? (
                <AppText variant="meta">
                  {formatDateTimeIn(data.startsAt, locale, data.timezone)}
                </AppText>
              ) : null}
              <AppText variant="hero">
                {formatCount(data.waiting, locale)}
              </AppText>
              <AppText variant="meta">
                {t("waitlists.peopleWaiting", { count: data.waiting })}
              </AppText>
              <View className="flex-row">
                {data.soldOut ? (
                  <Badge label={t("waitlists.soldOut")} tone="warning" />
                ) : (
                  <Badge label={t("waitlists.onSale")} tone="success" />
                )}
              </View>
              <AppText variant="small" tone="muted">
                {data.soldOut
                  ? t("waitlists.soldOutBody")
                  : t("waitlists.onSaleBody")}
              </AppText>
            </Card>

            <View className="gap-1">
              <AppText variant="small" tone="muted">
                {t("waitlists.howItWorks", {
                  minutes: programs.waitlist.headStartMinutes,
                  people: programs.waitlist.headStartPeople,
                })}
              </AppText>
            </View>

            <View className="gap-2">
              <Overline>{t("waitlists.releases")}</Overline>
              {data.releases.length === 0 ? (
                <AppText variant="muted">{t("waitlists.noReleases")}</AppText>
              ) : (
                data.releases.map((r) => (
                  <Card key={r.releasedAt} className="gap-1">
                    <AppText variant="bodyStrong">
                      {formatDateTimeIn(r.releasedAt, locale, zone)}
                    </AppText>
                    <AppText variant="small">
                      {t("waitlists.toldEarly", { count: r.toldEarly })}
                    </AppText>
                    <AppText variant="small" tone="muted">
                      {r.toldRest == null
                        ? t("waitlists.restPending")
                        : t("waitlists.toldRest", { count: r.toldRest })}
                    </AppText>
                  </Card>
                ))
              )}
            </View>

            <Button
              title={t("waitlists.manageEvent")}
              variant="outline"
              onPress={() =>
                router.push(`/(app)/organizer/events/${params.eventId}`)
              }
            />
          </>
        )}
      </ScrollView>
    </View>
  );
}
