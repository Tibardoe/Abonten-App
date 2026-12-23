import { useSession } from "@/auth/SessionProvider";
import { setPendingRedirect } from "@/lib/authRedirect";
import {
  AppText,
  Button,
  Icon,
  hapticSuccess,
  useToast,
} from "@abonten/ui-native";
import { useTranslations } from "@abonten/ui-native/i18n";
import { usePathname, useRouter } from "expo-router";
import { View } from "react-native";
import {
  useToolPrograms,
  useWaitlistAction,
  useWaitlistStatus,
} from "./useTools";

// "Join the waiting list" under a sold-out event's tickets
// (docs/architecture/business-tools.md). When tickets come back,
// everyone waiting is told once (in-app and a push) in the order they
// joined; the first ones get a head start. The server decides whether the
// list can be joined (the tool on for the reader, the event sold out and
// still on sale, not the reader's own event); nothing shows when it can't
// and the reader is not on it.

export function WaitlistCard({ eventId }: { eventId: string }) {
  const t = useTranslations("toolsApp");
  const toast = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const { session } = useSession();
  const programs = useToolPrograms();
  const q = useWaitlistStatus(eventId, programs.waitlist.enabled);
  const act = useWaitlistAction(eventId);
  const status = q.data?.status === 200 ? q.data.data : null;

  if (!programs.waitlist.enabled || !status) return null;
  if (!status.canJoin && !status.joined) return null;

  async function onPress(action: "join" | "leave") {
    if (!session) {
      if (pathname) setPendingRedirect(pathname);
      router.push("/(auth)/sign-in");
      return;
    }
    try {
      const res = await act.mutateAsync(action);
      if (res.status !== 200) {
        toast.error(
          action === "join"
            ? t("waitlist.couldNotJoin")
            : t("waitlist.couldNotLeave"),
          { description: res.message },
        );
        return;
      }
      if (action === "join") {
        hapticSuccess();
        toast.success(t("waitlist.joined"), {
          description: t("waitlist.joinedBody"),
        });
      } else {
        toast.info(t("waitlist.left"));
      }
    } catch {
      toast.error(t("checkConnection"));
    }
  }

  return (
    <View className="gap-3 rounded-xl border border-border bg-card p-4">
      <View className="flex-row items-start gap-3">
        <Icon name="hourglass-outline" size={22} tone="primary" />
        <View className="flex-1 gap-1">
          <AppText variant="bodyStrong">
            {status.joined ? t("waitlist.onTheList") : t("waitlist.title")}
          </AppText>
          <AppText variant="meta">
            {status.joined && status.position != null
              ? t("waitlist.position", { position: status.position })
              : t("waitlist.body", {
                  minutes: programs.waitlist.headStartMinutes,
                })}
          </AppText>
          {status.waiting > 0 ? (
            <AppText variant="caption">
              {t("waitlist.waiting", { count: status.waiting })}
            </AppText>
          ) : null}
        </View>
      </View>
      {status.joined ? (
        <Button
          title={t("waitlist.leave")}
          variant="outline"
          loading={act.isPending}
          onPress={() => void onPress("leave")}
        />
      ) : (
        <Button
          title={session ? t("waitlist.join") : t("waitlist.signInToJoin")}
          leftIcon="notifications-outline"
          loading={act.isPending}
          onPress={() => void onPress("join")}
        />
      )}
    </View>
  );
}
