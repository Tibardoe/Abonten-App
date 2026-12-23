import { captureInvite } from "@/features/rewards/inviteCapture";
import { captureReferral } from "@/features/rewards/referralCapture";
import { supabase } from "@/lib/supabase";
import { parseSharedReviewId } from "@abonten/core/reviews/reviewList";
import {
  LINK_SOURCE_PARAM,
  normalizeLinkSource,
} from "@abonten/core/social/linkSources";

// Translates an incoming Universal / App Link (https://abontenhub.com/...)
// into the matching in-app route. The native detail screens are keyed by
// id, but shared web links carry an event *code* / place *slug*, so this
// resolves them to an id first (a cheap anon read — RLS-safe). Anything it
// can't resolve falls through to the tabs rather than a broken screen.
//
// expo-router calls this for every deep link; the `abonten://` custom-scheme
// links (checkout / promotion / notification push) already match app routes
// and are passed straight through.

async function resolveEvent(seg: string): Promise<string | null> {
  const { data } = await supabase
    .from("event")
    .select("id")
    .ilike("event_code", seg)
    .maybeSingle();
  return data?.id ?? null;
}

async function resolvePlace(seg: string): Promise<string | null> {
  const { data } = await supabase
    .from("place")
    .select("id")
    .eq("slug", seg)
    .maybeSingle();
  return data?.id ?? null;
}

