import { buildCloudinaryUrl } from "@abonten/core/cloudinaryUrl";
import { formatDate } from "@abonten/core/i18n/format";
import type { ShopPhoto } from "@abonten/types/shopType";
import type { AnnouncementView } from "@abonten/types/toolsType";
import { AppText, Avatar, Icon } from "@abonten/ui-native";
import { useLocale, useTranslations } from "@abonten/ui-native/i18n";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { announcementLinkRoute } from "./toolRoutes";

// One update as people see it: who posted it, when, what it says, its
// photo and what it links to. The same card shows under Updates on a page,
// as a Sponsored card (with its label, `sponsored`) and in the author's own
// list (`footer` carries their stats and actions).

export function AnnouncementPhoto({
  photo,
  width,
}: {
  photo: ShopPhoto;
  width: number;
}) {
  return (
    <Image
      source={{
        uri: buildCloudinaryUrl(photo.publicId, photo.version ?? null, {
          width,
        }),
      }}
      style={{ width: "100%", aspectRatio: 4 / 3, borderRadius: 12 }}
      contentFit="cover"
      transition={150}
      accessible={false}
    />
  );
}

export function AnnouncementCard({
  item,
  sponsored = false,
  onOpen,
  photoWidth = 360,
  compact = false,
  footer,
}: {
  item: AnnouncementView;
  sponsored?: boolean;
  /** Called before the link opens (a Sponsored card records the click). */
  onOpen?: () => void;
  photoWidth?: number;
  /** A card in a sideways row: the text is cut after a few lines. */
  compact?: boolean;
  footer?: ReactNode;
}) {
  const t = useTranslations("toolsApp");
  const { locale } = useLocale();
  const router = useRouter();
  const linkRoute = item.link ? announcementLinkRoute(item.link) : null;

  const openLink = () => {
    if (!linkRoute) return;
    onOpen?.();
    router.push(linkRoute as never);
  };

  return (
    <View className="gap-3 rounded-2xl border border-border bg-card p-4">
      <View className="flex-row items-center gap-3">
        <Avatar
          publicId={item.publisherImage?.publicId ?? null}
          version={item.publisherImage?.version ?? null}
          size={36}
        />
        <View className="flex-1">
          <AppText variant="bodyStrong" numberOfLines={1}>
            {item.publisherName}
          </AppText>
          <AppText variant="caption">
            {sponsored
              ? t("updates.sponsored")
              : formatDate(item.createdAt, locale)}
          </AppText>
        </View>
        {sponsored ? (
          <Icon name="megaphone-outline" size={16} tone="muted" />
        ) : null}
      </View>
      <AppText variant="body" numberOfLines={compact ? 4 : undefined}>
        {item.body}
      </AppText>
      {item.photo ? (
        <AnnouncementPhoto photo={item.photo} width={photoWidth} />
      ) : null}
      {item.link ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={t("updates.openLink", { title: item.link.title })}
          disabled={!linkRoute}
          onPress={openLink}
          className="flex-row items-center gap-2 rounded-xl bg-muted px-3 py-2 active:opacity-80"
        >
          <Icon
            name={
              item.link.kind === "event"
                ? "calendar-outline"
                : item.link.kind === "place"
                  ? "location-outline"
                  : "bag-handle-outline"
            }
            size={16}
            tone="muted"
          />
          <AppText variant="small" className="flex-1" numberOfLines={1}>
            {item.link.title}
          </AppText>
          {linkRoute ? (
            <Icon name="chevron-forward" size={16} tone="muted" />
          ) : null}
        </Pressable>
      ) : null}
      {footer}
    </View>
  );
}
