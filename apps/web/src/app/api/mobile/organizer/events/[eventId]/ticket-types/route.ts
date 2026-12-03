import { mobileActingFor } from "@/app/api/mobile/_lib/actor";
import { getMobileAuth } from "@/app/api/mobile/_lib/authedClient";
import { apiJson, fromActionResult } from "@/app/api/mobile/_lib/response";
import { logger } from "@abonten/core/logger";
import {
  type UpdateEventTicketTypesCoreInput,
  updateEventTicketTypesCore,
} from "@abonten/services/events/updateEventTicketTypesCore";
import {
  bindLocaleFromRequest,
  tr,
} from "@abonten/services/i18n/requestLocale";

// PUT /api/mobile/organizer/events/:eventId/ticket-types
//   { currency?, freeEvent?, singleTicket?: { price, quantity } | null,
//     multipleTickets?: { type, price, quantity, admits?, availableFrom?,
//                         availableUntil?, description?, amountMode?,
//                         minAmount?, maxAmount?, amountStep? }[] | null }
// quantity counts purchases; admits is how many people one purchase lets in.
// amountMode "open": the buyer chooses the amount from minAmount to
// maxAmount in steps of amountStep (docs/architecture/open-amount-tickets.md);
// its price is the minimum.
//
// Replaces the caller's event's ticket types. Fully editable until the
// event's first confirmed ticket, read-only after (409). Runs the same
// updateEventTicketTypesCore the web updateEventTicketTypes action runs.
export async function PUT(
  req: Request,
  { params }: { params: Promise<{ eventId: string }> },
) {
  bindLocaleFromRequest(req);
  const auth = await getMobileAuth(req);
  if (auth.response) return auth.response;
  // Managing as a team: the named team, if the person's role covers this.
  const actor = await mobileActingFor(req, auth.user.id, "events.manage");
  if (actor.error) return apiJson(actor.error);

  try {
    const { eventId } = await params;
    if (!eventId) {
      return apiJson({ status: 400, message: tr("missingEventId") });
    }

    const body = (await req.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;

    if (!body) {
      return apiJson({
        status: 400,
        message: tr("invalidRequestBody"),
      });
    }

    const str = (v: unknown): string | null =>
      typeof v === "string" && v.trim().length > 0 ? v.trim() : null;

    const rawSingle =
      body.singleTicket && typeof body.singleTicket === "object"
        ? (body.singleTicket as { price?: unknown; quantity?: unknown })
        : null;
    const singleTicket =
      rawSingle && typeof rawSingle.price === "number"
        ? {
            price: rawSingle.price,
            quantity:
              typeof rawSingle.quantity === "number"
                ? rawSingle.quantity
                : null,
          }
        : null;

    const num = (value: unknown): number | null =>
      typeof value === "number" && Number.isFinite(value) ? value : null;
    const multipleTickets = Array.isArray(body.multipleTickets)
      ? (body.multipleTickets as Record<string, unknown>[])
          .map((t) => ({
            type: str(t.type) ?? "",
            price:
              typeof t.price === "number"
                ? t.price
                : t.amountMode === "open"
                  ? (num(t.minAmount) ?? Number.NaN)
                  : Number.NaN,
            quantity: typeof t.quantity === "number" ? t.quantity : null,
            admits: typeof t.admits === "number" ? t.admits : 1,
            availableFrom: str(t.availableFrom),
            availableUntil: str(t.availableUntil),
            // What the ticket includes; checked by the service.
            description:
              typeof t.description === "string" ? t.description : null,
            // The buyer chooses the amount; checked by the service.
            amountMode: t.amountMode === "open" ? ("open" as const) : null,
            minAmount: num(t.minAmount),
            maxAmount: num(t.maxAmount),
            amountStep: num(t.amountStep),
          }))
          .filter((t) => t.type && Number.isFinite(t.price))
      : [];

    const input: UpdateEventTicketTypesCoreInput = {
      eventId,
      // The event's own currency is authoritative; a sent one is only checked.
      currency: str(body.currency),
      freeEvent: body.freeEvent === true,
      singleTicket,
      multipleTickets,
      bookDirectly: readBookDirectlyBody(body.bookDirectly),
    };

    const result = await updateEventTicketTypesCore(
      auth.supabase,
      actor.accountId,
      input,
    );
    return fromActionResult(result);
  } catch (error) {
    logger.error(
      "mobile PUT /organizer/events/:eventId/ticket-types failed",
      error,
    );
    return apiJson({
      status: 500,
      message: tr("somethingWentWrong"),
    });
  }
}

// Booked directly with the organizer (docs/architecture/book-directly.md):
// { url, priceFrom } passed through; the service checks it.
function readBookDirectlyBody(
  value: unknown,
): { url: string | null; priceFrom: number | string | null } | null {
  if (!value || typeof value !== "object") return null;
  const v = value as { url?: unknown; priceFrom?: unknown };
  return {
    url: typeof v.url === "string" ? v.url : null,
    priceFrom:
      typeof v.priceFrom === "number" || typeof v.priceFrom === "string"
        ? v.priceFrom
        : null,
  };
}
