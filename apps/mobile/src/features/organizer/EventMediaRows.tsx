import { useContentProgram } from "@/features/content/useContentProgram";
import { TeamNavRow } from "@/features/teams/ManagingAs";
import { useTranslations } from "@abonten/ui-native/i18n";

// The organizer's rows for an event's pictures and its story
// (docs/architecture/event-photos.md, event-videos-and-last-time.md):
// photos besides the flyer, "Last time", and a Spotlight linked to the
// event (only while posting is open to them).
export function EventMediaRows({ eventId }: { eventId: string }) {
  const t = useTranslations("events");
  const { program } = useContentProgram();
  return (
    <>
      <TeamNavRow
        href={`/(app)/organizer/events/${eventId}/photos`}
        label={t("eventPhotos.manageTitle")}
      />
      <TeamNavRow
        href={`/(app)/organizer/events/${eventId}/last-time`}
        label={t("lastTime.manageTitle")}
      />
      {program.spotlightPosting ? (
        <TeamNavRow
          href={`/(app)/spotlight/new?kind=spotlight&eventId=${encodeURIComponent(eventId)}`}
          label={t("eventVideos.post")}
        />
      ) : null}
    </>
  );
}
