import { StepDots } from "@/components/StepDots";
import { StepTransition } from "@/components/StepTransition";
import { UploadProgress } from "@/components/UploadProgress";
import { AppHeader } from "@/components/app/AppHeader";
import { EventWizardBasics } from "@/components/events/EventWizardBasics";
import { EventWizardFlyer } from "@/components/events/EventWizardFlyer";
import { EventWizardLocation } from "@/components/events/EventWizardLocation";
import { EventWizardPromos } from "@/components/events/EventWizardPromos";
import { EventWizardReview } from "@/components/events/EventWizardReview";
import { EventWizardSchedule } from "@/components/events/EventWizardSchedule";
import { EventWizardTickets } from "@/components/events/EventWizardTickets";
import { FormSkeleton } from "@/components/skeletons";
import { useEventDrafts } from "@/features/events/useEventDrafts";
import { useEventWizard } from "@/features/events/useEventWizard";
import { useVenuePlaces } from "@/features/events/useVenuePlaces";
import { PublishingAsChooser } from "@/features/teams/ManagingAs";
import {
  AppText,
  Hero,
  KeyboardAwareScrollView,
  Overline,
  useToast,
} from "@abonten/ui-native";
import { useTranslations } from "@abonten/ui-native/i18n";
import { Link, useLocalSearchParams, useRouter } from "expo-router";
import { Pressable, View } from "react-native";

// Native echo of the web EventUploadModal / useEventUploadForm — a 7-step
// wizard that publishes an event via useEventCreate. With `?draftId=`, it
// resumes a saved draft; the "Save as draft" button writes the same
// drafts/event_drafts rows the web saveEventDraft action does.
//
// Flyer comes first (a strong image is what sells an event), then the
// details in the order an organiser thinks about them: what it is → when →
// where → tickets → promos → review. Navigation lives in the header: Back
// steps back (or leaves the flow from step 0), Next / Publish advances; the
// per-step gates come from `w.canAdvance`, except Basics which validates on
// Next-press.

// Catalog keys in the events namespace.
const STEPS: { title: string; subtitle: string }[] = [
  {
    title: "wizardSteps.flyer.title",
    subtitle: "wizardSteps.flyer.subtitle",
  },
  {
    title: "wizardSteps.basics.title",
    subtitle: "wizardSteps.basics.subtitle",
  },
  {
    title: "wizardSteps.dateTime.title",
    subtitle: "wizardSteps.dateTime.subtitle",
  },
  {
    title: "wizardSteps.location.title",
    subtitle: "wizardSteps.location.subtitle",
  },
  {
    title: "wizardSteps.tickets.title",
    subtitle: "wizardSteps.tickets.subtitle",
  },
  {
    title: "wizardSteps.promoCodes.title",
    subtitle: "wizardSteps.promoCodes.subtitle",
  },
  {
    title: "wizardSteps.review.title",
    subtitle: "wizardSteps.review.subtitle",
  },
];
const LAST_STEP = STEPS.length - 1;
const BASICS_STEP = 1;
const PROMOS_STEP = 5;

