"use client";

import { listFieldOpsEventPhotos } from "@/actions/fieldOps/listFieldOpsEventPhotos";
import { saveFieldOpsEventPhotos } from "@/actions/fieldOps/saveFieldOpsEventPhotos";
import EventPhotosEditor from "@/events/organisms/EventPhotosEditor";
import { actionUnreachable } from "@/utils/actionUnreachable";
import { MAX_EVENT_PHOTOS } from "@abonten/core/eventPhotos";
import { useTranslations } from "next-intl";

// A submitted event onboarding's page: the member adds the photos the
// organiser gave them after the event went live (docs/architecture/
// event-photos.md). The member may remove only the photos they added.
export default function FieldOpsEventPhotosCard({
  campaignId,
  onboardingId,
}: {
  campaignId: string;
  onboardingId: string;
}) {
  const t = useTranslations("fieldOps");
  const te = useTranslations("events");
  return (
    <section className="rounded-xl border p-4">
      <EventPhotosEditor
        title={te("eventPhotos.manageTitle")}
        intro={t("fieldOpsPhotosIntro", { max: MAX_EVENT_PHOTOS })}
        rightsLabel={t("organiserGaveMeThesePhotos")}
        load={() =>
          listFieldOpsEventPhotos({ campaignId, onboardingId }).catch(
            actionUnreachable,
          )
        }
        save={(photos, rightsConfirmed) =>
          saveFieldOpsEventPhotos({
            campaignId,
            onboardingId,
            photos,
            rightsConfirmed,
          }).catch(actionUnreachable)
        }
      />
    </section>
  );
}
