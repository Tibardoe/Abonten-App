import { MediaViewer, type MediaViewerItem } from "@/components/MediaViewer";
import type { GalleryPhoto } from "@/components/PhotoGallery";
import { buildCloudinaryUrl } from "@abonten/core/cloudinaryUrl";
import { AppText, Icon } from "@abonten/ui-native";
import { useTranslations } from "@abonten/ui-native/i18n";
import { Image } from "expo-image";
import { useMemo, useState } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

// The top of the event screen: the flyer, whole, on a blurred copy of
// itself (each event takes its flyer's colours), then the title, when,
// where, the price and who's going. Nearly every flyer is a tall poster;
// the old header cropped it to a strip and cut off its words. A tap on the
// flyer opens it full screen, to read the small print, followed by the
// event's photos; "N photos" opens the photos. The website's
// EventPosterStage is the same design.

const DEFAULT_RATIO = 0.8;
const MAX_FLYER_HEIGHT = 400;
const INK = "#0b1116";

// Flyer shapes already seen, so the stage keeps its size on a revisit.
const ratioCache = new Map<string, number>();

export function EventPosterStage({
  title,
  category,
  when,
  where,
  priceLabel,
  goingLabel,
  soldOutLabel,
  flyer,
  flyerPlaceholder,
  photos,
}: {
  title: string;
  category: string | null;
  when: string;
  where: string | null;
  priceLabel: string;
  goingLabel: string | null;
  soldOutLabel: string | null;
  flyer: { publicId: string; version: string; label: string } | null;
  /** The card-size flyer, usually already on disk: shown while the large one loads, and offline. */
  flyerPlaceholder: string | null;
  /** The event's photos (not the flyer), in order. */
  photos: GalleryPhoto[];
}) {
  const t = useTranslations("events");
  const tc = useTranslations("common");
  const { width: screenWidth } = useWindowDimensions();
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [loadedRatio, setLoadedRatio] = useState<number | null>(null);

  const ratio =
    loadedRatio ??
    (flyer ? ratioCache.get(flyer.publicId) : undefined) ??
    DEFAULT_RATIO;
  const maxWidth = Math.min(screenWidth * 0.72, 320);
  const flyerHeight = Math.min(maxWidth / ratio, MAX_FLYER_HEIGHT);
  const flyerWidth = Math.round(flyerHeight * ratio);

  const viewerItems = useMemo<MediaViewerItem[]>(
    () => [
      ...(flyer
        ? [
            {
              id: `flyer-${flyer.publicId}`,
              uri: buildCloudinaryUrl(flyer.publicId, flyer.version, {
                width: 1600,
              }),
              thumbUri: flyerPlaceholder ?? undefined,
            },
          ]
        : []),
      ...photos.map((p) => ({
        id: p.id,
        uri: buildCloudinaryUrl(p.public_id, p.version, { width: 1600 }),
        thumbUri: buildCloudinaryUrl(p.public_id, p.version, { width: 200 }),
      })),
    ],
    [flyer, flyerPlaceholder, photos],
  );
  const firstPhoto = flyer ? 1 : 0;

  return (
    <View className="overflow-hidden bg-[#0b1116]">
      {flyer ? (
        <Image
          source={{
            uri: buildCloudinaryUrl(flyer.publicId, flyer.version, {
              width: 120,
              blur: true,
            }),
          }}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            transform: [{ scale: 1.25 }],
          }}
          contentFit="cover"
          accessible={false}
        />
      ) : null}
      <Svg
        style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
        width="100%"
        height="100%"
        pointerEvents="none"
      >
        <Defs>
          <LinearGradient id="poster-stage" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={INK} stopOpacity="0.35" />
            <Stop offset="0.5" stopColor={INK} stopOpacity="0.5" />
            <Stop offset="1" stopColor={INK} stopOpacity="0.8" />
          </LinearGradient>
        </Defs>
        <Rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="url(#poster-stage)"
        />
      </Svg>

      <View className="items-center px-5 pb-6 pt-6">
        <View
          style={{
            borderRadius: 16,
            shadowColor: "#000",
            shadowOpacity: 0.45,
            shadowRadius: 24,
            shadowOffset: { width: 0, height: 16 },
            elevation: 14,
          }}
        >
          {flyer ? (
            <Pressable
              onPress={() => setOpenIndex(0)}
              accessibilityRole="imagebutton"
              accessibilityLabel={`${flyer.label}. ${tc("viewPhotoLarger")}`}
              className="active:opacity-90"
            >
              <Image
                source={{
                  uri: buildCloudinaryUrl(flyer.publicId, flyer.version, {
                    width: 360,
                  }),
                }}
                placeholder={
                  flyerPlaceholder ? { uri: flyerPlaceholder } : undefined
                }
                placeholderContentFit="cover"
                style={{
                  width: flyerWidth,
                  height: Math.round(flyerHeight),
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: "rgba(255,255,255,0.15)",
                }}
                contentFit="cover"
                transition={150}
                onLoad={(e) => {
                  const r = e.source.width / e.source.height;
                  if (!Number.isFinite(r) || r <= 0) return;
                  const next = Math.min(2, Math.max(0.45, r));
                  ratioCache.set(flyer.publicId, next);
                  setLoadedRatio(next);
                }}
              />
            </Pressable>
          ) : (
            <View
              style={{ width: flyerWidth, height: flyerHeight }}
              className="items-center justify-center rounded-2xl bg-white/10"
            >
              <Icon
                name="image-outline"
                size={28}
                color="rgba(255,255,255,0.6)"
              />
            </View>
          )}
          {photos.length > 0 ? (
            <Pressable
              onPress={() => setOpenIndex(firstPhoto)}
              accessibilityRole="button"
              className="absolute bottom-3 right-3 flex-row items-center gap-1.5 rounded-full bg-black/65 px-3 py-1.5 active:opacity-80"
            >
              <Icon name="images-outline" size={13} color="#fff" />
              <AppText className="text-[12px] font-semibold text-white">
                {t("eventPhotos.count", { count: photos.length })}
              </AppText>
            </Pressable>
          ) : null}
        </View>

        <View className="mt-6 w-full gap-3">
          {category ? (
            <AppText className="text-[11px] font-semibold uppercase tracking-widest text-white/70">
              {category}
            </AppText>
          ) : null}
          <AppText
            className="text-[26px] font-bold leading-[32px] text-white"
            numberOfLines={3}
          >
            {title}
          </AppText>
          <View className="gap-1.5">
            <View className="flex-row items-start gap-2">
              <Icon
                name="calendar-outline"
                size={16}
                color="rgba(255,255,255,0.7)"
              />
              <AppText className="flex-1 text-[15px] text-white/90">
                {when}
              </AppText>
            </View>
            {where ? (
              <View className="flex-row items-start gap-2">
                <Icon
                  name="location-outline"
                  size={16}
                  color="rgba(255,255,255,0.7)"
                />
                <AppText
                  className="flex-1 text-[15px] text-white/90"
                  numberOfLines={2}
                >
                  {where}
                </AppText>
              </View>
            ) : null}
          </View>
          <View className="flex-row flex-wrap items-center gap-2 pt-1">
            <View className="flex-row items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5">
              <Icon name="pricetag" size={13} color="#fff" />
              <AppText className="text-[13px] font-semibold text-white">
                {priceLabel}
              </AppText>
            </View>
            {goingLabel ? (
              <View className="flex-row items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5">
                <Icon name="people" size={13} color="#fff" />
                <AppText className="text-[13px] font-semibold text-white">
                  {goingLabel}
                </AppText>
              </View>
            ) : null}
            {soldOutLabel ? (
              <View className="rounded-full bg-destructive px-3 py-1.5">
                <AppText className="text-[13px] font-bold text-white">
                  {soldOutLabel}
                </AppText>
              </View>
            ) : null}
          </View>
        </View>
      </View>

      <MediaViewer
        items={viewerItems}
        index={openIndex ?? 0}
        open={openIndex !== null}
        onClose={() => setOpenIndex(null)}
      />
    </View>
  );
}
