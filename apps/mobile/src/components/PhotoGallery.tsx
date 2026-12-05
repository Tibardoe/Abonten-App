import { MediaViewer, type MediaViewerItem } from "@/components/MediaViewer";
import { buildCloudinaryUrl } from "@abonten/core/cloudinaryUrl";
import { AppText } from "@abonten/ui-native";
import { useTranslations } from "@abonten/ui-native/i18n";
import { Image } from "expo-image";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";

// A row of photos shown whole, each at its own shape and one height (an
// event's photos, a past edition's, a place's), that opens the shared
// full-screen MediaViewer (pinch-zoom, swipe, drag-to-dismiss). People's
// photos and the posters organizers add come in every shape; cropping them
// to small squares cut off their words. Takes Cloudinary id/version pairs
// already in display order.

export type GalleryPhoto = {
  id: string;
  public_id: string;
  version: string;
  /** A short tag on the photo ("Flyer", "Past edition"). */
  badge?: string | null;
  /** What the photo is, for screen readers. */
  label?: string;
};

/** The shape shown until a photo arrives: most are portrait posters. */
const DEFAULT_RATIO = 0.8;
const GAP = 10;

// Shapes already seen, so a photo shown again keeps its width at once.
const ratioCache = new Map<string, number>();

function clampRatio(ratio: number): number {
  return Math.min(2, Math.max(0.5, ratio));
}

export function PhotoGallery({
  photos,
  height = 200,
  inset = 16,
}: {
  photos: GalleryPhoto[] | null | undefined;
  /** The row's height; each photo takes its own width at it. */
  height?: number;
  /** The screen's side padding: the row runs to the screen's edges. */
  inset?: number;
}) {
  const t = useTranslations("common");

  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [ratios, setRatios] = useState<Record<string, number>>({});

  const list = photos ?? [];

  const items = useMemo<MediaViewerItem[]>(
    () =>
      list.map((p) => ({
        id: p.id,
        uri: buildCloudinaryUrl(p.public_id, p.version, { width: 1600 }),
        thumbUri: buildCloudinaryUrl(p.public_id, p.version, {
          width: height,
        }),
      })),
    [list, height],
  );

  if (list.length === 0) return null;

  const ratioOf = (photo: GalleryPhoto) =>
    ratios[photo.id] ?? ratioCache.get(photo.public_id) ?? DEFAULT_RATIO;
  const widths = list.map((photo) => Math.round(height * ratioOf(photo)));
  // Each photo's left edge, so a swipe settles on a photo, not between two.
  const offsets = widths.reduce<number[]>((acc, _, i) => {
    acc.push(i === 0 ? 0 : acc[i - 1] + widths[i - 1] + GAP);
    return acc;
  }, []);

  return (
    <View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToOffsets={offsets}
        style={{ marginHorizontal: -inset }}
        contentContainerStyle={{ gap: GAP, paddingHorizontal: inset }}
      >
        {list.map((photo, index) => (
          <Pressable
            key={photo.id}
            onPress={() => setOpenIndex(index)}
            accessibilityRole="button"
            accessibilityLabel={
              photo.label
                ? `${photo.label}. ${t("viewPhotoLarger")}`
                : t("viewPhotoLarger")
            }
            className="active:opacity-90"
          >
            <Image
              source={{
                uri: buildCloudinaryUrl(photo.public_id, photo.version, {
                  width: Math.round(height * 1.5),
                }),
              }}
              style={{
                width: widths[index],
                height,
                borderRadius: 16,
                backgroundColor: "rgba(127,127,127,0.12)",
              }}
              contentFit="cover"
              transition={150}
              onLoad={(e) => {
                const ratio = e.source.width / e.source.height;
                if (!Number.isFinite(ratio) || ratio <= 0) return;
                const next = clampRatio(ratio);
                ratioCache.set(photo.public_id, next);
                setRatios((current) =>
                  current[photo.id] === next
                    ? current
                    : { ...current, [photo.id]: next },
                );
              }}
            />
            {photo.badge ? (
              <View className="absolute bottom-2.5 left-2.5 rounded-full bg-black/60 px-2.5 py-1">
                <AppText
                  variant="caption"
                  className="text-[11px] font-semibold text-white"
                >
                  {photo.badge}
                </AppText>
              </View>
            ) : null}
          </Pressable>
        ))}
      </ScrollView>

      <MediaViewer
        items={items}
        index={openIndex ?? 0}
        open={openIndex !== null}
        onClose={() => setOpenIndex(null)}
      />
    </View>
  );
}
