"use client";

import { getUserNotifications } from "@/actions/getUserNotifications";
import { markAllNotificationsRead } from "@/actions/markAllNotificationsRead";
import { markNotificationRead } from "@/actions/markNotificationRead";
import { setActingTeam } from "@/actions/teams/setActingTeam";
import InfiniteList from "@/components/organisms/InfiniteList";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useToast } from "@/hooks/useToast";
import { useUnreadNotificationCount } from "@/hooks/useUnreadNotificationCount";
import { ACTING_KEY } from "@/teams/useActingContext";
import { actionUnreachable } from "@/utils/actionUnreachable";
import { buildCloudinaryUrl } from "@abonten/core/cloudinaryUrl";
import { getRelativeTime } from "@abonten/core/dateFormatter";
import { opensAsOwnAccount } from "@abonten/core/notifications/ownAccountNotice";
import type { NotificationType } from "@abonten/types/notificationType";
import type { PaginatedResult } from "@abonten/types/pagination";
import {
  type InfiniteData,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { IoNotificationsOutline } from "react-icons/io5";
import NotificationRowSkeleton from "../molecules/NotificationRowSkeleton";

// Sitewide, not Places-specific (any signed-in user gets notifications
// regardless of whether they own a place), so this lives alongside
// Header.tsx/other sitewide nav pieces in components/organisms rather than
// under src/places -- unlike CreateMenu.tsx, which really is Places-scoped.
//
// Built on shadcn/Radix DropdownMenu for real focus trapping/Escape/outside-
// click handling; the panel content (InfiniteList, mutations) is plain
// interactive markup rather than DropdownMenuItems, since it doesn't want
// Radix's "select closes the menu" behavior -- open/close stays under this
// component's own control (see setOpen calls below).
type NotificationBellProps = {
  // Which edge the dropdown panel hangs from. "right" (default) matches the
  // desktop mount at the far right of the nav; "left" is for the mobile
  // mount next to the hamburger button at the far left of the header --
  // right-aligning there would push the panel off-screen.
  align?: "left" | "right";
};

export default function NotificationBell({
  align = "right",
}: NotificationBellProps = {}) {
  const locale = useLocale();

  const t = useTranslations("common");

  const [open, setOpen] = useState(false);
  const toast = useToast();
  // Guards against a double-click/double-tap firing markNotificationRead
  // twice for the same row before the optimistic cache update re-renders
  // the row with its new read_at value.
  const [pendingReadIds, setPendingReadIds] = useState<Set<string>>(
    () => new Set(),
  );
  const router = useRouter();
  const queryClient = useQueryClient();

  const { data: user } = useCurrentUser();
  const { data: unreadCount } = useUnreadNotificationCount();

  const invalidateNotificationQueries = () => {
    queryClient.invalidateQueries({ queryKey: ["notifications", user?.id] });
    queryClient.invalidateQueries({
      queryKey: ["unread-notification-count", user?.id],
    });
  };

  type NotificationsCache = InfiniteData<PaginatedResult<NotificationType>>;

  const markReadMutation = useMutation({
    mutationFn: (notificationId: string) =>
      markNotificationRead(notificationId),

    onMutate: async (notificationId) => {
      setPendingReadIds((prev) => new Set(prev).add(notificationId));

      await queryClient.cancelQueries({
        queryKey: ["notifications", user?.id],
      });
      await queryClient.cancelQueries({
        queryKey: ["unread-notification-count", user?.id],
      });

      const previousNotifications =
        queryClient.getQueryData<NotificationsCache>([
          "notifications",
          user?.id,
        ]);
      const previousCount = queryClient.getQueryData<number>([
        "unread-notification-count",
        user?.id,
      ]);

      queryClient.setQueryData<NotificationsCache>(
        ["notifications", user?.id],
        (old) =>
          old && {
            ...old,
            pages: old.pages.map((page) => ({
              ...page,
              data: page.data.map((notification) =>
                notification.id === notificationId && !notification.read_at
                  ? { ...notification, read_at: new Date().toISOString() }
                  : notification,
              ),
            })),
          },
      );

      queryClient.setQueryData<number>(
        ["unread-notification-count", user?.id],
        (old) => (old && old > 0 ? old - 1 : 0),
      );

      return { previousNotifications, previousCount };
    },

    onError: (_error, _notificationId, context) => {
      if (context?.previousNotifications) {
        queryClient.setQueryData(
          ["notifications", user?.id],
          context.previousNotifications,
        );
      }
      if (context?.previousCount !== undefined) {
        queryClient.setQueryData(
          ["unread-notification-count", user?.id],
          context.previousCount,
        );
      }
      toast.error(t("couldnTMarkThatNotificationAs"));
    },

    onSettled: (_data, _error, notificationId) => {
      setPendingReadIds((prev) => {
        const next = new Set(prev);
        next.delete(notificationId);
        return next;
      });
      invalidateNotificationQueries();
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => markAllNotificationsRead(),

    onMutate: async () => {
      await queryClient.cancelQueries({
        queryKey: ["notifications", user?.id],
      });
      await queryClient.cancelQueries({
        queryKey: ["unread-notification-count", user?.id],
      });

      const previousNotifications =
        queryClient.getQueryData<NotificationsCache>([
          "notifications",
          user?.id,
        ]);
      const previousCount = queryClient.getQueryData<number>([
        "unread-notification-count",
        user?.id,
      ]);

      const now = new Date().toISOString();

      queryClient.setQueryData<NotificationsCache>(
        ["notifications", user?.id],
        (old) =>
          old && {
            ...old,
            pages: old.pages.map((page) => ({
              ...page,
              data: page.data.map((notification) =>
                notification.read_at
                  ? notification
                  : { ...notification, read_at: now },
              ),
            })),
          },
      );

      queryClient.setQueryData<number>(
        ["unread-notification-count", user?.id],
        0,
      );

      return { previousNotifications, previousCount };
    },

    onError: (_error, _vars, context) => {
      if (context?.previousNotifications) {
        queryClient.setQueryData(
          ["notifications", user?.id],
          context.previousNotifications,
        );
      }
      if (context?.previousCount !== undefined) {
        queryClient.setQueryData(
          ["unread-notification-count", user?.id],
          context.previousCount,
        );
      }
      toast.error(t("couldnTMarkAllNotificationsAs"));
    },

    onSettled: () => {
      invalidateNotificationQueries();
    },
  });

  const handleRowClick = async (notification: NotificationType) => {
    if (!notification.read_at && !pendingReadIds.has(notification.id)) {
      markReadMutation.mutate(notification.id);
    }

    setOpen(false);

    // Web routes on `link`; a recommendation digest without one opens the
    // For-you list (the native app routes on `data` instead).
    const href =
      notification.link ??
      (notification.data?.kind === "recommendation" ? "/for-you" : null);
    // A notice about a team's listing or money opens managing as the team.
    const teamId = notification.data?.team_id;
    if (href && teamId) {
      const switched = await setActingTeam({ teamId }).catch(actionUnreachable);
      if (switched.status === 200) await queryClient.resetQueries();
    } else if (href && opensAsOwnAccount(notification.data?.kind)) {
      // The person's own money or shop opens their own Finances or shop,
      // even while they are managing as a team.
      const acting = queryClient.getQueryData<{ current?: unknown } | null>(
        ACTING_KEY,
      );
      if (acting === undefined || acting?.current) {
        const switched = await setActingTeam({ teamId: null }).catch(
          actionUnreachable,
        );
        if (switched.status === 200) await queryClient.resetQueries();
      }
    }
    if (href) {
      router.push(href);
    }
  };

  const handleMarkAllRead = () => {
    if (markAllReadMutation.isPending) return;
    markAllReadMutation.mutate();
  };

  const hasUnread = !!unreadCount && unreadCount > 0;

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={t("notifications")}
          className="relative flex items-center hover:text-primary transition-colors"
        >
          <IoNotificationsOutline className="text-2xl" />
          {hasUnread && (
            <span
              aria-hidden
              className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-medium leading-none text-destructive-foreground"
            >
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align={align === "left" ? "start" : "end"}
        className="w-80 max-w-[calc(100vw-2rem)] p-0"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-border sticky top-0 bg-popover">
          <span className="font-medium text-sm">{t("notifications")}</span>
          <button
            type="button"
            onClick={handleMarkAllRead}
            disabled={markAllReadMutation.isPending}
            className="text-xs font-medium text-primary hover:underline disabled:opacity-50 disabled:pointer-events-none"
          >
            {markAllReadMutation.isPending
              ? t("markingAsRead")
              : t("markAllAsRead")}
          </button>
        </div>

        <InfiniteList<NotificationType>
          queryKey={["notifications", user?.id]}
          initialPage={null}
          fetchPage={(cursor) => getUserNotifications({ cursor })}
          listClassName="flex flex-col"
          loadingSkeleton={
            <ul className="flex flex-col">
              {Array.from({ length: 4 }, (_, i) => (
                <NotificationRowSkeleton key={i.toLocaleString()} />
              ))}
            </ul>
          }
          emptyState={
            <p className="text-muted-foreground text-sm py-6 text-center">
              {t("noNotificationsYet")}
            </p>
          }
          renderItem={(notification) => {
            const isUnread = !notification.read_at;
            const isMarking = pendingReadIds.has(notification.id);

            return (
              <li
                key={notification.id}
                className="border-b border-border last:border-0"
              >
                <button
                  type="button"
                  onClick={() => void handleRowClick(notification)}
                  disabled={isMarking}
                  className={`flex w-full items-start gap-2 px-4 py-3 text-left text-sm hover:bg-accent transition-colors disabled:opacity-70 ${
                    isUnread ? "bg-primary/5" : ""
                  }`}
                >
                  {/* Unread indicator dot -- shown alongside the tint above,
                    not as the sole signal, per this codebase's existing
                    "not color alone" rule for status indicators. */}
                  <span
                    aria-hidden
                    className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                      isUnread ? "bg-primary" : "bg-transparent"
                    }`}
                  />

                  {notification.image_public_id &&
                  notification.image_version ? (
                    <Image
                      src={buildCloudinaryUrl(
                        notification.image_public_id,
                        notification.image_version,
                        { width: 96, height: 96 },
                      )}
                      alt=""
                      width={40}
                      height={40}
                      className="mt-0.5 h-10 w-10 shrink-0 rounded-md object-cover"
                    />
                  ) : null}

                  <span className="flex-1 min-w-0">
                    <span
                      className={`block truncate ${isUnread ? "font-semibold" : "font-medium"}`}
                    >
                      {notification.title}
                    </span>

                    {notification.body && (
                      <span className="block text-muted-foreground text-xs mt-0.5 line-clamp-2">
                        {notification.body}
                      </span>
                    )}

                    <span className="block text-muted-foreground text-[11px] mt-1">
                      {getRelativeTime(
                        notification.created_at,
                        undefined,
                        locale,
                      )}
                    </span>
                  </span>
                </button>
              </li>
            );
          }}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
