"use server";

import { withActionLocale } from "@/i18n/withActionLocale";
import { parseContentInput, resolveContentCaller } from "@/utils/contentAction";
import { listEventPostsCore } from "@abonten/services/content/contentPostCore";
import { eventPostsRequestSchema } from "@abonten/validation/contentSchemas";

/**
 * The Spotlights linked to one event (docs/architecture/
 * event-videos-and-last-time.md). Same service as
 * GET /api/mobile/content/event.
 */
export const listEventContent = withActionLocale(
  async function listEventContent(input: unknown) {
    const caller = await resolveContentCaller();
    const parsed = parseContentInput(eventPostsRequestSchema, input);
    if (parsed.error) return parsed.error;
    return listEventPostsCore(caller.svc, caller.userId, parsed.data);
  },
);
