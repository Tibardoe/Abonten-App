import { UploadProgress } from "@/components/UploadProgress";
import {
  uploadEventPhoto,
  useSaveEventPhotos,
} from "@/features/organizer/useEventPhotos";
import { useUploadProgress } from "@/features/uploads/useUploadProgress";
import type { EventPhotoItem, EventPhotoKind } from "@abonten/api-client";
import { buildCloudinaryUrl } from "@abonten/core/cloudinaryUrl";
import { MAX_EVENT_PHOTOS } from "@abonten/core/eventPhotos";
import {
  AppText,
  Button,
  EmptyState,
  Icon,
  useToast,
} from "@abonten/ui-native";
import { useTranslations } from "@abonten/ui-native/i18n";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useEffect, useState } from "react";
import { Alert, Pressable, View } from "react-native";

// The event's photos besides the flyer (docs/architecture/event-photos.md):
// add (multi-pick → Cloudinary → save the list), say what each shows, move
// (◀ ▶) and remove. Every change saves the whole list; the server checks
// who is asking and that new photos come from this account's uploads.

export function EventPhotoManager({
  eventId,
  photos,
}: {
  eventId: string;
  photos: EventPhotoItem[];
}) {
  const t = useTranslations("events");
  const tc = useTranslations("common");
  const toast = useToast();
  const save = useSaveEventPhotos(eventId);
  const progress = useUploadProgress();

  const [order, setOrder] = useState<EventPhotoItem[]>(photos);
  useEffect(() => {
    setOrder(photos);
  }, [photos]);
  const [newKind, setNewKind] = useState<EventPhotoKind>("event");
  const [rights, setRights] = useState(false);
  const [uploading, setUploading] = useState(false);

  const busy = save.isPending || uploading;
  const room = MAX_EVENT_PHOTOS - order.length;

  async function commit(next: EventPhotoItem[], rightsConfirmed = false) {
    const before = order;
    setOrder(next);
    try {
      const res = await save.mutateAsync({ photos: next, rightsConfirmed });
      if (res.status === 200 && res.data) {
        setOrder(res.data);
        return true;
      }
      setOrder(before);
      toast.error(res.message ?? t("eventPhotos.couldNotSave"));
    } catch {
      setOrder(before);
      toast.error(t("eventPhotos.couldNotSave"), {
        description: tc("checkYourConnectionAndTryAgain"),
      });
    }
    return false;
  }

  async function pickAndAdd() {
    if (!rights) {
      toast.error(t("eventPhotos.confirmRights"));
      return;
    }
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsMultipleSelection: true,
      selectionLimit: room,
      quality: 0.8,
    });
    if (picked.canceled || !picked.assets?.length) return;
    const assets = picked.assets.slice(0, room);
    if (picked.assets.length > room) {
      toast.error(t("eventPhotos.onlyRoomFor", { count: room }));
    }

    const added: EventPhotoItem[] = [];
    setUploading(true);
    progress.start();
    try {
      for (const [i, asset] of assets.entries()) {
        try {
          added.push(
            await uploadEventPhoto(asset.uri, newKind, (f) =>
              progress.onProgress((i + f) / assets.length),
            ),
          );
        } catch {
          toast.error(t("eventPhotos.oneDidNotUpload"), {
            description: tc("checkYourConnectionAndTryAgain"),
          });
        }
      }
    } finally {
      progress.reset();
      setUploading(false);
    }
    if (added.length === 0) return;
    if (await commit([...order, ...added], true)) {
      toast.success(t("eventPhotos.saved"));
    }
  }

  function move(index: number, by: -1 | 1) {
    const target = index + by;
    if (target < 0 || target >= order.length) return;
    const next = [...order];
    [next[index], next[target]] = [next[target], next[index]];
    void commit(next);
  }

  function setKind(index: number, kind: EventPhotoKind) {
    if (order[index]?.kind === kind) return;
    void commit(order.map((p, i) => (i === index ? { ...p, kind } : p)));
  }

  function confirmRemove(index: number) {
    Alert.alert(
      t("eventPhotos.removeConfirmTitle"),
      t("eventPhotos.removeConfirmBody"),
      [
        { text: tc("cancel"), style: "cancel" },
        {
          text: t("eventPhotos.remove"),
          style: "destructive",
          onPress: () => void commit(order.filter((_, i) => i !== index)),
        },
      ],
    );
  }

  const KindChips = ({
    value,
    onChange,
  }: {
    value: EventPhotoKind;
    onChange: (kind: EventPhotoKind) => void;
  }) => (
    <View
      className="flex-row flex-wrap gap-1.5"
      accessibilityLabel={t("eventPhotos.kindLabel")}
    >
      {(["event", "past_edition"] as const).map((kind) => {
        const selected = value === kind;
        return (
          <Pressable
            key={kind}
            accessibilityRole="radio"
            accessibilityState={{ selected, disabled: busy }}
            disabled={busy}
            onPress={() => onChange(kind)}
            className={`rounded-full border px-2.5 py-1 ${
              selected ? "border-primary bg-primary" : "border-border"
            }`}
          >
            <AppText
              variant="caption"
              className={selected ? "text-primary-foreground" : undefined}
            >
              {kind === "event"
                ? t("eventPhotos.kindEvent")
                : t("eventPhotos.kindPastEdition")}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <View className="gap-4">
      <View className="gap-1">
        <AppText variant="sectionTitle">{t("eventPhotos.manageTitle")}</AppText>
        <AppText variant="body" tone="muted">
          {t("eventPhotos.manageIntro", { max: MAX_EVENT_PHOTOS })}
        </AppText>
      </View>

      {room > 0 ? (
        <View className="gap-3 rounded-xl border border-dashed border-border p-3">
          <AppText variant="caption">{t("eventPhotos.newPhotosAre")}</AppText>
          <KindChips value={newKind} onChange={setNewKind} />
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: rights }}
            onPress={() => setRights((v) => !v)}
            className="flex-row items-start gap-2"
          >
            <Icon
              name={rights ? "checkbox" : "square-outline"}
              size={20}
              tone={rights ? "primary" : "muted"}
            />
            <AppText variant="body" className="flex-1">
              {t("eventPhotos.rights")}
            </AppText>
          </Pressable>
          <Button
            title={t("eventPhotos.add")}
            variant="outline"
            loading={uploading}
            disabled={busy || !rights}
            onPress={pickAndAdd}
          />
          <UploadProgress state={progress} />
          <AppText variant="caption" tone="muted">
            {t("eventPhotos.remaining", { count: room })}
          </AppText>
        </View>
      ) : (
        <AppText variant="body" tone="muted">
          {t("eventPhotos.full")}
        </AppText>
      )}

      {order.length === 0 ? (
        <EmptyState icon="images-outline" title={t("eventPhotos.none")} />
      ) : (
        <View className="flex-row flex-wrap gap-3">
          {order.map((photo, index) => (
            <View key={photo.publicId} className="w-[47%] gap-1.5">
              <Image
                source={{
                  uri: buildCloudinaryUrl(photo.publicId, photo.version, {
                    width: 400,
                    height: 400,
                  }),
                }}
                style={{ width: "100%", aspectRatio: 1, borderRadius: 10 }}
                contentFit="cover"
                transition={150}
              />
              <KindChips
                value={photo.kind}
                onChange={(kind) => setKind(index, kind)}
              />
              <View className="flex-row items-center justify-between">
                <View className="flex-row">
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("eventPhotos.moveEarlier")}
                    onPress={() => move(index, -1)}
                    disabled={index === 0 || busy}
                    className="p-1 active:opacity-60 disabled:opacity-30"
                  >
                    <Icon name="arrow-back" size={18} tone="muted" />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("eventPhotos.moveLater")}
                    onPress={() => move(index, 1)}
                    disabled={index === order.length - 1 || busy}
                    className="p-1 active:opacity-60 disabled:opacity-30"
                  >
                    <Icon name="arrow-forward" size={18} tone="muted" />
                  </Pressable>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("eventPhotos.remove")}
                  onPress={() => confirmRemove(index)}
                  disabled={busy}
                  className="p-1 active:opacity-60 disabled:opacity-30"
                >
                  <Icon name="trash-outline" size={18} tone="destructive" />
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}
