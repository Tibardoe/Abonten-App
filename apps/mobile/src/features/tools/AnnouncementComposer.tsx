import { UploadProgress } from "@/components/UploadProgress";
import { useActingTeams } from "@/features/teams/useTeams";
import { useUploadProgress } from "@/features/uploads/useUploadProgress";
import { uploadToCloudinary } from "@/lib/cloudinaryUpload";
import { formatDateTime } from "@abonten/core/i18n/format";
import { TOOL_LIMITS } from "@abonten/core/tools/rules";
import type { ShopPhoto } from "@abonten/types/shopType";
import type { AnnouncementsManage } from "@abonten/types/toolsType";
import {
  AppText,
  Button,
  Card,
  Chip,
  Icon,
  Input,
  hapticSuccess,
  useToast,
} from "@abonten/ui-native";
import { useLocale, useTranslations } from "@abonten/ui-native/i18n";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { AnnouncementPhoto } from "./AnnouncementCard";
import { LinkPickerSheet, type PickedLink } from "./LinkPickerSheet";
import { usePostAnnouncement } from "./useTools";

// Writing an update to followers (docs/architecture/business-tools.md):
// up to 500 characters, an optional photo (uploaded straight to the
// account's announcement_photos folder with a server signature) and an
// optional link to one of the account's own events, places or items. It
// can be posted as the account or as one of its places; followers are told
// in Notifications and by a push (at most one a day each), and it shows on
// the page under Updates. The free allowance (BT10) is counted by the
// server; the screen only says where it stands.

async function pickPhoto(): Promise<string | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) return null;
  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsMultipleSelection: false,
    quality: 0.8,
  });
  if (picked.canceled || !picked.assets?.[0]) return null;
  return picked.assets[0].uri;
}

