import { useSession } from "@/auth/SessionProvider";
import { useOrganizerEvents } from "@/features/organizer/useOrganizer";
import {
  flattenOrganizerPlaces,
  useOrganizerPlaces,
} from "@/features/organizer/useOrganizerPlaces";
import { ManagingAsCard, TeamRoleBlocked } from "@/features/teams/ManagingAs";
import { useActingTeams } from "@/features/teams/useTeams";
import { PageExtrasEditor } from "@/features/tools/PageExtrasEditor";
import { useToolPrograms } from "@/features/tools/useTools";
import { formatDate } from "@abonten/core/i18n/format";
import type { PageOwnerKind } from "@abonten/types/toolsType";
import {
  AppText,
  Button,
  EmptyState,
  Icon,
  KeyboardAwareScrollView,
  Overline,
  Sheet,
} from "@abonten/ui-native";
import { useLocale, useTranslations } from "@abonten/ui-native/i18n";
import { Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";

// Your page (docs/architecture/business-tools.md): the links and the
// questions people ask on the account's profile, one of its places or one
// of its events. Which pages can be chosen follows the role: the profile
// needs team.profile (a person always has it), a place places.manage, an
// event events.manage. ?kind=place|event&id=<id> opens one directly.

type Subject = { kind: PageOwnerKind; id: string; title: string };

function isKind(value: string | undefined): value is PageOwnerKind {
  return value === "account" || value === "place" || value === "event";
}

function SubjectRow({
  title,
  sub,
  selected,
  onPress,
}: {
  title: string;
  sub?: string | null;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      className="flex-row items-center gap-3 rounded-xl border border-border px-4 py-3 active:opacity-80"
    >
      <Icon
        name={selected ? "radio-button-on" : "radio-button-off"}
        size={20}
        tone={selected ? "primary" : "muted"}
      />
      <View className="flex-1">
        <AppText variant="body" numberOfLines={2}>
          {title}
        </AppText>
        {sub ? <AppText variant="caption">{sub}</AppText> : null}
      </View>
    </Pressable>
  );
}

function SubjectSheet({
  open,
  onClose,
  selected,
  onPick,
  profile,
  places,
  events,
}: {
  open: boolean;
  onClose: () => void;
  selected: Subject | null;
  onPick: (subject: Subject) => void;
  profile: Subject | null;
  places: boolean;
  events: boolean;
}) {
  const t = useTranslations("toolsApp");
  const { locale } = useLocale();
  const placesQ = useOrganizerPlaces();
  const eventsQ = useOrganizerEvents({ enabled: open && events });
  const placeRows = places
    ? flattenOrganizerPlaces(
        (placesQ.data?.pages ?? []).map((p) => ({
          data: p.status === 200 ? p.data : [],
        })),
      ).filter((p) => p.status !== "deleted")
    : [];
  const eventRows = events
    ? (eventsQ.data?.pages ?? [])
        .flatMap((p) => (p.status === 200 ? p.data : []))
        .filter((e) => e.status !== "archived" && e.status !== "canceled")
    : [];
  const isSelected = (kind: PageOwnerKind, id: string) =>
    selected?.kind === kind && selected.id === id;

  return (
    <Sheet open={open} onClose={onClose} title={t("page.choosePage")}>
      <View className="gap-4">
        {profile ? (
          <View className="gap-2">
            <Overline>{t("page.profileGroup")}</Overline>
            <SubjectRow
              title={profile.title}
              selected={isSelected("account", profile.id)}
              onPress={() => onPick(profile)}
            />
          </View>
        ) : null}
        {places ? (
          <View className="gap-2">
            <Overline>{t("page.placesGroup")}</Overline>
            {placeRows.length === 0 && !placesQ.isPending ? (
              <AppText variant="muted">{t("page.noPlaces")}</AppText>
            ) : null}
            {placeRows.map((p) => (
              <SubjectRow
                key={p.id}
                title={p.name}
                sub={p.place_category?.name ?? null}
                selected={isSelected("place", p.id)}
                onPress={() =>
                  onPick({ kind: "place", id: p.id, title: p.name })
                }
              />
            ))}
            {placesQ.hasNextPage ? (
              <Button
                title={t("linkPicker.more")}
                variant="ghost"
                loading={placesQ.isFetchingNextPage}
                onPress={() => void placesQ.fetchNextPage()}
              />
            ) : null}
          </View>
        ) : null}
        {events ? (
          <View className="gap-2">
            <Overline>{t("page.eventsGroup")}</Overline>
            {eventRows.length === 0 && !eventsQ.isPending ? (
              <AppText variant="muted">{t("page.noEvents")}</AppText>
            ) : null}
            {eventRows.map((e) => (
              <SubjectRow
                key={e.id}
                title={e.title}
                sub={
                  e.starts_at
                    ? formatDate(e.starts_at, locale, {
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                        timeZone: e.timezone ?? undefined,
                      })
                    : null
                }
                selected={isSelected("event", e.id)}
                onPress={() =>
                  onPick({ kind: "event", id: e.id, title: e.title })
                }
              />
            ))}
            {eventsQ.hasNextPage ? (
              <Button
                title={t("linkPicker.more")}
                variant="ghost"
                loading={eventsQ.isFetchingNextPage}
                onPress={() => void eventsQ.fetchNextPage()}
              />
            ) : null}
          </View>
        ) : null}
      </View>
    </Sheet>
  );
}

export default function PageExtrasScreen() {
  const t = useTranslations("toolsApp");
  const params = useLocalSearchParams<{
    kind?: string;
    id?: string;
    title?: string;
  }>();
  const { session } = useSession();
  const { current, can } = useActingTeams();
  const programs = useToolPrograms();

  const accountId = current?.teamId ?? session?.user.id ?? null;
  const canProfile = can("team.profile");
  const canPlaces = can("places.manage");
  const canEvents = can("events.manage");
  const profile: Subject | null =
    canProfile && accountId
      ? {
          kind: "account",
          id: accountId,
          title: current?.name || t("page.yourProfile"),
        }
      : null;

  const fromLink: Subject | null =
    isKind(params.kind) && params.id
      ? {
          kind: params.kind,
          id: params.id,
          title: params.title ?? t("page.thisPage"),
        }
      : null;
  const [chosen, setChosen] = useState<Subject | null>(fromLink);
  const [sheetOpen, setSheetOpen] = useState(false);
  const subject = chosen ?? profile;

  if (current && !canProfile && !canPlaces && !canEvents) {
    return (
      <View className="flex-1 bg-background">
        <Stack.Screen options={{ title: t("page.title") }} />
        <TeamRoleBlocked />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ title: t("page.title") }} />
      <KeyboardAwareScrollView
        className="flex-1 bg-background"
        contentContainerClassName="gap-5 p-4 pb-16"
        keyboardShouldPersistTaps="handled"
      >
        <ManagingAsCard />
        <AppText variant="body" tone="muted">
          {t("page.intro")}
        </AppText>

        {!programs.pageExtras.enabled ? (
          <AppText variant="small" tone="warning">
            {t("page.offForYou")}
          </AppText>
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("page.choosePage")}
          onPress={() => setSheetOpen(true)}
          className="flex-row items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 active:opacity-80"
        >
          <Icon
            name={
              subject?.kind === "event"
                ? "calendar-outline"
                : subject?.kind === "place"
                  ? "location-outline"
                  : "person-circle-outline"
            }
            size={20}
            tone="primary"
          />
          <View className="flex-1">
            <AppText variant="caption">{t("page.editing")}</AppText>
            <AppText variant="bodyStrong" numberOfLines={1}>
              {subject ? subject.title : t("page.choosePage")}
            </AppText>
          </View>
          <AppText variant="small" tone="brand" className="font-semibold">
            {t("page.change")}
          </AppText>
        </Pressable>

        {subject ? (
          <PageExtrasEditor ownerKind={subject.kind} ownerId={subject.id} />
        ) : (
          <EmptyState
            icon="document-text-outline"
            title={t("page.pickTitle")}
            description={t("page.pickBody")}
            actionLabel={t("page.choosePage")}
            onAction={() => setSheetOpen(true)}
          />
        )}
      </KeyboardAwareScrollView>

      <SubjectSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        selected={subject}
        profile={profile}
        places={canPlaces}
        events={canEvents}
        onPick={(next) => {
          setChosen(next);
          setSheetOpen(false);
        }}
      />
    </View>
  );
}
