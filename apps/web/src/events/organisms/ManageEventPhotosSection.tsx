"use client";

import listEventPhotos from "@/actions/listEventPhotos";
import saveEventPhotos from "@/actions/saveEventPhotos";
import { actionUnreachable } from "@/utils/actionUnreachable";
import { type EventPhoto, MAX_EVENT_PHOTOS } from "@abonten/core/eventPhotos";
import { useTranslations } from "next-intl";
import EventPhotosEditor, { type EventPhotosAnswer } from "./EventPhotosEditor";

const asView = (res: {
  status: number;
  message?: string;
  data?: EventPhoto[];
}): EventPhotosAnswer => ({
  status: res.status,
  message: res.message,
  data: res.data ? { photos: res.data, removable: null } : undefined,
});

// Manage › Details: the organizer (or a team member with events.manage)
// edits the event's photos besides the flyer (docs/architecture/
// event-photos.md); every photo may be removed.
export default function ManageEventPhotosSection({
  eventId,
}: {
  eventId: string;
}) {
  const t = useTranslations("events");
  return (
    <EventPhotosEditor
      title={t("eventPhotos.manageTitle")}
      intro={t("eventPhotos.manageIntro", { max: MAX_EVENT_PHOTOS })}
      rightsLabel={t("eventPhotos.rights")}
      load={async () =>
        asView(await listEventPhotos({ eventId }).catch(actionUnreachable))
      }
      save={async (photos, rightsConfirmed) =>
        asView(
          await saveEventPhotos({ eventId, photos, rightsConfirmed }).catch(
            actionUnreachable,
          ),
        )
      }
    />
  );
}
