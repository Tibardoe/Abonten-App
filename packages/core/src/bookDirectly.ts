import type { CoreTranslator } from "./i18n/translator";

// Book directly with the organiser (docs/architecture/book-directly.md).
//
// A listing can send people to the organiser's own booking page instead of
// selling on Abonten. It then has a booking link (event.booking_url) and a
// "from" price (event.booking_price_from, 0 = free) and no Abonten ticket
// types; the database refuses the two together (trg_event_booking_mode,
// trg_ticket_type_booking_mode). Abonten takes no money and gives no refunds
// for these listings. Every client asks the questions below the same way.

/** The longest booking link a listing may carry (event_booking_url_format). */
export const BOOKING_URL_MAX = 500;

/** The highest "from" price (event_booking_price_from_check), major units. */
export const BOOKING_PRICE_MAX = 1_000_000_000;

// The same shape the database checks: https, a host with a dot, then an
// optional path, query or fragment.
const BOOKING_URL_PATTERN = /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}([/?#].*)?$/i;

export type BookingUrlProblem = "missing" | "too_long" | "invalid";

/**
 * The link as it is stored: trimmed, "https://" added when the organiser
 * typed a bare address ("example.com/tours"), "http://" raised to
 * "https://". Null when nothing usable was given.
 */
export function normaliseBookingUrl(
  input: string | null | undefined,
): string | null {
  const raw = (input ?? "").trim();
  if (!raw) return null;
  let url = raw;
  if (/^http:\/\//i.test(url)) url = `https://${url.slice(7)}`;
  else if (!/^https:\/\//i.test(url))
    url = `https://${url.replace(/^\/+/, "")}`;
  return url;
}

/** Why a booking link cannot be stored, or null when it can. */
export function bookingUrlProblem(
  input: string | null | undefined,
): BookingUrlProblem | null {
  const url = normaliseBookingUrl(input);
  if (!url) return "missing";
  if (url.length > BOOKING_URL_MAX) return "too_long";
  if (!BOOKING_URL_PATTERN.test(url) || /\s/.test(url)) return "invalid";
  return null;
}

/** Why a "from" price cannot be stored, or null when it can. */
export function bookingPriceProblem(
  price: number | null | undefined,
): "missing" | "invalid" | null {
  if (price === null || price === undefined) return "missing";
  if (!Number.isFinite(price) || price < 0 || price > BOOKING_PRICE_MAX) {
    return "invalid";
  }
  return null;
}

/** The listing is booked with the organiser (it sells nothing on Abonten). */
export function isBookDirectly(event: {
  booking_url?: string | null;
}): boolean {
  return !!event.booking_url;
}

/**
 * Where the button goes, named for the reader: "WhatsApp" for a WhatsApp
 * link, otherwise the site's host without "www." ("example.com").
 */
export function bookingDestination(url: string): {
  kind: "whatsapp" | "site";
  host: string;
} {
  let host = "";
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    host = "";
  }
  host = host.replace(/^www\./, "");
  const whatsapp =
    host === "wa.me" ||
    host === "api.whatsapp.com" ||
    host === "chat.whatsapp.com" ||
    host.endsWith(".whatsapp.com");
  return { kind: whatsapp ? "whatsapp" : "site", host };
}

export type BookDirectlyProblem =
  | "link_missing"
  | "link_invalid"
  | "link_too_long"
  | "price_missing"
  | "price_invalid"
  | "with_tickets";

/**
 * The booking settings as they are stored, or why they cannot be: the link
 * normalised, the price as a number. Used by every transport before writing.
 */
export function readBookDirectly(input: {
  url: string | null | undefined;
  priceFrom: number | string | null | undefined;
}):
  | { ok: true; url: string; priceFrom: number }
  | { ok: false; problem: BookDirectlyProblem } {
  const linkProblem = bookingUrlProblem(input.url);
  if (linkProblem) {
    return {
      ok: false,
      problem:
        linkProblem === "missing"
          ? "link_missing"
          : linkProblem === "too_long"
            ? "link_too_long"
            : "link_invalid",
    };
  }
  const raw =
    input.priceFrom === "" || input.priceFrom == null
      ? null
      : Number(input.priceFrom);
  const priceProblem = bookingPriceProblem(raw);
  if (priceProblem) {
    return {
      ok: false,
      problem: priceProblem === "missing" ? "price_missing" : "price_invalid",
    };
  }
  return {
    ok: true,
    url: normaliseBookingUrl(input.url) as string,
    priceFrom: raw as number,
  };
}

export function bookDirectlyProblemMessage(
  t: CoreTranslator,
  problem: BookDirectlyProblem,
): string {
  return t(`bookDirectly.${problem}`);
}
