import { useSession } from "@/auth/SessionProvider";
import { AccountSetupCard } from "@/components/account/AccountSetupCard";
import { AppHeader } from "@/components/app/AppHeader";
import { AppearanceToggle } from "@/components/app/AppearanceToggle";
import { useTabBarListPadding } from "@/components/app/GlassTabBar";
import { useContentProgram } from "@/features/content/useContentProgram";
import { useOpenConversation } from "@/features/messaging/useOpenConversation";
import { unregisterPushToken } from "@/features/notifications/usePushRegistration";
import { useProfile } from "@/features/profile/useProfile";
import { useRewardsProgram } from "@/features/rewards/useRewards";
import { useIsOrganizer, useIsPlaceOwner } from "@/features/roles/useRoles";
import { useSafetyProgram } from "@/features/safety/useSafety";
import { useMyShopOrders, useShopEnabled } from "@/features/shop/buyer/useShop";
import { useActingTeams } from "@/features/teams/useTeams";
import { useBalance } from "@/features/ticketPlans/useTicketPlans";
import { isPlanOpen } from "@abonten/core/ticketPlans/rules";
import {
  AppText,
  Avatar,
  Button,
  Divider,
  Icon,
  type IoniconName,
  Label,
  PressableCard,
} from "@abonten/ui-native";
import { useTranslations } from "@abonten/ui-native/i18n";
import { useRouter } from "expo-router";
import { Pressable, ScrollView, View } from "react-native";

function NavRow({
  icon,
  label,
  onPress,
}: {
  icon: IoniconName;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className="flex-row items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 active:opacity-80"
    >
      <Icon name={icon} size={20} tone="muted" />
      <AppText variant="body" className="flex-1">
        {label}
      </AppText>
      <Icon name="chevron-forward" size={16} tone="muted" />
    </Pressable>
  );
}

