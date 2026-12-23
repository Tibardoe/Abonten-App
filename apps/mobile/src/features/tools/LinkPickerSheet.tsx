import { useOrganizerEvents } from "@/features/organizer/useOrganizer";
import {
  flattenOrganizerPlaces,
  useOrganizerPlaces,
} from "@/features/organizer/useOrganizerPlaces";
import {
  useSellerHome,
  useSellerProducts,
} from "@/features/shop/seller/useSellerShop";
import { formatDate } from "@abonten/core/i18n/format";
import type { AnnouncementLinkKind } from "@abonten/types/toolsType";
import {
  AppText,
  Button,
  Chip,
  Icon,
  SegmentedTabs,
  Sheet,
} from "@abonten/ui-native";
import { useLocale, useTranslations } from "@abonten/ui-native/i18n";
import { useState } from "react";
import { Pressable, View } from "react-native";

// What an update links to: one of the account's own events, places or
// items (the server checks it is theirs). Only what can still be opened is
// offered: no cancelled or archived events, no unpublished places, no
// hidden or archived items.

export type PickedLink = {
  kind: AnnouncementLinkKind;
  id: string;
  title: string;
};

function Row({
  title,
  sub,
  selected,
  onPress,
}: {
  title: string;
  sub?: string | null;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      className="flex-row items-center gap-3 rounded-xl border border-border px-4 py-3 active:opacity-80"
    >
      <Icon
        name={selected ? "radio-button-on" : "radio-button-off"}
        size={20}
        tone={selected ? "primary" : "muted"}
      />
      <View className="flex-1">
        <AppText variant="body" numberOfLines={2}>
          {title}
        </AppText>
        {sub ? <AppText variant="caption">{sub}</AppText> : null}
      </View>
    </Pressable>
  );
}

function EventsList({
  selectedId,
  onPick,
}: {
  selectedId: string | null;
  onPick: (link: PickedLink) => void;
}) {
  const t = useTranslations("toolsApp");
  const { locale } = useLocale();
  const q = useOrganizerEvents();
  const events = (q.data?.pages ?? [])
    .flatMap((p) => (p.status === 200 ? p.data : []))
    .filter(
      (e) =>
        e.status !== "canceled" &&
        e.status !== "archived" &&
        e.status !== "draft",
    );
  return (
    <View className="gap-2">
      {q.isPending ? (
        <AppText variant="muted">{t("linkPicker.loading")}</AppText>
      ) : null}
      {events.map((e) => (
        <Row
          key={e.id}
          title={e.title}
          sub={
            e.starts_at
              ? formatDate(e.starts_at, locale, {
                  year: "numeric",
                  month: "short",
                  day: "numeric",
                  timeZone: e.timezone ?? undefined,
                })
              : null
          }
          selected={selectedId === e.id}
          onPress={() => onPick({ kind: "event", id: e.id, title: e.title })}
        />
      ))}
      {q.hasNextPage ? (
        <Button
          title={t("linkPicker.more")}
          variant="ghost"
          loading={q.isFetchingNextPage}
          onPress={() => void q.fetchNextPage()}
        />
      ) : null}
      {!q.isPending && events.length === 0 ? (
        <AppText variant="muted">{t("linkPicker.noEvents")}</AppText>
      ) : null}
    </View>
  );
}

function PlacesList({
  selectedId,
  onPick,
}: {
  selectedId: string | null;
  onPick: (link: PickedLink) => void;
}) {
  const t = useTranslations("toolsApp");
  const q = useOrganizerPlaces();
  const places = flattenOrganizerPlaces(
    (q.data?.pages ?? []).map((p) => ({
      data: p.status === 200 ? p.data : [],
    })),
  ).filter((p) => p.status === "published");
  return (
    <View className="gap-2">
      {q.isPending ? (
        <AppText variant="muted">{t("linkPicker.loading")}</AppText>
      ) : null}
      {places.map((p) => (
        <Row
          key={p.id}
          title={p.name}
          sub={p.place_category?.name ?? null}
          selected={selectedId === p.id}
          onPress={() => onPick({ kind: "place", id: p.id, title: p.name })}
        />
      ))}
      {q.hasNextPage ? (
        <Button
          title={t("linkPicker.more")}
          variant="ghost"
          loading={q.isFetchingNextPage}
          onPress={() => void q.fetchNextPage()}
        />
      ) : null}
      {!q.isPending && places.length === 0 ? (
        <AppText variant="muted">{t("linkPicker.noPlaces")}</AppText>
      ) : null}
    </View>
  );
}

