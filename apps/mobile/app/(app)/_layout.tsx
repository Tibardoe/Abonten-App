import { AppDrawer } from "@/components/app/AppDrawer";
import { MenuSheetProvider } from "@/components/app/menuSheet";
import { useInstallListingOpen } from "@/features/appLinks/useInstallListingOpen";
import { ExploreFiltersProvider } from "@/features/discovery/ExploreFiltersProvider";
import { ExploreLocationProvider } from "@/features/discovery/ExploreLocationProvider";
import { useLocaleSync } from "@/features/i18n/useLocaleSync";
import { MarketProvider } from "@/features/markets/MarketProvider";
import { useInboxRealtime } from "@/features/messaging/useInboxRealtime";
import { usePushRegistration } from "@/features/notifications/usePushRegistration";
import { HighlightUploadProvider } from "@/features/profile/HighlightUploadProvider";
import { useRemindersSync } from "@/features/reminders/useRemindersSync";
import { useInviteBinding } from "@/features/rewards/useInviteBinding";
import { useSafetyLocationReporter } from "@/features/safety/useSafetyLocationReporter";
import { useTheme, useThemeColors } from "@abonten/ui-native/theme";
import { Stack } from "expo-router";
import { Platform } from "react-native";

// The (app) group is a native stack: the (tabs) group is the anchor screen,
// and every other screen (details, organizer, settings, notifications, the
// create wizards, …) is pushed on top of it. That gives real push/pop back
// behaviour, the iOS swipe-back gesture, and Android hardware-back for free.
// Each screen draws its own <AppHeader>, so the stack header stays hidden.
export const unstable_settings = { anchor: "(tabs)" };

// The screen's identity for dangerouslySingular: one screen per listing.
function idParam(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function StackHost() {
  // Register this device for push while the user is inside the app.
  usePushRegistration();
  // Reconcile local event reminders with the cross-device `event_reminder`
  // rows (clears ones whose event was deleted / turned off elsewhere).
  useRemindersSync();
  // Apply a friend's invite held on this device once someone is signed in.
  useInviteBinding();
  // Android: open the event or place whose "Get the app" brought this
  // install, once, after start-up (Play install referrer).
  useInstallListingOpen();
  // Mirror the app language onto the account (notifications, emails).
  useLocaleSync();
  // The one owner of the signed-in user's `inbox:<id>` channel. Mounted here,
  // not in the tabs layout, so it is live on every screen -- including a
  // thread opened straight from a notification, where the tabs may never
  // mount -- because the thread relies on it for the inbox row bump.
  useInboxRealtime();
  // An open Safety session keeps getting positions on every screen, and an
  // SOS sent while offline goes again when the connection is back.
  useSafetyLocationReporter();
  const c = useThemeColors();
  const { scheme } = useTheme();

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: c.background },
        // Android: status icons follow the app's own theme on every screen;
        // full-screen media screens switch to white with <MediaStatusBar>.
        // iOS keeps expo-status-bar in the root layout (see MediaStatusBar).
        ...(Platform.OS === "android"
          ? { statusBarStyle: scheme === "dark" ? "light" : "dark" }
          : {}),
      }}
    >
      <Stack.Screen name="(tabs)" />
      {/* One screen per listing. Without an id, opening another event from
          a link or a notification reused the event screen already in the
          stack: its state (a free spot just reserved, the map's position)
          showed on the other event, and Back skipped the first one. */}
      <Stack.Screen
        name="event/[id]"
        dangerouslySingular={(_, params) => idParam(params.id)}
      />
      <Stack.Screen
        name="place/[id]"
        dangerouslySingular={(_, params) => idParam(params.id)}
      />
      <Stack.Screen
        name="user/[username]"
        dangerouslySingular={(_, params) => idParam(params.username)}
      />
      <Stack.Screen
        name="orders/[code]"
        dangerouslySingular={(_, params) => idParam(params.code)}
      />
      <Stack.Screen
        name="event/new"
        options={{ animation: "slide_from_bottom" }}
      />
      <Stack.Screen
        name="place/new"
        options={{ animation: "slide_from_bottom" }}
      />
      <Stack.Screen
        name="highlight/new"
        // gestureEnabled:false — the composer has a full-width video-trim
        // bar with edge-adjacent drag handles; the iOS swipe-back gesture
        // would fire mid-trim. Dismiss is the X button / hardware back.
        options={{ animation: "slide_from_bottom", gestureEnabled: false }}
      />
      <Stack.Screen
        name="spotlight/new"
        // The trim bar has edge-adjacent handles; see highlight/new.
        options={{ animation: "slide_from_bottom", gestureEnabled: false }}
      />
      {/* Black full-screen media; white status icons come from
          <MediaStatusBar> inside each screen. */}
      <Stack.Screen name="spotlight/[id]" options={{ animation: "fade" }} />
      <Stack.Screen name="story/[id]" options={{ animation: "fade" }} />
      <Stack.Screen
        name="story/play"
        // Fades in over Messages; the viewer has its own drag-down dismiss,
        // so the iOS edge swipe stays off.
        options={{ animation: "fade", gestureEnabled: false }}
      />
      <Stack.Screen name="buy/[eventId]" />
      <Stack.Screen
        name="checkout/[sessionId]"
        options={{ animation: "slide_from_bottom" }}
      />
      <Stack.Screen
        name="payment/[attemptId]"
        options={{ animation: "slide_from_bottom", gestureEnabled: false }}
      />
    </Stack>
  );
}

export default function AppLayout() {
  return (
    <ExploreLocationProvider>
      <MarketProvider>
        <ExploreFiltersProvider>
          <HighlightUploadProvider>
            <MenuSheetProvider>
              <StackHost />
              <AppDrawer />
            </MenuSheetProvider>
          </HighlightUploadProvider>
        </ExploreFiltersProvider>
      </MarketProvider>
    </ExploreLocationProvider>
  );
}
