import { describe, expect, it } from "vitest";
import {
  bookingDestination,
  bookingPriceProblem,
  bookingUrlProblem,
  isBookDirectly,
  normaliseBookingUrl,
} from "./bookDirectly";
import { resolveEventCtaKind } from "./eventCta";
import { eventJsonLd } from "./seo/listingJsonLd";
import { eventShareAction, eventShareOffer } from "./shareKit/shareKit";

describe("booking links", () => {
  it("adds https to a bare address and raises http", () => {
    expect(normaliseBookingUrl(" tours-example.com/tours ")).toBe(
      "https://tours-example.com/tours",
    );
    expect(normaliseBookingUrl("http://example.com")).toBe(
      "https://example.com",
    );
    expect(normaliseBookingUrl("https://wa.me/233200000000")).toBe(
      "https://wa.me/233200000000",
    );
    expect(normaliseBookingUrl("   ")).toBeNull();
  });

  it("accepts what the database accepts and nothing else", () => {
    expect(bookingUrlProblem("tickets.example.org/e/festival")).toBeNull();
    expect(bookingUrlProblem("https://wa.me/233200000000?text=Hi")).toBeNull();
    expect(bookingUrlProblem("")).toBe("missing");
    expect(bookingUrlProblem("not a link")).toBe("invalid");
    expect(bookingUrlProblem("https://localhost/x")).toBe("invalid");
    expect(bookingUrlProblem(`example.com/${"a".repeat(500)}`)).toBe(
      "too_long",
    );
  });

  it("checks the from price", () => {
    expect(bookingPriceProblem(0)).toBeNull();
    expect(bookingPriceProblem(2500)).toBeNull();
    expect(bookingPriceProblem(null)).toBe("missing");
    expect(bookingPriceProblem(-1)).toBe("invalid");
    expect(bookingPriceProblem(Number.NaN)).toBe("invalid");
  });

  it("names where the button goes", () => {
    expect(bookingDestination("https://wa.me/233200000000")).toEqual({
      kind: "whatsapp",
      host: "wa.me",
    });
    expect(bookingDestination("https://www.tours-example.com/book")).toEqual({
      kind: "site",
      host: "tours-example.com",
    });
    expect(isBookDirectly({ booking_url: "https://x.com" })).toBe(true);
    expect(isBookDirectly({ booking_url: null })).toBe(false);
  });
});

describe("the event page's button", () => {
  const base = {
    canceled: false,
    ended: false,
    inProgressNoFuture: false,
    soldOut: false,
    ticketTypeCount: 0,
    isFree: false,
    attending: false,
  };

  it("is Book with the organizer instead of nothing on sale", () => {
    expect(resolveEventCtaKind({ ...base, bookDirectly: true })).toBe(
      "book_direct",
    );
    expect(resolveEventCtaKind(base)).toBe("no_tickets");
  });

  it("still says when the event is over or canceled", () => {
    expect(
      resolveEventCtaKind({ ...base, bookDirectly: true, ended: true }),
    ).toBe("ended");
    expect(
      resolveEventCtaKind({ ...base, bookDirectly: true, canceled: true }),
    ).toBe("canceled");
  });
});

describe("share images and posts", () => {
  it("show the from price, never Free, and send people to the page", () => {
    const offer = eventShareOffer([], { priceFrom: 1800, currency: "GHS" });
    expect(offer).toEqual({
      kind: "tickets",
      fromAmount: 1800,
      currency: "GHS",
      single: false,
    });
    expect(eventShareAction(offer, false, true)).toBe("none");
  });

  it("call a free listing free", () => {
    expect(eventShareOffer([], { priceFrom: 0, currency: "GHS" })).toEqual({
      kind: "free",
    });
    expect(eventShareOffer([], null)).toEqual({ kind: "none" });
  });
});

describe("structured data", () => {
  const event = {
    title: "Detty December tour",
    description: null,
    event_code: "ABCD1234",
    status: "published",
    starts_at: "2027-12-27T09:00:00Z",
    ends_at: "2028-01-03T18:00:00Z",
    flyer_public_id: null,
    flyer_version: null,
    address: { full_address: "Accra" },
    currency: "GHS",
    event_occurrence: [],
    ticket_type: [],
    user_info: null,
    place: null,
  };

  it("offers the from price at the organizer's link", () => {
    const [node] = eventJsonLd(
      {
        ...event,
        booking_url: "https://tours-example.com/book",
        booking_price_from: 1800,
      },
      { now: new Date("2027-01-01T00:00:00Z") },
    );
    expect(node.offers).toEqual([
      {
        "@type": "Offer",
        price: "1800.00",
        priceCurrency: "GHS",
        url: "https://tours-example.com/book",
        availability: "https://schema.org/InStock",
      },
    ]);
    expect(node.isAccessibleForFree).toBeUndefined();
  });

  it("calls a free one free", () => {
    const [node] = eventJsonLd(
      { ...event, booking_url: "https://x.com/r", booking_price_from: 0 },
      { now: new Date("2027-01-01T00:00:00Z") },
    );
    expect(node.isAccessibleForFree).toBe(true);
  });
});
