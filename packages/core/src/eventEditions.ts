import { foldSearchText } from "./search/foldSearchText";

// "Last time" (docs/architecture/event-videos-and-last-time.md): an event
// may name its previous edition, one of the same organizer's earlier
// events. When the organizer picks it, the likeliest ones come first: the
// title words they share (years, numbers and "edition"-like words left
// out, so "Detty Rave 2025" matches "Detty Rave 2026"), then the most
// recent.

// Words that say which edition it is, not which event.
const EDITION_WORDS = new Set([
  "edition",
  "vol",
  "volume",
  "season",
  "part",
  "the",
  "and",
  "of",
]);

/** The words that name the event, folded (accents, case) and deduplicated. */
export function editionTitleWords(title: string): Set<string> {
  return new Set(
    foldSearchText(title)
      .split(/[^a-z0-9]+/)
      .filter(
        (w) => w.length >= 2 && !/^\d+$/.test(w) && !EDITION_WORDS.has(w),
      ),
  );
}

/** 0..1: how much two titles name the same event (shared words / all words). */
export function editionTitleScore(a: string, b: string): number {
  const wa = editionTitleWords(a);
  const wb = editionTitleWords(b);
  if (wa.size === 0 || wb.size === 0) return 0;
  let shared = 0;
  for (const w of wa) if (wb.has(w)) shared += 1;
  return shared / (wa.size + wb.size - shared);
}

export type EditionCandidate = {
  id: string;
  title: string;
  startsAt: string | null;
};

/**
 * The organizer's events that may be this one's previous edition: started
 * before it, best title match first, then the most recent. Never itself.
 */
export function rankPreviousEditions<T extends EditionCandidate>(
  current: { id: string; title: string; startsAt: string | null },
  candidates: readonly T[],
): T[] {
  const start = current.startsAt ? Date.parse(current.startsAt) : Number.NaN;
  return candidates
    .filter((c) => c.id !== current.id)
    .filter((c) => {
      if (Number.isNaN(start)) return true;
      const at = c.startsAt ? Date.parse(c.startsAt) : Number.NaN;
      return !Number.isNaN(at) && at < start;
    })
    .map((c) => ({ c, score: editionTitleScore(current.title, c.title) }))
    .sort(
      (x, y) =>
        y.score - x.score ||
        (Date.parse(y.c.startsAt ?? "") || 0) -
          (Date.parse(x.c.startsAt ?? "") || 0),
    )
    .map((x) => x.c);
}

// ── What the event page shows (event_edition_links) ─────────

export type EditionSummary = {
  id: string;
  eventCode: string;
  title: string;
  /** The edition's IANA zone; its date reads on the venue's clock. */
  timezone: string | null;
  /** Its first start (its first date when it has several). */
  firstStart: string | null;
};

export type PreviousEdition = EditionSummary & {
  /** 0 when nobody rated it. */
  averageRating: number;
  totalRatings: number;
  /** Its own photos first, then its reviews' photos; at most 8. */
  photos: { publicId: string; version: string }[];
};

export type EditionLinks = {
  previous: PreviousEdition | null;
  next: EditionSummary | null;
};

const MAX_LAST_TIME_PHOTOS = 8;

type Json = Record<string, unknown>;
const str = (v: unknown): string | null =>
  typeof v === "string" && v.length > 0 ? v : null;

function summary(raw: unknown): EditionSummary | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Json;
  const id = str(r.id);
  const eventCode = str(r.event_code);
  const title = str(r.title);
  if (!id || !eventCode || !title) return null;
  return {
    id,
    eventCode,
    title,
    timezone: str(r.timezone),
    firstStart: str(r.first_start),
  };
}

function photoList(raw: unknown): { publicId: string; version: string }[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((p) => {
    const r = (p ?? {}) as Json;
    const publicId = str(r.public_id);
    const version = r.version == null ? null : String(r.version);
    return publicId && version ? [{ publicId, version }] : [];
  });
}

/** event_edition_links' answer as the screens use it; anything odd is left out. */
export function readEditionLinks(raw: unknown): EditionLinks {
  const r = (raw && typeof raw === "object" ? raw : {}) as Json;
  const prevBase = summary(r.previous);
  const prevRaw = (r.previous ?? {}) as Json;
  const seen = new Set<string>();
  const photos = [
    ...photoList(prevRaw.photos),
    ...photoList(prevRaw.review_photos),
  ]
    .filter((p) => (seen.has(p.publicId) ? false : seen.add(p.publicId)))
    .slice(0, MAX_LAST_TIME_PHOTOS);
  return {
    previous: prevBase
      ? {
          ...prevBase,
          averageRating: Number(prevRaw.average_rating ?? 0) || 0,
          totalRatings: Number(prevRaw.total_ratings ?? 0) || 0,
          photos,
        }
      : null,
    next: summary(r.next),
  };
}
