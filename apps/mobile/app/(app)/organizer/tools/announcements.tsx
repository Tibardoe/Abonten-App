import { QueryUnavailable } from "@/components/app/QueryUnavailable";
import { useSellerHome } from "@/features/shop/seller/useSellerShop";
import { ManagingAsCard, TeamRoleBlocked } from "@/features/teams/ManagingAs";
import { useActingTeams } from "@/features/teams/useTeams";
import { AnnouncementCard } from "@/features/tools/AnnouncementCard";
import { AnnouncementComposer } from "@/features/tools/AnnouncementComposer";
import {
  useAnnouncementsManage,
  useDeleteAnnouncement,
  useToolPrograms,
} from "@/features/tools/useTools";
import { IN_APP_PROMOTION_PURCHASES } from "@/lib/storePolicy";
import { useQueryView } from "@/lib/useQueryView";
import { formatDateTime } from "@abonten/core/i18n/format";
import type { AnnouncementManage } from "@abonten/types/toolsType";
import {
  AppText,
  Badge,
  Button,
  EmptyState,
  KeyboardAwareScrollView,
  Overline,
  Refresher,
  useToast,
} from "@abonten/ui-native";
import { useLocale, useTranslations } from "@abonten/ui-native/i18n";
import { Stack, useRouter } from "expo-router";
import { Alert, View } from "react-native";

// Updates to followers (docs/architecture/business-tools.md): write
// one, see who was told and what it did, delete one, and — on Android —
// boost one as a Sponsored card near the account's area (paid, BT4). The
// iPhone app shows existing boosts but sells none (App Review 3.1.1).

function Stat({ label }: { label: string }) {
  return (
    <View className="rounded-full bg-muted px-2.5 py-1">
      <AppText variant="caption">{label}</AppText>
    </View>
  );
}

function ItemFooter({
  item,
  canBoost,
}: {
  item: AnnouncementManage;
  canBoost: boolean;
}) {
  const t = useTranslations("toolsApp");
  const { locale } = useLocale();
  const router = useRouter();
  const toast = useToast();
  const remove = useDeleteAnnouncement();
  const live = item.status === "published";
  const hidden =
    item.moderationState === "hidden" || item.moderationState === "removed";
  const boostRunning = !!item.boost?.active;

  function confirmDelete() {
    Alert.alert(t("item.deleteTitle"), t("item.deleteBody"), [
      { text: t("notNow"), style: "cancel" },
      {
        text: t("item.delete"),
        style: "destructive",
        onPress: async () => {
          try {
            const res = await remove.mutateAsync(item.id);
            if (res.status !== 200) {
              toast.error(t("item.couldNotDelete"), {
                description: res.message,
              });
              return;
            }
            toast.success(t("item.deleted"));
          } catch {
            toast.error(t("item.couldNotDelete"), {
              description: t("checkConnection"),
            });
          }
        },
      },
    ]);
  }

  return (
    <View className="gap-3 border-t border-border pt-3">
      <View className="flex-row flex-wrap items-center gap-2">
        {!live ? <Badge label={t("item.deletedBadge")} tone="muted" /> : null}
        {hidden ? (
          <Badge label={t("item.hiddenBadge")} tone="destructive" />
        ) : null}
        {boostRunning ? (
          <Badge label={t("item.boostedBadge")} tone="primary" />
        ) : null}
      </View>
      <View className="flex-row flex-wrap gap-2">
        <Stat
          label={t("item.told", {
            count: item.recipients,
          })}
        />
        <Stat
          label={t("item.pushed", {
            count: item.pushed,
          })}
        />
        <Stat
          label={t("item.opened", {
            count: item.opened,
          })}
        />
      </View>
      {live && !hidden ? (
        <AppText variant="caption">
          {t("item.onPageUntil", {
            date: formatDateTime(item.expiresAt, locale),
          })}
        </AppText>
      ) : null}
      {item.boost ? (
        <View className="gap-2 rounded-xl bg-muted p-3">
          <AppText variant="small">
            {item.boost.active && item.boost.endsAt
              ? t("item.boostUntil", {
                  date: formatDateTime(item.boost.endsAt, locale),
                })
              : item.boost.endsAt
                ? t("item.boostEnded", {
                    date: formatDateTime(item.boost.endsAt, locale),
                  })
                : t("item.boostStarting")}
          </AppText>
          <View className="flex-row flex-wrap gap-2">
            <Stat
              label={t("item.impressions", {
                count: item.boost.impressions,
              })}
            />
            <Stat
              label={t("item.clicks", {
                count: item.boost.clicks,
              })}
            />
          </View>
        </View>
      ) : null}
      <View className="flex-row flex-wrap gap-2">
        {canBoost && live && !hidden && !boostRunning ? (
          <Button
            title={t("item.boost")}
            size="sm"
            leftIcon="rocket-outline"
            onPress={() =>
              router.push({
                pathname: "/(app)/organizer/tools/buy",
                params: { kind: "announcement_boost", subject: item.id },
              })
            }
          />
        ) : null}
        {live ? (
          <Button
            title={t("item.delete")}
            size="sm"
            variant="outline"
            leftIcon="trash-outline"
            loading={remove.isPending && remove.variables === item.id}
            onPress={confirmDelete}
          />
        ) : null}
      </View>
    </View>
  );
}

