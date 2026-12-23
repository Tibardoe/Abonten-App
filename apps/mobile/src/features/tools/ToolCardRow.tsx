import type { ToolCard, ToolState } from "@abonten/types/toolsType";
import {
  AppText,
  Badge,
  type BadgeTone,
  Icon,
  PressableCard,
} from "@abonten/ui-native";
import { useTranslations } from "@abonten/ui-native/i18n";
import { View } from "react-native";
import { TOOL_ICON } from "./toolRoutes";

// One card of the Tools hub: what the tool does, how far it is set up for
// this account ("On", "Set up", "Off for your account", "Coming soon"),
// "Paid" for a pay-per-use tool (BT4), and a number worth knowing (open
// orders, people waiting, updates this week).

const STATE_TONE: Record<ToolState, BadgeTone> = {
  on: "success",
  setup: "accent",
  off: "muted",
  soon: "muted",
};

// The tools that carry a number, each with its own message.
const COUNT_KEY = {
  announcements: "count.announcements",
  waitlist: "count.waitlist",
  shop_orders: "count.shop_orders",
} as const;

function countKey(id: ToolCard["id"]) {
  return id in COUNT_KEY ? COUNT_KEY[id as keyof typeof COUNT_KEY] : null;
}

export function ToolCardRow({
  card,
  onPress,
}: {
  card: ToolCard;
  onPress: () => void;
}) {
  const t = useTranslations("toolsApp");
  const soon = card.state === "soon";
  const key = countKey(card.id);
  const count =
    card.count != null && key ? t(key, { count: card.count }) : null;

  return (
    <PressableCard
      accessibilityRole="button"
      accessibilityLabel={t(`card.${card.id}.title`)}
      accessibilityHint={t(`card.${card.id}.body`)}
      accessibilityState={{ disabled: soon }}
      disabled={soon}
      onPress={onPress}
      className="p-4"
    >
      <View className="flex-row items-center gap-3">
        <View className="h-10 w-10 items-center justify-center rounded-xl bg-accent">
          <Icon
            name={TOOL_ICON[card.id] ?? "construct-outline"}
            size={20}
            tone="primary"
          />
        </View>
        <View className="flex-1 gap-1">
          <AppText variant="bodyStrong">{t(`card.${card.id}.title`)}</AppText>
          <AppText variant="meta">{t(`card.${card.id}.body`)}</AppText>
          <View className="flex-row flex-wrap items-center gap-2 pt-0.5">
            <Badge
              label={t(`state.${card.state}`)}
              tone={STATE_TONE[card.state]}
            />
            {card.paid ? <Badge label={t("paid")} tone="primary" /> : null}
            {count ? (
              <AppText variant="caption" tone="brand">
                {count}
              </AppText>
            ) : null}
          </View>
        </View>
        {soon ? null : <Icon name="chevron-forward" size={18} tone="muted" />}
      </View>
    </PressableCard>
  );
}
