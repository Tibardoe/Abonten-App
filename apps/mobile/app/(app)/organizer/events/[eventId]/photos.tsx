import { QueryUnavailable } from "@/components/app/QueryUnavailable";
import { EventPhotoManager } from "@/components/events/EventPhotoManager";
import { useEventPhotos } from "@/features/organizer/useEventPhotos";
import { useQueryView } from "@/lib/useQueryView";
import { AppText } from "@abonten/ui-native";
import { useTranslations } from "@abonten/ui-native/i18n";
import { Stack, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";

// The event's photos besides the flyer, for the organizer or a team member
// with events.manage (docs/architecture/event-photos.md).
export default function EventPhotosScreen() {
  const t = useTranslations("events");
  const tc = useTranslations("common");
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  const id = eventId ?? "";
  const q = useEventPhotos(id);
  const view = useQueryView(q);
  const ok = q.data && q.data.status === 200 ? q.data.data : null;
  const definiteFailure = q.data !== undefined && q.data.status !== 200;

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ title: t("eventPhotos.title") }} />
      {!definiteFailure && view.kind !== "content" && view.kind !== "empty" ? (
        <QueryUnavailable
          view={view}
          subject={t("eventPhotos.manageTitle")}
          onRetry={() => q.refetch()}
          loading={
            <View className="flex-1 items-center justify-center">
              <ActivityIndicator />
            </View>
          }
        />
      ) : !ok ? (
        <View className="flex-1 items-center justify-center gap-3 p-6">
          <AppText className="text-center text-muted-foreground">
            {q.data?.message ?? t("eventPhotos.couldNotLoad")}
          </AppText>
          <Pressable
            accessibilityRole="button"
            className="rounded-lg bg-primary px-4 py-2 active:opacity-90"
            onPress={() => q.refetch()}
          >
            <AppText className="font-semibold text-primary-foreground">
              {tc("retry")}
            </AppText>
          </Pressable>
        </View>
      ) : (
        <ScrollView contentContainerClassName="gap-4 p-4 pb-16">
          <EventPhotoManager eventId={id} photos={ok} />
        </ScrollView>
      )}
    </View>
  );
}
