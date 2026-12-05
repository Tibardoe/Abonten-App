"use server";

import { createClient } from "@/config/supabase/server";
import { withActionLocale } from "@/i18n/withActionLocale";
import {
  DEFAULT_EVENTS_PAGE_SIZE,
  decodeCursor,
  encodeCursor,
  keysetOlderThan,
  splitPage,
} from "@abonten/core/pagination";
import { userFacingError } from "@abonten/core/userFacingError";
import { tr } from "@abonten/services/i18n/requestLocale";
import type {
  FavoriteEvents,
  TicketType,
} from "@abonten/types/favoriteEventTypes";
import type { PaginatedResult, SimpleCursor } from "@abonten/types/pagination";
import { getEventAttendanceCounts } from "./getAttendace";

export const getUserFavoritePosts = withActionLocale(
  async function getUserFavoritePosts(options?: {
    cursor?: string | null;
    pageSize?: number;
  }): Promise<PaginatedResult<FavoriteEvents>> {
    const supabase = await createClient();
    const pageSize = options?.pageSize ?? DEFAULT_EVENTS_PAGE_SIZE;
    const cursor = decodeCursor<SimpleCursor>(options?.cursor);

    const { data: user, error: userError } = await supabase.auth.getUser();

    if (userError) {
      return {
        status: 500,
        data: [],
        nextCursor: null,
        hasNextPage: false,
        message: userFacingError("Failed fetching user", userError),
      };
    }

    if (!user) {
      return {
        status: 401,
        data: [],
        nextCursor: null,
        hasNextPage: false,
        message: tr("userNotLoggedIn"),
      };
    }

    let query = supabase
      .from("favorite")
      .select(
        "*, event (*, ticket_type(price, currency), event_occurrence(id, starts_at, ends_at))",
      )
      .eq("user_id", user.user.id)
      .order("created_at", { ascending: false })
      .order("event_id", { ascending: false })
      .limit(pageSize + 1);

    if (cursor) {
      query = query.or(keysetOlderThan("created_at", "event_id", cursor));
    }

    const { data, error } = await query;

    if (error) {
      return {
        status: 500,
        data: [],
        nextCursor: null,
        hasNextPage: false,
        message: userFacingError("Failed fetching events", error),
      };
    }

    const { page, hasNextPage } = splitPage<FavoriteEvents>(
      data as unknown as FavoriteEvents[],
      pageSize,
    );

    const attendanceCounts = await getEventAttendanceCounts(
      page.map((favorite) => favorite.event.id),
    );

    const favoritesWithMinPriceAndAttendance = page.map((favorite) => {
      const event = favorite.event;
      const tickets = event.ticket_type;

      const cheapestTicket = tickets?.length
        ? tickets.reduce(
            (min: TicketType, t: TicketType) => (t.price < min.price ? t : min),
            tickets[0],
          )
        : null;

      return {
        ...favorite,
        event: {
          ...event,
          // Booked with the organizer: their "from" price (book-directly.md).
          price:
            cheapestTicket?.price ??
            (event.booking_url
              ? Number(event.booking_price_from ?? 0)
              : undefined),
          currency:
            cheapestTicket?.currency ??
            (event.booking_url ? event.currency : undefined),
          attendanceCount: attendanceCounts[event.id] ?? 0,
        },
      };
    });

    const last = page[page.length - 1];
    const nextCursor =
      hasNextPage && last
        ? encodeCursor<SimpleCursor>({
            sortValue: String(last.created_at),
            id: last.event_id,
          })
        : null;

    return {
      status: 200,
      data: favoritesWithMinPriceAndAttendance,
      nextCursor,
      hasNextPage,
    };
  },
);
