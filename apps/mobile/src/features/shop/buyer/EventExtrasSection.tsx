import { AppText, SectionTitle } from "@abonten/ui-native";
import { useTranslations } from "@abonten/ui-native/i18n";
import { FlatList, View } from "react-native";
import { ProductCard } from "./ProductCard";
import { useEventExtras } from "./useShop";

// An event's Extras on its details screen: its organizer's items picked
// up at the event (merch, drinks…). Nothing is shown when there are none,
// when the Shop is off for this person, or when the read failed: the
// tickets are the page, the Extras only an addition.

const CARD_WIDTH = 156;

export function EventExtrasSection({ eventId }: { eventId: string }) {
  const t = useTranslations("shopApp");
  const query = useEventExtras(eventId);
  const data = query.data?.status === 200 ? query.data.data : null;
  if (!data || data.items.length === 0) return null;

  return (
    <View className="gap-3">
      <View className="gap-0.5">
        <SectionTitle>{t("extras")}</SectionTitle>
        <AppText variant="meta">{t("extrasBody")}</AppText>
      </View>
      <FlatList
        horizontal
        data={data.items}
        keyExtractor={(p) => p.id}
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="gap-3"
        renderItem={({ item }) => (
          <ProductCard product={item} width={CARD_WIDTH} />
        )}
      />
    </View>
  );
}