function ItemsList({
  selectedId,
  onPick,
}: {
  selectedId: string | null;
  onPick: (link: PickedLink) => void;
}) {
  const t = useTranslations("toolsApp");
  const home = useSellerHome();
  const shops = home.data?.status === 200 ? home.data.data.shops : [];
  const [shopId, setShopId] = useState<string | null>(null);
  const shop = shops.find((s) => s.id === shopId) ?? shops[0] ?? null;
  const products = useSellerProducts(shop?.id ?? "");
  const items = (
    products.data?.status === 200 ? products.data.data : []
  ).filter((p) => p.status === "active");

  if (home.isPending) {
    return <AppText variant="muted">{t("linkPicker.loading")}</AppText>;
  }
  if (shops.length === 0) {
    return <AppText variant="muted">{t("linkPicker.noShop")}</AppText>;
  }
  return (
    <View className="gap-2">
      {shops.length > 1 ? (
        <View className="flex-row flex-wrap gap-2">
          {shops.map((s) => (
            <Chip
              key={s.id}
              label={s.name}
              selected={s.id === shop?.id}
              onPress={() => setShopId(s.id)}
            />
          ))}
        </View>
      ) : null}
      {products.isPending ? (
        <AppText variant="muted">{t("linkPicker.loading")}</AppText>
      ) : null}
      {items.map((p) => (
        <Row
          key={p.id}
          title={p.name}
          sub={p.shopName}
          selected={selectedId === p.id}
          onPress={() => onPick({ kind: "product", id: p.id, title: p.name })}
        />
      ))}
      {!products.isPending && items.length === 0 ? (
        <AppText variant="muted">{t("linkPicker.noItems")}</AppText>
      ) : null}
    </View>
  );
}

export function LinkPickerSheet({
  open,
  onClose,
  selected,
  onPick,
  showItems,
}: {
  open: boolean;
  onClose: () => void;
  selected: PickedLink | null;
  onPick: (link: PickedLink | null) => void;
  /** The Shop is on for the account: its items can be linked. */
  showItems: boolean;
}) {
  const t = useTranslations("toolsApp");
  const [tab, setTab] = useState<AnnouncementLinkKind>(
    selected?.kind ?? "event",
  );
  const options: { key: AnnouncementLinkKind; label: string }[] = [
    { key: "event", label: t("linkPicker.events") },
    { key: "place", label: t("linkPicker.places") },
    ...(showItems
      ? [{ key: "product" as const, label: t("linkPicker.items") }]
      : []),
  ];
  const selectedId = selected?.id ?? null;

  return (
    <Sheet open={open} onClose={onClose} title={t("linkPicker.title")}>
      <View className="gap-3">
        <AppText variant="meta">{t("linkPicker.body")}</AppText>
        <SegmentedTabs options={options} value={tab} onChange={setTab} />
        {open && tab === "event" ? (
          <EventsList selectedId={selectedId} onPick={onPick} />
        ) : null}
        {open && tab === "place" ? (
          <PlacesList selectedId={selectedId} onPick={onPick} />
        ) : null}
        {open && tab === "product" && showItems ? (
          <ItemsList selectedId={selectedId} onPick={onPick} />
        ) : null}
        {selected ? (
          <Button
            title={t("linkPicker.remove")}
            variant="ghost"
            leftIcon="close-circle-outline"
            onPress={() => onPick(null)}
          />
        ) : null}
      </View>
    </Sheet>
  );
}
