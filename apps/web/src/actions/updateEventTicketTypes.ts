"use server";

import { createClient } from "@/config/supabase/server";
import { TICKET_MODE } from "@/events/ticketMode";
import { withActionLocale } from "@/i18n/withActionLocale";
import { actingFor } from "@/utils/teamActor";
import {
  type UpdateEventTicketTypesCoreResult,
  updateEventTicketTypesCore,
} from "@abonten/services/events/updateEventTicketTypesCore";
import { tr } from "@abonten/services/i18n/requestLocale";
import type { Ticket } from "@abonten/types/ticketType";

export type UpdateEventTicketTypesInput = {
  eventId: string;
  freeEvents: string | null;
  currency: string | null | undefined;
  singleTicket: number | null;
  singleTicketQuantity: number | null;
  multipleTickets: Ticket[];
  /** Booked directly with the organizer (docs/architecture/book-directly.md). */
  bookDirectly?: { url: string; priceFrom: number } | null;
};

/**
 * Adds a ticket-types editor to event editing — but only while it's safe:
 * ticket types stay fully editable right up until the event has its first
 * confirmed ticket, and become read-only after that (Part 6 of the Unified
 * Event Management spec). Query body shared with the mobile
 * PUT /api/mobile/organizer/events/:id/ticket-types route via
 * @/utils/updateEventTicketTypesCore; this wrapper only adds auth and maps
 * ManageEventDetailsSection's string-mode form shape onto the core input.
 */
export default withActionLocale(async function updateEventTicketTypes(
  input: UpdateEventTicketTypesInput,
): Promise<
  UpdateEventTicketTypesCoreResult | { status: 401 | 403; message: string }
> {
  const supabase = await createClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { status: 401, message: tr("userNotAuthenticated") };
  }

  // Managing as a team: the chosen team, if the person's role covers this.

  const actor = await actingFor(user.id, "events.manage");

  if (actor.error) return actor.error;

  return updateEventTicketTypesCore(supabase, actor.accountId, {
    eventId: input.eventId,
    currency: input.currency,
    freeEvent: input.freeEvents === TICKET_MODE.free,
    bookDirectly:
      input.freeEvents === TICKET_MODE.bookDirectly
        ? (input.bookDirectly ?? { url: null, priceFrom: null })
        : null,
    singleTicket:
      input.singleTicket != null
        ? { price: input.singleTicket, quantity: input.singleTicketQuantity }
        : null,
    multipleTickets: (input.multipleTickets ?? []).map((ticket) => ({
      type: ticket.category ?? ticket.type ?? "",
      price: ticket.price,
      quantity: ticket.quantity ?? null,
      admits: ticket.admits ?? 1,
      availableFrom: ticket.availableFrom ?? ticket.available_from ?? null,
      availableUntil: ticket.availableUntil ?? ticket.available_until ?? null,
      description: ticket.description ?? null,
      amountMode: ticket.amountMode ?? null,
      minAmount: ticket.minAmount ?? null,
      maxAmount: ticket.maxAmount ?? null,
      amountStep: ticket.amountStep ?? null,
    })),
  });
});
