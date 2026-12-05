import { type GalleryPhoto, PhotoGallery } from "@/components/PhotoGallery";
import { EventSpotlightStrip } from "@/components/content/EventSpotlightStrip";
import { supabase } from "@/lib/supabase";
import { getFormattedEventDate } from "@abonten/core/dateFormatter";
import {
  type EditionSummary,
  type PreviousEdition,
  readEditionLinks,
} from "@abonten/core/eventEditions";
import { formatRating } from "@abonten/core/i18n/format";
import { AppText, Icon, SectionTitle } from "@abonten/ui-native";
import { useLocale, useTranslations } from "@abonten/ui-native/i18n";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { Pressable, View } from "react-native";

// "Last time" and "This event is back" on the event screen
// (docs/architecture/event-videos-and-last-time.md): event_edition_links is
// read as the person (its rows go through their own read rules). A failed
// read hides both; nothing else on the screen depends on them.

export function useEventEditions(eventId: string | undefined) {
  return useQuery({
    queryKey: ["mobile", "event-editions", eventId],
    enabled: !!eventId,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("event_edition_links", {
        p_event_id: eventId as string,
      });
      if (error) throw error;
      return readEditionLinks(data);
    },
  });
}

function editionDate(e: EditionSummary, locale: string): string | null {
  return e.firstStart
    ? getFormattedEventDate(
        e.firstStart,
        e.firstStart,
        null,
        e.timezone,
        locale,
      ).date
    : null;
}

/** On a past event: the organizer listed it again. */
export function NextEditionBanner({ next }: { next: EditionSummary }) {
  const t = useTranslations("events");
  const { locale } = useLocale();
  const router = useRouter();
  const date = editionDate(next, locale);
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => router.push(`/(app)/event/${next.id}`)}
      className="flex-row items-center gap-3 rounded-xl border border-primary/40 bg-primary/10 p-3 active:opacity-80"
    >
      <View className="flex-1 gap-0.5">
        <AppText variant="bodyStrong">{t("nextEdition.title")}</AppText>
        <AppText variant="meta">
          {date
            ? t("nextEdition.withDate", { title: next.title, date })
            : next.title}
        </AppText>
      </View>
      <Icon name="chevron-forward" size={18} tone="primary" />
    </Pressable>
  );
}

/** The previous edition: date, rating, photos, videos, a link to it. */
export function LastTimeSection({ previous }: { previous: PreviousEdition }) {
  const t = useTranslations("events");
  const { locale } = useLocale();
  const router = useRouter();
  const date = editionDate(previous, locale);
  const alt = t("lastTime.photoAlt", { title: previous.title });
  const photos: GalleryPhoto[] = previous.photos.map((p) => ({
    id: p.publicId,
    public_id: p.publicId,
    version: p.version,
    label: alt,
  }));
  return (
    <View className="gap-3">
      <SectionTitle>{t("lastTime.title")}</SectionTitle>
      <Pressable
        accessibilityRole="link"
        onPress={() => router.push(`/(app)/event/${previous.id}`)}
        className="gap-0.5 active:opacity-80"
      >
        <AppText variant="bodyStrong" tone="brand">
          {previous.title}
        </AppText>
        <AppText variant="meta">
          {[
            date,
            previous.totalRatings > 0
              ? t("lastTime.rating", {
                  rating: formatRating(previous.averageRating, locale),
                  count: previous.totalRatings,
                })
              : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </AppText>
      </Pressable>
      {photos.length > 0 ? <PhotoGallery photos={photos} height={160} /> : null}
      <EventSpotlightStrip
        eventId={previous.id}
        title={t("lastTime.videos")}
        inset={false}
      />
    </View>
  );
}
