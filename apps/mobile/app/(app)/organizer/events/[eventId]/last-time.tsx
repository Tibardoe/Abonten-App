import { QueryUnavailable } from "@/components/app/QueryUnavailable";
import {
  usePreviousEditionOptions,
  useSetPreviousEdition,
} from "@/features/organizer/usePreviousEdition";
import { useQueryView } from "@/lib/useQueryView";
import { getFormattedEventDate } from "@abonten/core/dateFormatter";
import { AppText, Button, Icon, useToast } from "@abonten/ui-native";
import { useLocale, useTranslations } from "@abonten/ui-native/i18n";
import { Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";

// "Last time" for the organizer (docs/architecture/event-videos-and-last-
// time.md): pick which of their earlier events this one follows. The event
// page then shows how that one went; the old page points here.
export default function EventLastTimeScreen() {
  const t = useTranslations("events");
  const tc = useTranslations("common");
  const { locale } = useLocale();
  const toast = useToast();
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  const id = eventId ?? "";
  const q = usePreviousEditionOptions(id);
  const save = useSetPreviousEdition(id);
  const view = useQueryView(q);
  const ok = q.data && q.data.status === 200 ? q.data.data : null;
  const [choice, setChoice] = useState<string | null>(null);
  useEffect(() => {
    if (ok) setChoice(ok.current);
  }, [ok]);

  const definiteFailure = q.data !== undefined && q.data.status !== 200;
  if (!definiteFailure && view.kind !== "content" && view.kind !== "empty") {
    return (
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ title: t("lastTime.manageTitle") }} />
        <QueryUnavailable
          view={view}
          subject={t("lastTime.manageTitle")}
          onRetry={() => q.refetch()}
          loading={
            <View className="flex-1 items-center justify-center">
              <ActivityIndicator />
            </View>
          }
        />
      </View>
    );
  }
  if (!ok) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-background p-6">
        <Stack.Screen options={{ title: t("lastTime.manageTitle") }} />
        <AppText className="text-center text-muted-foreground">
          {q.data?.message ?? t("lastTime.couldNotLoad")}
        </AppText>
        <Button
          title={tc("retry")}
          variant="outline"
          onPress={() => q.refetch()}
        />
      </View>
    );
  }

  const rows: { id: string | null; label: string }[] = [
    { id: null, label: t("lastTime.none") },
    ...ok.options.map((o) => {
      const date = o.startsAt
        ? getFormattedEventDate(
            o.startsAt,
            o.startsAt,
            null,
            o.timezone,
            locale,
          ).date
        : null;
      return {
        id: o.id,
        label: date ? t("lastTime.option", { title: o.title, date }) : o.title,
      };
    }),
  ];

  const onSave = async () => {
    try {
      const res = await save.mutateAsync(choice);
      if (res.status === 200) toast.success(t("lastTime.saved"));
      else toast.error(res.message ?? t("lastTime.couldNotSave"));
    } catch {
      toast.error(t("lastTime.couldNotSave"));
    }
  };

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-4 p-4 pb-16"
    >
      <Stack.Screen options={{ title: t("lastTime.manageTitle") }} />
      <AppText variant="body" tone="muted">
        {t("lastTime.manageIntro")}
      </AppText>
      {ok.options.length === 0 ? (
        <AppText variant="body" tone="muted">
          {t("lastTime.noEarlierEvents")}
        </AppText>
      ) : null}
      <View className="gap-2">
        {rows.map((row) => {
          const selected = choice === row.id;
          return (
            <Pressable
              key={row.id ?? "none"}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => setChoice(row.id)}
              className={`flex-row items-center gap-3 rounded-xl border p-3 active:opacity-80 ${
                selected ? "border-primary bg-primary/10" : "border-border"
              }`}
            >
              <Icon
                name={selected ? "radio-button-on" : "radio-button-off"}
                size={20}
                tone={selected ? "primary" : "muted"}
              />
              <AppText variant="body" className="flex-1">
                {row.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
      <Button
        title={t("lastTime.save")}
        loading={save.isPending}
        disabled={save.isPending || choice === ok.current}
        onPress={onSave}
      />
    </ScrollView>
  );
}
