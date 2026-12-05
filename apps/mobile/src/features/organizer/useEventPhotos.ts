import { api } from "@/lib/api";
import { uploadToCloudinary } from "@/lib/cloudinaryUpload";
import type { EventPhotoItem, SaveEventPhotosBody } from "@abonten/api-client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { eventDetailQueryKey } from "../discovery/useEventDetail";

// The event's photos besides the flyer, for the organizer
// (docs/architecture/event-photos.md). Every change saves the whole list;
// the public event screen is refreshed after each save.

export const eventPhotosQueryKey = (eventId: string) =>
  ["mobile", "organizer", "event-photos", eventId] as const;

export function useEventPhotos(eventId: string) {
  return useQuery({
    queryKey: eventPhotosQueryKey(eventId),
    enabled: !!eventId,
    queryFn: () => api.organizer.eventPhotos(eventId),
  });
}

export function useSaveEventPhotos(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: SaveEventPhotosBody) =>
      api.organizer.saveEventPhotos(eventId, body),
    onSuccess: (res) => {
      if (res.status === 200) {
        qc.setQueryData(eventPhotosQueryKey(eventId), res);
        qc.invalidateQueries({ queryKey: eventDetailQueryKey(eventId) });
      }
    },
  });
}

/** One photo from the device to Cloudinary, in the acting account's folder. */
export async function uploadEventPhoto(
  uri: string,
  kind: EventPhotoItem["kind"],
  onProgress?: (fraction: number) => void,
): Promise<EventPhotoItem> {
  const up = await uploadToCloudinary(uri, "event_photo", { onProgress });
  return {
    publicId: up.publicId,
    version: String(up.version),
    kind,
    width: up.width ?? null,
    height: up.height ?? null,
  };
}