export default function AnnouncementsScreen() {
  const t = useTranslations("toolsApp");
  const { current, can } = useActingTeams();
  const q = useAnnouncementsManage();
  const view = useQueryView(q);
  const programs = useToolPrograms();
  const home = useSellerHome();
  const manage = q.data?.status === 200 ? q.data.data : null;
  const showItems =
    home.data?.status === 200 &&
    home.data.data.program.enabled &&
    home.data.data.shops.length > 0;
  const canBoost =
    IN_APP_PROMOTION_PURCHASES &&
    programs.paidTools.enabled &&
    can("promotions.buy");

  if (current && !can("announcements.post")) {
    return (
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ title: t("announcements.title") }} />
        <TeamRoleBlocked />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ title: t("announcements.title") }} />
      <KeyboardAwareScrollView
        className="flex-1 bg-background"
        contentContainerClassName="gap-5 p-4 pb-16"
        keyboardShouldPersistTaps="handled"
        refreshControl={<Refresher onRefresh={() => q.refetch()} />}
      >
        <ManagingAsCard />
        <View className="gap-1">
          <AppText variant="body" tone="muted">
            {t("announcements.intro")}
          </AppText>
        </View>

        {q.data && q.data.status !== 200 ? (
          <EmptyState
            icon="megaphone-outline"
            title={t("announcements.unavailableTitle")}
            description={q.data.message}
            actionLabel={t("retry")}
            onAction={() => q.refetch()}
          />
        ) : !manage ? (
          <QueryUnavailable
            view={view}
            subject={t("announcements.subject")}
            onRetry={() => q.refetch()}
          />
        ) : (
          <>
            <AnnouncementComposer manage={manage} showItems={showItems} />

            <View className="gap-3">
              <Overline>{t("announcements.posted")}</Overline>
              {!IN_APP_PROMOTION_PURCHASES ? (
                <AppText variant="caption">
                  {t("announcements.boostNotInThisApp")}
                </AppText>
              ) : programs.paidTools.enabled && can("promotions.buy") ? (
                <AppText variant="caption">
                  {t("announcements.boostHint", {
                    km: programs.paidTools.boostRadiusKm,
                  })}
                </AppText>
              ) : null}
              {manage.items.length === 0 ? (
                <EmptyState
                  icon="chatbox-ellipses-outline"
                  title={t("announcements.noneTitle")}
                  description={t("announcements.noneBody", {
                    days: manage.program.updatesDays,
                  })}
                />
              ) : (
                manage.items.map((item) => (
                  <AnnouncementCard
                    key={item.id}
                    item={item}
                    footer={<ItemFooter item={item} canBoost={canBoost} />}
                  />
                ))
              )}
            </View>
          </>
        )}
      </KeyboardAwareScrollView>
    </View>
  );
}
