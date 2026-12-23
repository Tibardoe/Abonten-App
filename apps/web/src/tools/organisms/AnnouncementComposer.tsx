"use client";

import { postAnnouncement } from "@/actions/tools/postAnnouncement";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/useToast";
import { useActingContext } from "@/teams/useActingContext";
import { buildCloudinaryUrl } from "@abonten/core/cloudinaryUrl";
import { formatDateTime } from "@abonten/core/i18n/format";
import { TOOL_LIMITS } from "@abonten/core/tools/rules";
import type { ShopPhoto } from "@abonten/types/shopType";
import type {
  AnnouncementLinkKind,
  AnnouncementsManage,
} from "@abonten/types/toolsType";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import { useId, useRef, useState } from "react";
import { IoClose, IoImageOutline } from "react-icons/io5";
import { useAnnouncementPhotoUpload } from "../hooks/useAnnouncementPhotoUpload";
import { useOwnListings } from "../hooks/useOwnListings";
import { toolKeys } from "../toolKeys";

const LINK_KINDS: readonly AnnouncementLinkKind[] = [
  "event",
  "place",
  "product",
];

/**
 * Writing an update to followers (docs/architecture/business-tools.md):
 * as the account or one of its places, up to 500 characters, an
 * optional photo and an optional link to one of the account's own events,
 * places or shop items. Followers are told in Notifications (and by push,
 * at most once a day across every account they follow); it shows under
 * Updates on the page for 30 days. A few a week are allowed; the service
 * counts them, and words any refusal.
 */
export default function AnnouncementComposer({
  manage,
  withProducts,
}: {
  manage: AnnouncementsManage;
  /** The account has a shop whose items an update may point at. */
  withProducts: boolean;
}) {
  const t = useTranslations("tools");
  const locale = useLocale();
  const toast = useToast();
  const qc = useQueryClient();
  const acting = useActingContext();
  const ids = { body: useId(), as: useId(), link: useId() };
  const fileInput = useRef<HTMLInputElement>(null);
  const photoUpload = useAnnouncementPhotoUpload();
  const own = useOwnListings({ products: withProducts });

  const [placeId, setPlaceId] = useState("");
  const [body, setBody] = useState("");
  const [photo, setPhoto] = useState<ShopPhoto | null>(null);
  const [link, setLink] = useState("");

  const { freePerWeek } = manage.program;
  const left = Math.max(0, freePerWeek - manage.usedThisWeek);
  const trimmed = body.trim();
  const tooLong = body.length > TOOL_LIMITS.announcementMax;

  const post = useMutation({
    mutationFn: async () => {
      const [kind, id] = link ? link.split(":") : [];
      return postAnnouncement({
        placeId: placeId || null,
        body: trimmed,
        photo,
        link: kind && id ? { kind: kind as AnnouncementLinkKind, id } : null,
      });
    },
    onSuccess: (res) => {
      if (res.status === 200) {
        qc.setQueryData(toolKeys.announcements(), res);
        void qc.invalidateQueries({ queryKey: toolKeys.overview() });
        setBody("");
        setPhoto(null);
        setLink("");
        toast.success(t("composer.posted"));
      } else {
        toast.error(res.message ?? t("composer.couldNotPost"));
      }
    },
    onError: () => toast.error(t("composer.couldNotPost")),
  });

  const choices: Record<AnnouncementLinkKind, { id: string; title: string }[]> =
    {
      event: own.events,
      place: own.places,
      product: own.products,
    };
  const team = acting.current;

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    const uploaded = await photoUpload.upload(file);
    if (uploaded) setPhoto(uploaded);
  };

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card p-4 text-card-foreground md:p-5">
      <div className="space-y-1">
        <h2 className="font-semibold">{t("composer.title")}</h2>
        <p className="text-sm text-muted-foreground">
          {t("composer.followersReach", { count: manage.followers })}
        </p>
      </div>

      {manage.places.length > 0 ? (
        <div className="space-y-2">
          <Label htmlFor={ids.as}>{t("composer.postAs")}</Label>
          <Select
            id={ids.as}
            value={placeId}
            onChange={(e) => setPlaceId(e.target.value)}
          >
            <option value="">
              {team ? (team.name ?? team.username) : t("composer.asYou")}
            </option>
            {manage.places.map((place) => (
              <option key={place.id} value={place.id}>
                {place.name}
              </option>
            ))}
          </Select>
        </div>
      ) : null}

      <div className="space-y-2">
        <Label htmlFor={ids.body}>{t("composer.bodyLabel")}</Label>
        <Textarea
          id={ids.body}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={t("composer.bodyPlaceholder")}
          rows={4}
          aria-invalid={tooLong || undefined}
          aria-describedby={`${ids.body}-count`}
        />
        <p
          id={`${ids.body}-count`}
          className={`text-right text-xs tabular-nums ${tooLong ? "text-destructive" : "text-muted-foreground"}`}
        >
          {t("composer.counter", {
            used: body.length,
            max: TOOL_LIMITS.announcementMax,
          })}
        </p>
      </div>

      <div className="space-y-2">
        {photo ? (
          <div className="relative aspect-[4/3] w-full max-w-xs overflow-hidden rounded-lg bg-muted">
            <Image
              src={buildCloudinaryUrl(photo.publicId, photo.version ?? null, {
                width: 640,
              })}
              alt={t("composer.photoPreviewAlt")}
              fill
              sizes="320px"
              className="object-cover"
            />
            <button
              type="button"
              onClick={() => setPhoto(null)}
              aria-label={t("composer.removePhoto")}
              className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-background/90 shadow"
            >
              <IoClose aria-hidden />
            </button>
          </div>
        ) : (
          <>
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              className="sr-only"
              tabIndex={-1}
              onChange={(e) => {
                void onFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={photoUpload.isUploading}
              onClick={() => fileInput.current?.click()}
            >
              <IoImageOutline aria-hidden />
              {photoUpload.isUploading
                ? t("composer.photoUploading", {
                    percent: photoUpload.progress ?? 0,
                  })
                : t("composer.addPhoto")}
            </Button>
          </>
        )}
        {photoUpload.error ? (
          <p className="text-sm text-destructive">{photoUpload.error}</p>
        ) : null}
      </div>

      <div className="space-y-2">
        <Label htmlFor={ids.link}>{t("composer.linkLabel")}</Label>
        <Select
          id={ids.link}
          value={link}
          onChange={(e) => setLink(e.target.value)}
          disabled={own.isPending}
        >
          <option value="">{t("composer.noLink")}</option>
          {LINK_KINDS.map((kind) =>
            choices[kind].length > 0 ? (
              <optgroup key={kind} label={t(`composer.linkGroup.${kind}`)}>
                {choices[kind].map((item) => (
                  <option key={item.id} value={`${kind}:${item.id}`}>
                    {item.title}
                  </option>
                ))}
              </optgroup>
            ) : null,
          )}
        </Select>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <div className="text-sm text-muted-foreground">
          <p>{t("composer.allowanceLeft", { count: left })}</p>
          {left === 0 && manage.nextFreeAt ? (
            <p>
              {t("composer.nextFreeAt", {
                when: formatDateTime(manage.nextFreeAt, locale),
              })}
            </p>
          ) : null}
        </div>
        <Button
          type="button"
          disabled={
            !trimmed ||
            tooLong ||
            left === 0 ||
            photoUpload.isUploading ||
            post.isPending
          }
          onClick={() => post.mutate()}
        >
          {post.isPending ? t("composer.posting") : t("composer.post")}
        </Button>
      </div>
    </section>
  );
}
