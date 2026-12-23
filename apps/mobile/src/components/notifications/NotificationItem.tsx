import { buildCloudinaryUrl } from "@abonten/core/cloudinaryUrl";
import { formatDateWithSuffix } from "@abonten/core/dateFormatter";
import type {
  NotificationEntityKind,
  NotificationType,
} from "@abonten/types/notificationType";
import { AppText, Icon, type IoniconName } from "@abonten/ui-native";
import { useLocale } from "@abonten/ui-native/i18n";
import { Image } from "expo-image";
import { useState } from "react";
import { Pressable, View } from "react-native";

const KIND_ICON: Record<NotificationEntityKind, IoniconName> = {
  ticket: "ticket-outline",
  ticket_sale: "cash-outline",
  event: "calendar-outline",
  event_featured: "sparkles-outline",
  place: "storefront-outline",
  place_featured: "sparkles-outline",
  review_reply: "chatbubble-ellipses-outline",
  review_received: "star-outline",
  profile: "person-circle-outline",
  place_claim: "shield-checkmark-outline",
  place_booking: "bookmark-outline",
  message: "chatbubble-ellipses-outline",
  rewards: "gift-outline",
  fieldops: "briefcase-outline",
  verification: "ribbon-outline",
  recommendation: "sparkles-outline",
  spotlight: "play-circle-outline",
  story: "aperture-outline",
  follow: "person-add-outline",
  content_campaign: "megaphone-outline",
  area: "map-outline",
  safety: "shield-checkmark-outline",
  identity: "id-card-outline",
  ticket_plan: "wallet-outline",
  ticket_transfer: "paper-plane-outline",
  team: "people-outline",
  team_money: "wallet-outline",
  payout: "cash-outline",
  listing_views: "stats-chart-outline",
  shop_purchase: "bag-handle-outline",
  shop_sale: "storefront-outline",
  shop_product: "pricetag-outline",
  announcement: "megaphone-outline",
  tool_purchase: "rocket-outline",
};

function fallbackIcon(kind?: NotificationEntityKind): IoniconName {
  return (kind && KIND_ICON[kind]) || "notifications-outline";
}

function Thumbnail({ item }: { item: NotificationType }) {
  const [failed, setFailed] = useState(false);
  const hasImage = !!item.image_public_id && !!item.image_version && !failed;

  if (hasImage) {
    return (
      <Image
        source={{
          uri: buildCloudinaryUrl(
            item.image_public_id as string,
            item.image_version as string,
            { width: 112, height: 112 },
          ),
        }}
        style={{ width: 48, height: 48, borderRadius: 10 }}
        contentFit="cover"
        transition={120}
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <View className="h-12 w-12 items-center justify-center rounded-[10px] bg-muted">
      <Icon name={fallbackIcon(item.data?.kind)} size={20} tone="muted" />
    </View>
  );
}

export function NotificationItem({
  item,
  onPress,
}: {
  item: NotificationType;
  onPress: () => void;
}) {
  const { locale } = useLocale();

  const unread = !item.read_at;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className={`flex-row gap-3 rounded-xl border p-3 active:opacity-80 ${
        unread ? "border-primary/30 bg-primary/5" : "border-border bg-card"
      }`}
    >
      <Thumbnail item={item} />
      <View className="flex-1 gap-0.5">
        <View className="flex-row items-start gap-2">
          <AppText
            variant={unread ? "bodyStrong" : "body"}
            className="flex-1"
            numberOfLines={2}
          >
            {item.title}
          </AppText>
          {unread ? (
            <View className="mt-1.5 h-2 w-2 rounded-full bg-primary" />
          ) : null}
        </View>
        {item.body ? (
          <AppText variant="meta" numberOfLines={2}>
            {item.body}
          </AppText>
        ) : null}
        <AppText variant="caption">
          {formatDateWithSuffix(item.created_at, undefined, locale)}
        </AppText>
      </View>
    </Pressable>
  );
}
