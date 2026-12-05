import { useEventSpotlights } from "@/features/content/useContent";
import { useContentProgram } from "@/features/content/useContentProgram";
import { formatCount } from "@abonten/core/i18n/format";
import { AppText, Icon } from "@abonten/ui-native";
import { useLocale, useTranslations } from "@abonten/ui-native/i18n";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { Pressable, ScrollView, View } from "react-native";

// The Spotlights linked to one event (docs/architecture/
// event-videos-and-last-time.md): the event screen's Videos row and the
// previous edition's videos inside "Last time". Hidden while Spotlight is
// off for this person, while it loads and when there are none.
export function EventSpotlightStrip({
  eventId,
  title,
  inset = true,
}: {
  eventId: string | undefined;
  title: string;
  /** Pad the row to the screen edge (false inside a padded section). */
  inset?: boolean;
}) {
  const { locale } = useLocale();
  const t = useTranslations("spotlight");
  const router = useRouter();
  const { program } = useContentProgram();
  const q = useEventSpotlights(eventId, program.spotlight);
  const posts = q.data ?? [];

  if (!program.spotlight || posts.length === 0) return null;

  return (
    <View className="gap-2">
      <AppText variant="sectionHeading" className={inset ? "px-4" : undefined}>
        {title}
      </AppText>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerClassName={inset ? "gap-2 px-4" : "gap-2"}
      >
        {posts.map((post) => {
          const m = post.media[0];
          const thumb =
            m?.type === "video"
              ? (m.thumbnailUrl ?? m.posterUrl)
              : (m?.thumbnailUrl ?? m?.mediaUrl);
          return (
            <Pressable
              key={post.id}
              onPress={() => router.push(`/(app)/spotlight/${post.id}`)}
              accessibilityRole="button"
              accessibilityLabel={post.caption?.slice(0, 80) || t("spotlight")}
              className="h-44 w-28 overflow-hidden rounded-xl bg-muted"
            >
              {thumb ? (
                <Image
                  source={{ uri: thumb }}
                  style={{ flex: 1 }}
                  contentFit="cover"
                />
              ) : null}
              <View
                style={{ position: "absolute", left: 6, bottom: 6 }}
                className="flex-row items-center gap-0.5"
              >
                <Icon name="play" size={12} color="#fff" />
                <AppText className="text-[11px] font-semibold text-white">
                  {formatCount(post.counts.views, locale)}
                </AppText>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