export async function redirectSystemPath({
  path,
  initial,
}: {
  path: string;
  initial: boolean;
}): Promise<string> {
  try {
    const url = new URL(
      path,
      path.startsWith("http") ? undefined : "https://abontenhub.com",
    );
    // abonten://invite/CODE parses "invite" as the host.
    const parts = [
      ...(url.protocol === "abonten:" && url.host ? [url.host] : []),
      ...url.pathname.split("/").filter(Boolean),
    ];
    // Links a browser page hands back to the screen that opened it: Google
    // sign-in (auth/callback) and a promotion's payment page
    // (promotion/<checkout>). Android also delivers them to the app, and
    // with no screen of that name the person saw "Unmatched Route" over a
    // sign-in or payment that had worked (pilot, 2026-11-05). The waiting
    // screen reads them itself, so they open nothing; when the app was
    // closed in the meantime, they open Home.
    if (
      (parts[0] === "auth" && parts[1] === "callback") ||
      parts[0] === "promotion"
    ) {
      return initial ? "/(app)/(tabs)" : "";
    }
    // A boost's or a featured shop's payment page hands back
    // abonten://organizer/tools/purchases?purchase=<id>: the waiting
    // screen reads it itself, so a running app opens nothing; when the app
    // was closed in the meantime, it opens the purchases, where the
    // outcome shows (docs/architecture/business-tools.md).
    if (
      parts[0] === "organizer" &&
      parts[1] === "tools" &&
      parts[2] === "purchases"
    ) {
      const purchase = url.searchParams.get("purchase");
      if (!initial) return "";
      return purchase &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          purchase,
        )
        ? `/(app)/organizer/tools/purchases?purchase=${purchase}`
        : "/(app)/organizer/tools/purchases";
    }

    // A shared link can carry the sharer's referral code (?ref=). Remembered
    // for this event's checkout; never delays the navigation.
    const ref = url.searchParams.get("ref");

    // A friend's invite (abontenhub.com/invite/CODE): kept on the device
    // until the person is signed in, then applied (useInviteBinding).
    if (parts[0] === "invite" && parts[1]) {
      const code = await captureInvite(decodeURIComponent(parts[1]), "link");
      return code ? `/(app)/invite/${code}` : "/(app)/(tabs)";
    }
    // A shared review: /events/<code>/reviews?review=<id> opens the event's
    // Reviews screen with that review pinned (the id is checked by shape;
    // review_list decides whether it is still public).
    const reviewParam = parseSharedReviewId(url.searchParams.get("review"));
    const reviewsSuffix = reviewParam ? `?review=${reviewParam}` : "";
    // A link Abonten posted on its own socials carries ?src= (Instagram,
    // X, WhatsApp…); the listing screen records it with the view.
    const source = normalizeLinkSource(url.searchParams.get(LINK_SOURCE_PARAM));
    const sourceSuffix = source ? `?src=${source}` : "";
    if (parts[0] === "events" && parts[1]) {
      const id = await resolveEvent(decodeURIComponent(parts[1]));
      if (id && ref) void captureReferral(ref, { eventId: id });
      if (id && parts[2] === "reviews") {
        return `/(app)/reviews/event/${id}${reviewsSuffix}`;
      }
      return id ? `/(app)/event/${id}${sourceSuffix}` : "/(app)/(tabs)";
    }
    if (parts[0] === "places" && parts[1]) {
      const id = await resolvePlace(decodeURIComponent(parts[1]));
      if (id && ref) void captureReferral(ref, { placeId: id });
      // A place's check-in QR code (?visit=CODE): the place screen offers
      // to check in.
      const visit = url.searchParams.get("visit");
      if (id && visit && /^[0-9A-Fa-f]{10}$/.test(visit)) {
        return `/(app)/place/${id}?visit=${visit.toUpperCase()}`;
      }
      if (id && parts[2] === "reviews") {
        return `/(app)/reviews/place/${id}${reviewsSuffix}`;
      }
      return id ? `/(app)/place/${id}${sourceSuffix}` : "/(app)/(tabs)";
    }
    // Abonten Weekly: /weekly (this week, Ghana or the explored area),
    // /weekly/<area> (this week for that area) and /weekly/<area>/<monday>.
    // The segments are validated by the API; nothing is looked up here.
    if (parts[0] === "weekly") {
      const area = parts[1] ? decodeURIComponent(parts[1]) : null;
      const week = parts[2] ? decodeURIComponent(parts[2]) : null;
      const slug = /^[a-z0-9-]{1,40}$/;
      if (area && week && slug.test(area) && /^\d{4}-\d{2}-\d{2}$/.test(week)) {
        return `/(app)/weekly/${area}/${week}`;
      }
      if (area && slug.test(area) && area !== "preview") {
        return `/(app)/weekly?scope=${area}`;
      }
      return "/(app)/weekly";
    }
    // Spotlight and Stories: /spotlight, /spotlight/<post id>, /stories/<post id>,
    // plus the creator screens the app itself links to (promotion payment
    // returns, notifications): spotlight/campaign/<id>, spotlight/post/<id>,
    // spotlight/promote/<post id>, spotlight/manage. Ids are checked by shape
    // only; the screens ask the API, which applies the programme switch,
    // ownership, moderation and blocks.
    const uuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (parts[0] === "spotlight") {
      const first = parts[1] ? decodeURIComponent(parts[1]) : null;
      const second = parts[2] ? decodeURIComponent(parts[2]) : null;
      if (first === "manage") return "/(app)/spotlight/manage";
      if (
        (first === "campaign" || first === "post" || first === "promote") &&
        second &&
        uuid.test(second)
      ) {
        return `/(app)/spotlight/${first}/${second}`;
      }
      return first && uuid.test(first)
        ? `/(app)/spotlight/${first}`
        : "/(app)/(tabs)/spotlight";
    }
    if (parts[0] === "stories" && parts[1]) {
      const id = decodeURIComponent(parts[1]);
      return uuid.test(id) ? `/(app)/story/${id}` : "/(app)/(tabs)/messages";
    }
    // Pay small small: a plan (the payment return and the plan notices) and
    // the Balance screen. The id is checked by shape; the screen asks the
    // API, which only answers the plan's owner.
    if (parts[0] === "ticket-plans") {
      const id = parts[1] ? decodeURIComponent(parts[1]) : null;
      return id && uuid.test(id)
        ? `/(app)/ticket-plans/${id}`
        : "/(app)/balance";
    }
    if (parts[0] === "balance") return "/(app)/balance";
    // The Shop: an order (the payment return, the order notices, a shared
    // abontenhub.com/orders/<code>), the orders list, a shop by its slug
    // and one of its items. Everything is checked by shape only; the
    // screens ask the API, which applies the programme switch, visibility
    // and the order's owner.
    if (parts[0] === "orders") {
      const code = parts[1] ? decodeURIComponent(parts[1]).toUpperCase() : "";
      return /^SHP-[23456789A-HJ-NP-Z]{8}$/.test(code)
        ? `/(app)/orders/${code}`
        : "/(app)/orders";
    }
    if (parts[0] === "shop") {
      const shopSlug = parts[1] ? decodeURIComponent(parts[1]) : null;
      const item = parts[3] ? decodeURIComponent(parts[3]) : null;
      if (!shopSlug || !/^[a-z0-9-]{1,90}$/.test(shopSlug)) {
        return "/(app)/shop";
      }
      if (parts[2] === "item" && item && uuid.test(item)) {
        return `/(app)/shop/${shopSlug}/item/${item}`;
      }
      if (parts[2] === "checkout") return `/(app)/shop/${shopSlug}/cart`;
      return `/(app)/shop/${shopSlug}`;
    }
    // Conversation deep links (notification tap / cross-device). The segment
    // is already a conversation id — no lookup needed; RLS gates the screen.
    if (parts[0] === "messages") {
      return parts[1]
        ? `/(app)/messages/${decodeURIComponent(parts[1])}`
        : "/(app)/(tabs)/messages";
    }
  } catch {
    // fall through
  }
  return path;
}