export default function CreateEventScreen() {
  const t = useTranslations("events");

  const router = useRouter();
  const { draftId, placeId } = useLocalSearchParams<{
    draftId?: string;
    placeId?: string;
  }>();
  const toast = useToast();
  // Opened from Manage Place › "Add an event here": pre-pin that venue once
  // the organizer's own places have loaded.
  const venues = useVenuePlaces(!!placeId);
  const preselectedPlace = placeId
    ? (venues.find((v) => v.id === placeId) ?? null)
    : null;
  const w = useEventWizard(draftId, { preselectedPlace });
  const draftsList = useEventDrafts();
  const draftCount =
    draftsList.data?.status === 200 ? draftsList.data.data.length : 0;

  async function onPublish() {
    const res = await w.submit();
    if (!res) return;

    if (res.status === 200 && "eventId" in res) {
      // Go straight to the published event — the confirmation rides along as
      // a toast rather than an alert the organiser has to dismiss before
      // they can see what they just made.
      router.replace(`/(app)/event/${res.eventId}`);
      toast.success(t("eventPublished"), {
        description: t("itIsLiveAndDiscoverableNow"),
      });
      return;
    }

    toast.error(res.message ?? t("weCouldnTPublishYourEvent"), {
      description: t("everythingYouEnteredIsStillHere"),
      action: { label: t("retry"), onPress: onPublish },
    });
  }

  // A free event has no price to discount, so the promo-code step is not
  // offered at all (the hook also drops any codes drafted before the
  // switch). The step keeps its index so "Go there" links stay right.
  // Nor does one booked with the organizer (book-directly.md).
  const skipPromos = w.ticketMode === "free" || w.ticketMode === "book_direct";
  const visibleSteps = STEPS.map((_, i) => i).filter(
    (i) => !(skipPromos && i === PROMOS_STEP),
  );

  function goBack() {
    if (w.step === 0) {
      if (router.canGoBack()) router.back();
      else router.replace("/(app)/organizer");
      return;
    }
    const previous = visibleSteps[visibleSteps.indexOf(w.step) - 1] ?? 0;
    w.setStep(previous);
  }

  function goNext() {
    if (w.step === LAST_STEP) {
      onPublish();
      return;
    }
    if (w.step === BASICS_STEP && !w.validateBasics()) return;
    const next = visibleSteps[visibleSteps.indexOf(w.step) + 1] ?? LAST_STEP;
    w.setStep(next);
  }

  async function onSaveDraft() {
    const res = await w.saveDraft();
    if (res.status === 200) {
      toast.success(t("draftSaved"), {
        description: t("pickItBackUpAnyTime"),
      });
    } else {
      toast.error(res.message ?? t("weCouldnTSaveYourDraft"), {
        description: t("nothingWasLostTryAgain"),
        action: { label: t("retry"), onPress: onSaveDraft },
      });
    }
  }

  const header = (
    <AppHeader
      variant="form"
      title={t("createEvent")}
      onBack={goBack}
      onNext={goNext}
      nextLabel={
        w.step !== LAST_STEP
          ? t("next")
          : w.isSubmitting
            ? t("publishing")
            : t("publish")
      }
      nextLoading={w.isSubmitting}
      nextDisabled={w.step !== BASICS_STEP && !w.canAdvance}
    />
  );

  if (w.isHydratingDraft) {
    return (
      <View className="flex-1 bg-background">
        {header}
        <FormSkeleton fields={4} />
      </View>
    );
  }

  const stepInfo = STEPS[w.step];

  return (
    <View className="flex-1 bg-background">
      {header}
      <KeyboardAwareScrollView
        className="flex-1 bg-background"
        contentContainerClassName="gap-5 p-4"
      >
        {/* Who it goes out as, at the start and again before Publish. A
            resumed draft or an event started from a place's page already
            has its account. */}
        {w.step === 0 || w.step === LAST_STEP ? (
          <PublishingAsChooser
            capability="events.manage"
            locked={!!draftId || !!placeId}
            disabled={w.isSubmitting}
          />
        ) : null}
        <View className="gap-3.5">
          <View className="flex-row items-center justify-between">
            <StepDots
              step={visibleSteps.indexOf(w.step)}
              total={visibleSteps.length}
            />
            <Pressable
              accessibilityRole="button"
              onPress={onSaveDraft}
              disabled={w.isSavingDraft || !w.hasDraftContent}
              hitSlop={8}
              className="active:opacity-60 disabled:opacity-50"
            >
              <AppText variant="small" tone="brand" className="font-semibold">
                {w.isSavingDraft ? t("saving2") : t("saveAsDraft")}
              </AppText>
            </Pressable>
          </View>

          <View className="gap-1">
            <Overline>
              {t("stepOf", {
                step: visibleSteps.indexOf(w.step) + 1,
                total: visibleSteps.length,
              })}
            </Overline>
            <Hero>{t(stepInfo.title)}</Hero>
            <AppText variant="muted">{t(stepInfo.subtitle)}</AppText>
          </View>
        </View>

        {/* Real byte progress for the flyer upload — a publish over a slow
            connection is otherwise indistinguishable from a frozen app. */}
        <UploadProgress state={w.uploadProgress} what="flyer" />

        {w.draftLoadError ? (
          <AppText variant="small" tone="error">
            {w.draftLoadError}
          </AppText>
        ) : null}

        {!draftId && draftCount > 0 && w.step === 0 ? (
          <Link href="/(app)/organizer/event-drafts" asChild>
            <Pressable className="flex-row items-center justify-between rounded-xl border border-border bg-card px-4 py-3 active:opacity-80">
              <AppText variant="body">
                {t("youHaveSavedDraft", { draftCount })}
              </AppText>
              <AppText variant="small" tone="brand" className="font-semibold">
                {t("resume")}
              </AppText>
            </Pressable>
          </Link>
        ) : null}

        <StepTransition step={w.step}>
          {w.step === 0 ? <EventWizardFlyer w={w} /> : null}
          {w.step === 1 ? <EventWizardBasics w={w} /> : null}
          {w.step === 2 ? <EventWizardSchedule w={w} /> : null}
          {w.step === 3 ? <EventWizardLocation w={w} /> : null}
          {w.step === 4 ? <EventWizardTickets w={w} /> : null}
          {w.step === 5 ? <EventWizardPromos w={w} /> : null}
          {w.step === 6 ? <EventWizardReview w={w} /> : null}
        </StepTransition>
      </KeyboardAwareScrollView>
    </View>
  );
}