export function AnnouncementComposer({
  manage,
  showItems,
}: {
  manage: AnnouncementsManage;
  /** The Shop is on for the account: its items can be linked. */
  showItems: boolean;
}) {
  const t = useTranslations("toolsApp");
  const { locale } = useLocale();
  const toast = useToast();
  const { current } = useActingTeams();
  const post = usePostAnnouncement();
  const progress = useUploadProgress();

  const [placeId, setPlaceId] = useState<string | null>(null);
  const [body, setBody] = useState("");
  const [photo, setPhoto] = useState<ShopPhoto | null>(null);
  const [uploading, setUploading] = useState(false);
  const [link, setLink] = useState<PickedLink | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const left = Math.max(0, manage.program.freePerWeek - manage.usedThisWeek);
  const length = body.trim().length;
  const tooLong = body.length > TOOL_LIMITS.announcementMax;
  const canPost =
    length > 0 && !tooLong && !uploading && !post.isPending && left > 0;

  async function addPhoto() {
    const uri = await pickPhoto();
    if (!uri) return;
    setUploading(true);
    progress.start();
    try {
      const up = await uploadToCloudinary(uri, "announcement_photo", {
        onProgress: progress.onProgress,
      });
      setPhoto({ publicId: up.publicId, version: String(up.version) });
    } catch {
      toast.error(t("composer.photoFailed"), {
        description: t("checkConnection"),
      });
    } finally {
      progress.reset();
      setUploading(false);
    }
  }

  function confirmRemovePhoto() {
    Alert.alert(t("composer.removePhotoTitle"), undefined, [
      { text: t("notNow"), style: "cancel" },
      {
        text: t("composer.removePhoto"),
        style: "destructive",
        onPress: () => setPhoto(null),
      },
    ]);
  }

  async function onPost() {
    if (!canPost) return;
    setError(null);
    try {
      const res = await post.mutateAsync({
        placeId,
        body: body.trim(),
        photo,
        link: link ? { kind: link.kind, id: link.id } : null,
      });
      if (res.status !== 200) {
        setError(res.message ?? t("composer.couldNotPost"));
        return;
      }
      hapticSuccess();
      toast.success(t("composer.posted"), {
        description:
          manage.followers > 0
            ? t("composer.postedBody", { count: manage.followers })
            : t("composer.postedNoFollowers"),
      });
      setBody("");
      setPhoto(null);
      setLink(null);
    } catch {
      setError(t("checkConnection"));
    }
  }

  return (
    <Card className="gap-4">
      <View className="gap-1">
        <AppText variant="cardTitle">{t("composer.title")}</AppText>
        <AppText variant="meta">
          {t("composer.followers", { count: manage.followers })}
        </AppText>
      </View>

      <View className="gap-1 rounded-xl bg-muted px-3 py-2">
        <AppText variant="small">
          {t("composer.allowance", {
            left,
            total: manage.program.freePerWeek,
          })}
        </AppText>
        {left === 0 && manage.nextFreeAt ? (
          <AppText variant="caption">
            {t("composer.nextFree", {
              date: formatDateTime(manage.nextFreeAt, locale),
            })}
          </AppText>
        ) : null}
      </View>

      {manage.places.length > 0 ? (
        <View className="gap-2">
          <AppText variant="label">{t("composer.postAs")}</AppText>
          <View className="flex-row flex-wrap gap-2">
            <Chip
              label={current?.name || t("composer.asYourProfile")}
              selected={placeId === null}
              onPress={() => setPlaceId(null)}
            />
            {manage.places.map((p) => (
              <Chip
                key={p.id}
                label={p.name}
                selected={placeId === p.id}
                onPress={() => setPlaceId(p.id)}
              />
            ))}
          </View>
        </View>
      ) : null}

      <View className="gap-1">
        <Input
          value={body}
          onChangeText={setBody}
          placeholder={t("composer.placeholder")}
          accessibilityLabel={t("composer.bodyLabel")}
          multiline
          maxLength={TOOL_LIMITS.announcementMax}
          invalid={tooLong}
          style={{ minHeight: 110, textAlignVertical: "top" }}
        />
        <AppText
          variant="caption"
          tone={tooLong ? "error" : "muted"}
          className="self-end"
        >
          {t("composer.counter", {
            count: body.length,
            max: TOOL_LIMITS.announcementMax,
          })}
        </AppText>
      </View>

      {photo ? (
        <View className="gap-2">
          <AnnouncementPhoto photo={photo} width={360} />
          <Button
            title={t("composer.removePhoto")}
            variant="ghost"
            leftIcon="trash-outline"
            onPress={confirmRemovePhoto}
          />
        </View>
      ) : (
        <Button
          title={t("composer.addPhoto")}
          variant="outline"
          leftIcon="image-outline"
          loading={uploading}
          disabled={uploading}
          onPress={() => void addPhoto()}
        />
      )}
      <UploadProgress state={progress} what={t("composer.photoWhat")} />

      <Pressable
        accessibilityRole="button"
        onPress={() => setLinkOpen(true)}
        className="flex-row items-center gap-3 rounded-xl border border-border px-4 py-3 active:opacity-80"
      >
        <Icon name="link-outline" size={18} tone="muted" />
        <View className="flex-1">
          <AppText variant="body" numberOfLines={1}>
            {link ? link.title : t("composer.addLink")}
          </AppText>
          <AppText variant="caption">
            {link ? t("composer.changeLink") : t("composer.addLinkHint")}
          </AppText>
        </View>
        <Icon name="chevron-forward" size={18} tone="muted" />
      </Pressable>

      {error ? (
        <View className="rounded-lg border border-destructive/40 bg-destructive/10 p-3">
          <AppText className="text-sm text-destructive">{error}</AppText>
        </View>
      ) : null}

      <Button
        title={t("composer.post")}
        loading={post.isPending}
        loadingTitle={t("composer.posting")}
        disabled={!canPost}
        fullWidth
        onPress={() => void onPost()}
      />

      <LinkPickerSheet
        open={linkOpen}
        onClose={() => setLinkOpen(false)}
        selected={link}
        showItems={showItems}
        onPick={(picked) => {
          setLink(picked);
          setLinkOpen(false);
        }}
      />
    </Card>
  );
}