export default function Account() {
  const { session, signOut } = useSession();
  const { data: profile } = useProfile();
  const isOrganizer = useIsOrganizer();
  const isPlaceOwner = useIsPlaceOwner();
  const actingTeams = useActingTeams();
  // Tools serves events, places and teams alike: a place owner who hosts
  // no events, or a team member, needs the way in too.
  const showTools = isOrganizer || isPlaceOwner || actingTeams.teams.length > 0;
  const router = useRouter();
  const t = useTranslations("navigation");
  const tShop = useTranslations("shopApp");
  const tTools = useTranslations("toolsApp");
  // Orders stay reachable after the Shop is switched off for someone who
  // has some (the list is asked for only then).
  const shopEnabled = useShopEnabled();
  const shopOrders = useMyShopOrders(!!session && !shopEnabled);
  const showOrders =
    shopEnabled || (shopOrders.data?.pages[0]?.items.length ?? 0) > 0;
  const tSettings = useTranslations("settings");
  const listPadding = useTabBarListPadding();
  const openSupport = useOpenConversation();
  // Rewards rolls out by audience; the row appears once it's on for them.
  const rewards = useRewardsProgram({ enabled: !!session });
  // Fails closed (hidden) until known; restored from the offline cache.
  const content = useContentProgram();
  const { program: safety } = useSafetyProgram();
  // Balance shows once Pay small small is open to this person, or while a
  // plan of theirs is running (the programme going off never hides it).
  const balance = useBalance();
  const balanceData =
    balance.data?.status === 200 ? (balance.data.data ?? null) : null;
  const showBalance =
    !!balanceData &&
    (balanceData.plansEnabled ||
      balanceData.plans.some((p) => isPlanOpen(p.status)));

  async function onSignOut() {
    await unregisterPushToken();
    await signOut();
  }

  if (!session) {
    return (
      <View className="flex-1 bg-background">
        <AppHeader variant="branded" />
        <ScrollView
          className="flex-1 bg-background"
          contentContainerClassName="gap-6 px-6 pt-10"
          contentContainerStyle={{ paddingBottom: listPadding }}
        >
          <View className="items-center gap-2">
            <Icon name="person-circle-outline" size={48} tone="muted" />
            <AppText variant="sectionTitle">{t("signInToAbonten")}</AppText>
            <AppText variant="muted" className="text-center">
              {t("signInToBuyTicketsSave")}
            </AppText>
          </View>
          <Button
            title={t("signIn")}
            onPress={() => router.push("/(auth)/sign-in")}
          />

          <View className="gap-2">
            <Label>{tSettings("appearance.title")}</Label>
            <AppearanceToggle />
          </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background">
      <AppHeader variant="branded" />
      <ScrollView
        className="flex-1 bg-background"
        contentContainerClassName="gap-5 px-4 pt-6"
        contentContainerStyle={{ paddingBottom: listPadding }}
      >
        <PressableCard
          className="flex-row items-center gap-3"
          disabled={!profile?.username}
          onPress={
            profile?.username
              ? () => router.push(`/(app)/user/${profile.username}`)
              : undefined
          }
        >
          <Avatar
            publicId={profile?.avatar_public_id}
            version={profile?.avatar_version}
            size={52}
          />
          <View className="flex-1">
            <AppText variant="cardTitle">
              {profile?.full_name ?? profile?.username ?? t("yourAccount")}
            </AppText>
            {profile?.username ? (
              <AppText variant="meta">@{profile.username}</AppText>
            ) : session.user.phone ? (
              <AppText variant="meta">{session.user.phone}</AppText>
            ) : null}
          </View>
          {profile?.username ? (
            <Icon name="chevron-forward" size={16} tone="muted" />
          ) : null}
        </PressableCard>

        <AccountSetupCard variant="row" />

        <View className="gap-2">
          <NavRow
            icon="settings-outline"
            label={t("settings")}
            onPress={() => router.push("/(app)/settings")}
          />
          <NavRow
            icon="notifications-outline"
            label={t("notifications")}
            onPress={() => router.push("/(app)/notifications")}
          />
          <NavRow
            icon="receipt-outline"
            label={t("myEvents")}
            onPress={() => router.push("/(app)/tickets")}
          />
          {safety.enabled ? (
            <NavRow
              icon="shield-checkmark-outline"
              label={t("safety")}
              onPress={() => router.push("/(app)/safety")}
            />
          ) : null}
          {/* Spotlight & Stories: your creator hub when you can post, and
              the Spotlights you saved (your profile's Saved segment). The
              feed itself is the Spotlight tab, so it is not repeated here. */}
          {content.program.canPublish &&
          (content.program.spotlightPosting ||
            content.program.storiesPosting) ? (
            <NavRow
              icon="play-circle-outline"
              label={t("yourSpotlightsStories")}
              onPress={() => router.push("/(app)/spotlight/manage")}
            />
          ) : null}
          {content.program.spotlight && profile?.username ? (
            <NavRow
              icon="bookmark-outline"
              label={t("savedSpotlights")}
              onPress={() =>
                router.push(
                  `/(app)/user/${profile.username}?tab=spotlights&segment=saved`,
                )
              }
            />
          ) : null}
          {showOrders ? (
            <NavRow
              icon="bag-handle-outline"
              label={tShop("yourOrders")}
              onPress={() => router.push("/(app)/orders")}
            />
          ) : null}
          <NavRow
            icon="swap-horizontal-outline"
            label={t("transactions")}
            onPress={() => router.push("/(app)/transactions")}
          />
          {showBalance ? (
            <NavRow
              icon="wallet-outline"
              label={t("balance")}
              onPress={() => router.push("/(app)/balance")}
            />
          ) : null}
          {rewards.data?.enabled ? (
            <NavRow
              icon="gift-outline"
              label={t("rewards")}
              onPress={() => router.push("/(app)/rewards")}
            />
          ) : null}
          <NavRow
            icon="card-outline"
            label={t("wallets")}
            onPress={() => router.push("/(app)/wallet")}
          />
          <NavRow
            icon="location-outline"
            label={t("places")}
            onPress={() => router.push("/(app)/places")}
          />
          {isOrganizer ? (
            <NavRow
              icon="grid-outline"
              label={t("organizer")}
              onPress={() => router.push("/(app)/organizer")}
            />
          ) : null}
          {showTools ? (
            <NavRow
              icon="construct-outline"
              label={tTools("navEntry")}
              onPress={() => router.push("/(app)/organizer/tools")}
            />
          ) : null}
          <NavRow
            icon="help-buoy-outline"
            label={t("helpSupport")}
            onPress={() => {
              if (!openSupport.isPending)
                openSupport.mutate({ type: "support" });
            }}
          />
        </View>

        <View className="gap-2">
          <Label>{tSettings("appearance.title")}</Label>
          <AppearanceToggle />
        </View>

        <Divider />

        <Button
          title={t("signOut")}
          variant="outline"
          className="border-destructive"
          onPress={onSignOut}
        />
      </ScrollView>
    </View>
  );
}
