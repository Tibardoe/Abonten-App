"use server";

import { createClient } from "@/config/supabase/server";
import { TICKET_MODE } from "@/events/ticketMode";
import { withActionLocale } from "@/i18n/withActionLocale";
import { actingFor } from "@/utils/teamActor";
import { refundPolicyRequestFields } from "@abonten/core/refundPolicy";
import { userFacingError } from "@abonten/core/userFacingError";
import {
  type PostEventCoreResult,
  postEventCore,
} from "@abonten/services/events/postEventCore";
import { tr } from "@abonten/services/i18n/requestLocale";
import type { PostsType } from "@abonten/types/postsType";
import { saveEventFlyerToCloudinary } from "./saveEventFlyerToCloudinary";

export const postEvent = withActionLocale(async function postEvent(
  formData: PostsType,
): Promise<PostEventCoreResult | { status: 400 | 401 | 500; message: string }> {
  const supabase = await createClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError) {
    return {
      status: 500,
      message: userFacingError("Error fetching user", userError),
    };
  }

  if (!user) {
    return { status: 401, message: tr("userNotAuthenticated") };
  }

  // Managing as a team: the chosen team, if the person's role covers this.

  const actor = await actingFor(user.id, "events.manage");

  if (actor.error) return actor.error;

  const { selectedFile, existingFlyer } = formData;

  // A continued draft whose flyer wasn't replaced already has an uploaded
  // Cloudinary asset — reuse it instead of uploading again.
  let flyerPublicId: string;
  let flyerVersion: string | number;

  if (existingFlyer) {
    flyerPublicId = existingFlyer.public_id;
    flyerVersion = existingFlyer.version;
  } else if (selectedFile) {
    const flyerUpload = await saveEventFlyerToCloudinary(selectedFile);

    if (!flyerUpload?.public_id || !flyerUpload?.version) {
      return {
        status: 500,
        message:
          (flyerUpload as { error?: string })?.error ??
          tr("flyerUploadToCloudinaryFailed"),
      };
    }

    flyerPublicId = flyerUpload.public_id;
    flyerVersion = flyerUpload.version;
  } else {
    return { status: 400, message: tr("anEventFlyerIsRequired") };
  }

  return postEventCore(supabase, actor.accountId, {
    title: formData.title,
    description: formData.description,
    category: formData.category,
    types: formData.types,
    address: formData.address,
    latitude: formData.latitude,
    longitude: formData.longitude,
    capacity: formData.capacity ?? null,
    websiteUrl: formData.website_url ?? null,
    requireRegistration: formData.checked,
    startsAt: formData.starts_at ?? null,
    endsAt: formData.ends_at ?? null,
    specificDates: formData.specific_dates ?? null,
    freeEvent: formData.freeEvents === TICKET_MODE.free,
    // Booked with the organizer: nothing sold here (book-directly.md).
    bookDirectly:
      formData.freeEvents === TICKET_MODE.bookDirectly
        ? (formData.bookDirectly ?? { url: null, priceFrom: null })
        : null,
    singleTicket:
      formData.singleTicket != null
        ? {
            price: formData.singleTicket,
            quantity: formData.singleTicketQuantity ?? null,
          }
        : null,
    multipleTickets: (formData.multipleTickets ?? []).map((ticket) => ({
      type: ticket.category ?? "",
      price: ticket.price,
      quantity: ticket.quantity ?? null,
      admits: ticket.admits ?? 1,
      availableFrom: ticket.availableFrom ?? null,
      availableUntil: ticket.availableUntil ?? null,
      description: ticket.description ?? null,
      amountMode: ticket.amountMode ?? null,
      minAmount: ticket.minAmount ?? null,
      maxAmount: ticket.maxAmount ?? null,
      amountStep: ticket.amountStep ?? null,
    })),
    groupDiscounts: formData.groupDiscounts ?? null,
    promoCodes: formData.promoCodes ?? null,
    flyerPublicId,
    flyerVersion: String(flyerVersion),
    clientRequestId: formData.clientRequestId,
    placeId: formData.placeId ?? null,
    draftId: formData.draftId ?? null,
    ...refundPolicyRequestFields(formData.refundPolicy),
    salesCloseBeforeEndMinutes: formData.salesCloseBeforeEndMinutes ?? null,
  });
});
