"use client";

import { Badge, Button, Card } from "@/components/ui";
import { moderateEventPhoto } from "@/server/actions/moderation";
import { buildCloudinaryUrl } from "@abonten/core/cloudinaryUrl";
import type {
  AdminPermissionKey,
  EventPhotoAdminItem,
} from "@abonten/types/adminTypes";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

// The event's photos besides the flyer (docs/architecture/event-photos.md):
// staff hide, remove or restore one without touching the listing.
export function EventPhotosAdmin({
  eventId,
  photos,
  permissions,
}: {
  eventId: string;
  photos: EventPhotoAdminItem[];
  permissions: AdminPermissionKey[];
}) {
  if (photos.length === 0) return null;
  return (
    <Card className="p-4">
      <h3 className="mb-1 text-sm font-semibold">
        Photos besides the flyer ({photos.length})
      </h3>
      <p className="mb-3 text-xs text-muted-foreground">
        Shown on the event page only. Hide or remove a photo that breaks the
        rules; the rest of the listing stays as it is.
      </p>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {photos.map((p) => (
          <PhotoTile
            key={p.id}
            eventId={eventId}
            photo={p}
            permissions={permissions}
          />
        ))}
      </ul>
    </Card>
  );
}

function PhotoTile({
  eventId,
  photo,
  permissions,
}: {
  eventId: string;
  photo: EventPhotoAdminItem;
  permissions: AdminPermissionKey[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const can = (p: AdminPermissionKey) => permissions.includes(p);
  const isDown = photo.moderationState !== "visible";

  function run(action: "hide" | "remove" | "restore") {
    setErr(null);
    start(async () => {
      try {
        const res = await moderateEventPhoto({
          eventId,
          photoId: photo.id,
          action,
          reason: reason.trim(),
        });
        if (res.status === 200) {
          setOpen(false);
          setReason("");
          router.refresh();
        } else {
          setErr(res.message ?? "Action failed.");
        }
      } catch (e) {
        setErr(e instanceof Error ? e.message : "Action failed.");
      }
    });
  }

  return (
    <li className="space-y-1.5">
      <a
        href={buildCloudinaryUrl(photo.publicId, photo.version, {
          width: 1600,
        })}
        target="_blank"
        rel="noreferrer"
      >
        <img
          src={buildCloudinaryUrl(photo.publicId, photo.version, {
            width: 300,
            height: 300,
          })}
          alt=""
          className={`aspect-square w-full rounded object-cover ${isDown ? "opacity-40" : ""}`}
        />
      </a>
      <div className="flex flex-wrap items-center gap-1">
        <Badge tone="neutral">
          {photo.kind === "past_edition" ? "Past edition" : "This event"}
        </Badge>
        {isDown ? (
          <Badge
            tone={photo.moderationState === "removed" ? "danger" : "warning"}
          >
            {photo.moderationState}
          </Badge>
        ) : null}
      </div>
      {photo.moderationReason ? (
        <p className="text-xs text-muted-foreground">
          {photo.moderationReason}
        </p>
      ) : null}
      {open ? (
        <div className="space-y-1.5 rounded border border-border bg-card p-2">
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason (required)"
            className="w-full rounded border border-border bg-background p-1 text-xs"
          />
          {err ? <p className="text-xs text-destructive">{err}</p> : null}
          <div className="flex flex-wrap gap-1">
            {isDown && can("moderation.restore") && (
              <Button
                size="sm"
                variant="outline"
                disabled={pending || reason.trim().length < 3}
                onClick={() => run("restore")}
              >
                Restore
              </Button>
            )}
            {!isDown && can("moderation.hide") && (
              <Button
                size="sm"
                variant="outline"
                disabled={pending || reason.trim().length < 3}
                onClick={() => run("hide")}
              >
                Hide
              </Button>
            )}
            {photo.moderationState !== "removed" &&
              can("moderation.remove") && (
                <Button
                  size="sm"
                  variant="danger"
                  disabled={pending || reason.trim().length < 3}
                  onClick={() => run("remove")}
                >
                  Remove
                </Button>
              )}
            <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : can("moderation.hide") ||
        can("moderation.remove") ||
        can("moderation.restore") ? (
        <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
          Act
        </Button>
      ) : null}
    </li>
  );
}
