import type {
  FieldOpsAnalytics,
  FieldOpsAssignment,
  FieldOpsContentBrief,
  FieldOpsContentPlatform,
  FieldOpsContentSubmission,
  FieldOpsEvidenceUploadTicket,
  FieldOpsLeadDashboard,
  FieldOpsMe,
  FieldOpsMyContent,
  FieldOpsMyEarnings,
  FieldOpsOnboarding,
  FieldOpsOnboardingDetail,
  FieldOpsOnboardingDraft,
  FieldOpsPayoutDestination,
  FieldOpsProspect,
  FieldOpsSimilarPlace,
  FieldOpsTeamMember,
  FieldOpsTerritory,
  FieldOpsTerritoryView,
} from "@abonten/types/fieldOps";
import type {
  ConversationContext,
  ConversationCustomFilter,
  ConversationFilter,
  ConversationListItem,
  ConversationListQuery,
  ConversationRoleScope,
  ConversationType,
  MessageRow,
  OpenConversationInput,
  SendMessageInput,
} from "@abonten/types/messagingType";
import type { NotificationType } from "@abonten/types/notificationType";
import type {
  OrganizerFinanceOverviewRow,
  OrganizerLedgerTransactionRow,
  OrganizerPayoutRow,
  PayoutAccountRow,
  PayoutAccountType,
  PayoutStatus,
} from "@abonten/types/organizerFinance";
import type { PaginatedResult } from "@abonten/types/pagination";
import type {
  BookingStatus,
  OwnerPlaceBooking,
} from "@abonten/types/placeBookingType";
import type {
  PlaceOpeningHoursInput,
  PlacePromotionTier,
  PlaceServiceInput,
} from "@abonten/types/placeType";
import type {
  EventPromotionTier,
  UserPostType,
} from "@abonten/types/postsType";
import type {
  CreditActivityItem,
  CreditQuote,
  CreditSummary,
  EventPromoterCommission,
  EventPromoterOffer,
  LoyaltyProgress,
  PlaceVisitPanel,
  PlaceVisitResult,
  PromotionCredit,
  ReferralBindOutcome,
  ReferralCodeInfo,
  ReferralInvite,
  ReferralLink,
  RewardEmailPreference,
  RewardsProgram,
} from "@abonten/types/rewards";
import type {
  ActingTeams,
  InviteTarget,
  MoveEventToTeamResult as MoveEventToTeamData,
  MoveEventToTeamOptions,
  TeamConversion,
  TeamDeletionOutcome,
  TeamDetail,
  TeamInviteSent,
  TeamProfilePatch,
  TeamRoleCode,
  TeamSummary,
  TeamsOverview,
} from "@abonten/types/teamType";
import type {
  IncomingTicketTransfer,
  OutgoingTicketTransfer,
  SendTicketTarget,
  TicketTransferProgram,
  TicketTransferRecipient,
  TicketTransferState,
} from "@abonten/types/ticketTransferType";
import type {
  EventCancelQuote,
  TicketCancelQuote,
} from "@abonten/types/ticketType";
import type { UsernameAvailability } from "@abonten/types/usernameType";

// Every mobile API route replies with this envelope (mirrors the web Server
// Action convention). The HTTP status code always equals `status`.
import type {
  OrganizerType,
  SubjectVerificationView,
  VerificationProgram,
  VerificationSubjectType,
  VerificationUploadTicket,
} from "@abonten/types/verificationType";

import type {
  SafetyAcknowledgement,
  SafetyContact,
  SafetyLocationPoint,
  SafetyOverview,
  SafetyProgram,
  SafetyRelationship,
  SafetySession,
  SafetyView,
  StartSafetySessionResult,
} from "@abonten/types/safetyType";

export type ApiEnvelope<T> = {
  status: number;
  message?: string;
  data?: T;
};

/** One address suggestion from /api/mobile/addresses/suggest. */
export type AddressSuggestion = {
  placeId: string;
  primary: string;
  secondary: string;
};

/** The picked suggestion's point and address (/addresses/resolve). */
export type ResolvedAddress = { lat: number; lng: number; address: string };

export type {
  ConversationContext,
  ConversationCustomFilter,
  ConversationFilter,
  ConversationListItem,
  ConversationListQuery,
  ConversationRoleScope,
  ConversationType,
  CreditActivityItem,
  CreditQuote,
  CreditSummary,
  EventPromotionTier,
  MessageRow,
  NotificationType,
  OpenConversationInput,
  OrganizerFinanceOverviewRow,
  OrganizerLedgerTransactionRow,
  OrganizerPayoutRow,
  PaginatedResult,
  PayoutAccountRow,
  PayoutAccountType,
  PayoutStatus,
  RewardsProgram,
  SendMessageInput,
  UserPostType,
};

// ---- rewards ------------------------------------------------------------

export type CreditSummaryResult = ApiEnvelope<CreditSummary>;
export type CreditActivityResult = PaginatedResult<CreditActivityItem>;
export type RewardsProgramResult = ApiEnvelope<RewardsProgram>;
export type CreditQuoteResult = ApiEnvelope<CreditQuote>;
export type ReferralLinkResult = ApiEnvelope<ReferralLink>;
export type ReferralTouchBody = {
  code: string;
  eventId?: string | null;
  placeId?: string | null;
  source?: "link" | "qr" | "install_referrer";
};
export type ReferralTouchResult = { status: number; message?: string };
export type ReferralInviteResult = ApiEnvelope<ReferralInvite>;
export type PromotionCreditResult = ApiEnvelope<PromotionCredit>;
export type LoyaltyProgressResult = ApiEnvelope<LoyaltyProgress | null>;
export type RewardEmailPreferenceResult = ApiEnvelope<RewardEmailPreference>;
export type EventPromoterCommissionResult =
  ApiEnvelope<EventPromoterCommission>;
export type EventPromoterOfferResult = ApiEnvelope<EventPromoterOffer | null>;
export type PlaceVisitPanelResult = ApiEnvelope<PlaceVisitPanel>;
export type PlaceVisitBody = {
  placeId?: string | null;
  placeSlug?: string | null;
  code: string;
  lat: number | null;
  lng: number | null;
  accuracyM?: number | null;
  /** Android reports when a location comes from a mock-location app. */
  mocked?: boolean;
};
export type PlaceVisitResultEnvelope = ApiEnvelope<PlaceVisitResult>;
export type ReferralBindBody = {
  code: string;
  source?: "link" | "typed" | "install_referrer";
};
export type ReferralBindResultEnvelope = ApiEnvelope<ReferralBindOutcome>;
export type ReferralResolveResult = ApiEnvelope<ReferralCodeInfo>;

// ---- messaging ---------------------------------------------------------

export type ConversationsListResult = PaginatedResult<ConversationListItem>;
export type ConversationMessagesResult = PaginatedResult<MessageRow>;
export type ConversationDetailResult = ApiEnvelope<ConversationContext>;
export type UnreadMessageCountResult = ApiEnvelope<{ count: number }>;
export type OpenConversationResult = ApiEnvelope<{ conversationId: string }>;
export type SendMessageResult = ApiEnvelope<{ message: MessageRow }>;
export type MessagingActionResult = {
  status: number;
  message?: string;
};

export type EditMessageBody = { messageId: string; content: string };
export type DeleteMessageBody = { messageId: string };
export type MarkConversationReadBody = {
  conversationId: string;
  upTo?: string | null;
};
export type SetConversationStateBody = {
  conversationId: string;
  muted?: boolean;
  archived?: boolean;
};
export type MarkConversationUnreadBody = { conversationId: string };
export type BlockParticipantBody = {
  conversationId: string;
  blockedUserId: string;
  block: boolean;
};
export type ToggleMessageReactionBody = { messageId: string; emoji: string };
export type ToggleMessageReactionResult = ApiEnvelope<{ added: boolean }>;

// ---- auth ----------------------------------------------------------------

export type RequestPhoneOtpBody = {
  dialCode: string;
  rawPhone: string;
};

export type RequestPhoneOtpData = {
  phoneE164: string;
  /** Digits in the code the market's provider sent (Hubtel 4, Twilio 6). */
  codeLength: number;
};

export type VerifyPhoneOtpBody = {
  phoneE164: string;
  code: string;
};

// Email one-time-code sign-in. Only the SEND has a route (rate limiting +
// enumeration-safe result live server-side); the app verifies the code with
// supabase.auth.verifyOtp({ type: "email" }) directly.
export type RequestEmailOtpBody = {
  email: string;
};

export type RequestEmailOtpData = {
  sent: true;
};

export type PhoneSession = {
  access_token: string;
  refresh_token: string;
  expires_at?: number;
  expires_in: number;
  token_type: string;
  user: { id?: string; phone?: string };
  isNewUser: boolean;
};

// Signed-in "change my phone number" flow (Settings -> Security). Distinct
// from the pre-login sign-in OTP: verify attaches the number to the current
// user via the Admin API instead of minting a session.
export type ChangePhoneResult = {
  status: 200 | 400 | 401 | 409 | 429 | 500;
  message: string;
};

// ---- uploads ------------------------------------------------------------

export type UploadSignatureKind =
  | "avatar"
  | "highlight"
  | "content"
  | "place_photo"
  | "event_flyer"
  | "event_photo"
  | "event_review_photo"
  | "place_review_photo"
  | "shop_photo"
  | "announcement_photo";

export type CloudinarySignatureData = {
  timestamp: number;
  signature: string;
  apiKey: string | undefined;
  cloudName: string | undefined;
  folder: string;
  /** Comma-separated allow-list; send verbatim as the `allowed_formats` param. */
  allowedFormats: string;
};

// ---- profile ---------------------------------------------------------------

// The `user_profile_details` view row plus `user_info.website`, which the
// view does not carry and the profile route adds. Verified column set
// (PostgREST serialises the bigint/numeric aggregates as strings, hence
// `number | string`).
export type ProfileData = {
  user_id: string;
  full_name: string | null;
  username: string | null;
  avatar_public_id: string | null;
  avatar_version: string | null;
  bio: string | null;
  /** user_info.website, added by the route (absent from older deployments). */
  website?: string | null;
  /** user_info.social_links: network → canonical profile address, added by
   *  the route (absent from older deployments). */
  social_links?: Record<string, string> | null;
  total_posts: number | string | null;
  total_favorites: number | string | null;
  average_rating: number | string | null;
};

/** PATCH /api/mobile/profile: only the fields sent are written. */
export type ProfileUpdateBody = {
  username?: string;
  full_name?: string;
  bio?: string;
  website?: string;
  /** The whole map (Instagram, X, TikTok, Facebook): a profile address or
   *  an @handle each, "" for none. Replaces what is stored. */
  social_links?: Partial<
    Record<"instagram" | "x" | "tiktok" | "facebook", string>
  >;
};

export type ProfileUpdateResult = {
  status: number;
  message?: string;
  data?: {
    /** What is stored now (canonical addresses), null when none. */
    socialLinks: Record<string, string> | null;
    /** On a 400: the networks whose entry is not a profile. */
    invalidSocialLinks?: string[];
  };
};

// ---- checkout -------------------------------------------------------------

export type ValidateCheckoutBody = {
  eventId: string;
  quantities: Record<string, number>;
  /**
   * The amount chosen (major units) for each open-amount type picked: one
   * ticket at that amount (docs/architecture/open-amount-tickets.md).
   */
  amounts?: Record<string, number> | null;
  occurrenceId?: string | null;
  // Optional promo code — validated + claimed server-side inside
  // validateCheckoutCore. A bad code fails the whole validate call with its
  // own message (e.g. "Promo code is invalid!").
  promoCode?: string | null;
  // The referral link the buyer opened for this event, if any (a hint:
  // the server re-validates the code, its age and who it belongs to).
  referral?: {
    code: string;
    touchedAt: string;
    source?: "link" | "qr" | "install_referrer";
  } | null;
};

// validateCheckoutCore replies flat (not wrapped in `data`): 200 carries
// `checkoutSessionId`; 300 carries `reason` + (for a pending checkout)
// `checkoutId`; other statuses carry `message`.
export type ValidateCheckoutResult = {
  status: number;
  message?: string;
  checkoutSessionId?: string;
  reason?: "pending_checkout";
  checkoutId?: string;
};

// Read-only promo-code check (getPromoCodeCore) for the Buy Tickets preview.
// Flat reply, matching the web `getPromoCode` action: 200 carries the
// discount; other statuses carry `message` (invalid / inactive / expired /
// already used / usage limit).
export type PromoPreviewResult =
  | {
      status: 200;
      id: string;
      discountPercentage: number;
      remainingUses: number | null;
    }
  | { status: 400 | 401 | 404 | 409 | 429 | 500; message: string };

// One-click RSVP for a free event (registerForFreeEventCore). Flat reply:
// 200 = registered; 300 = already have a ticket; 404 = no free
// registration; 409 = not accepting / ended; 400 = bad occurrence.
export type FreeRsvpBody = {
  eventId: string;
  occurrenceId?: string | null;
};

export type FreeRsvpResult = { status: number; message?: string };

// ---- ticket cancellation --------------------------------------------------
// cancelUserTicketCore. Pass transactionId (from the ticket row) for a paid
// ticket so the refund can be gated; null/omitted for a free one. Flat
// reply: 200 = cancelled (message says whether a refund was requested or
// deferred); 404 = not the caller's ticket.
export type CancelTicketBody = {
  ticketId: string;
  transactionId?: string | null;
  /** "payment" also cancels the other tickets the same payment bought,
   *  which a refund needs (409 when they exist and this is "ticket"). */
  scope?: "ticket" | "payment";
};

export type CancelTicketResult = { status: number; message?: string };

// "Cancel all my tickets for this event" (cancelEventTicketsCore): the
// quote first, then the cancellation. 404 = no active ticket for it;
// 409 = they can't all go (the quote's `blocked` says why).
export type EventTicketsBody = { eventId: string };

export type EventCancelQuoteResult =
  | { status: 200; data: EventCancelQuote }
  | { status: 400 | 401 | 404 | 500; message: string };

export type CancelEventTicketsResult = { status: number; message?: string };

// Asks again for the refund of the caller's cancelled tickets on a payment
// (a refused one, or one never asked for): issueRefundCore.
export type RequestTicketRefundBody = { transactionId: string };

export type RequestTicketRefundResult = { status: number; message?: string };

// What cancelling would give back (ticketCancelQuoteCore), asked before
// the dialog opens. 404 = not the caller's ticket; 409 = not cancellable.
export type TicketCancelQuoteBody = { ticketId: string };

export type TicketCancelQuoteResult =
  | { status: 200; data: TicketCancelQuote }
  | { status: 400 | 401 | 404 | 409 | 500; message: string };

// ---- highlights -------------------------------------------------------

// Request/response for POST /api/mobile/highlights/playback -- the
// server-side step that builds an optimised playback rendition for a
// highlight video the app has just uploaded to Cloudinary.
export type HighlightPlaybackBody = {
  publicId: string;
  version: number;
  width?: number | null;
  height?: number | null;
  bytes?: number | null;
  durationSeconds?: number | null;
  /** Trim window set by the editor, when it is a real strict sub-range. */
  trim?: { start: number; end: number } | null;
};

export type HighlightPlaybackResult = {
  status: number;
  message?: string;
  data?: {
    /** null = the source was already within the profile; serve the original. */
    playbackUrl: string | null;
    posterUrl: string | null;
  };
};

export type DeleteHighlightResult = {
  status: 200 | 400 | 401 | 404 | 500;
  message: string;
};

// ---- place creation ----------------------------------------------------
// postPlaceCore. The cover photo is uploaded from the device first (signed
// direct upload, kind "place_photo"); its public_id/version are passed
// here. `clientRequestId` is generated once per submission and reused
// across retries so a replay returns the same place instead of a
// duplicate. Flat reply: 200 = published (carries placeId/slug); 400 =
// validation; 500 = create failed (retry-friendly).
export type { PlaceOpeningHoursInput, PlacePromotionTier, PlaceServiceInput };
export type { BookingStatus, OwnerPlaceBooking };

export type PlaceCreateBody = {
  name: string;
  categoryId: number;
  description: string;
  address: string;
  latitude: number;
  longitude: number;
  coverPublicId: string;
  coverVersion: string;
  clientRequestId: string;
  openingHours: PlaceOpeningHoursInput[];
  websiteUrl?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
  socialLinks?: Record<string, string> | null;
  services?: PlaceServiceInput[] | null;
  draftId?: string | null;
};

export type PlaceCreateResult =
  | { status: number; message?: string }
  | { status: 200; message?: string; placeId: string; slug: string };

// ---- event creation --------------------------------------------------
// postEventCore. The flyer is uploaded from the device first (signed direct
// upload, kind "event_flyer"); its public_id/version are passed here.
// Provide a single start/end range (startsAt + endsAt, ISO) OR a list of
// specific date entries (specificDates), never both. Ticketing is free, a
// single paid tier, or multiple named tiers. Flat reply: 200 = published
// (carries eventId); 400 = validation; 409 = a promo code already exists on
// this event; 500 = create failed (retry-friendly).
export type EventCreateBody = {
  /** Booked directly with the organizer (docs/architecture/book-directly.md). */
  bookDirectly?: { url: string; priceFrom: number } | null;
  title: string;
  description: string;
  category: string;
  types: string[];
  address: string;
  latitude: number;
  longitude: number;
  requireRegistration: boolean;
  /** Ignored: the server prices the event in its venue market's currency. */
  currency?: string;
  flyerPublicId: string;
  flyerVersion: string;
  clientRequestId: string;
  capacity?: number | null;
  websiteUrl?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
  specificDates?: { start: string; end: string }[] | null;
  freeEvent?: boolean;
  singleTicket?: { price: number; quantity: number | null } | null;
  multipleTickets?:
    | {
        type: string;
        price: number;
        /** Purchases on sale (a Couple counts once); null = no limit. */
        quantity: number | null;
        /** People one purchase admits (a Couple: 2). Default 1. */
        admits?: number | null;
        availableFrom?: string | null;
        availableUntil?: string | null;
        /** What the ticket includes: one line, at most 140 characters. */
        description?: string | null;
        /**
         * "open": the buyer chooses the amount from minAmount to maxAmount
         * in steps of amountStep (major units); the price is the minimum.
         * Needs the organizer's open-amount switch.
         */
        amountMode?: "fixed" | "open" | null;
        minAmount?: number | null;
        maxAmount?: number | null;
        amountStep?: number | null;
      }[]
    | null;
  /** Automatic group prices (needs the organizer's group pricing switch). */
  groupDiscounts?: GroupDiscountTierBody[] | null;
  promoCodes?:
    | {
        promoCode: string;
        discount: number;
        maximumUse: number;
        expiryDate: string;
      }[]
    | null;
  placeId?: string | null;
  // The draft being published, deleted server-side after create_event succeeds.
  draftId?: string | null;
  /** The refund policy (@abonten/core/refundPolicy); omitted = the default. */
  refundPolicy?: string | null;
  refundCutoffHours?: number | null;
  /**
   * When online sales close for each session
   * (@abonten/core/eventPurchaseEligibility): null or omitted = at its
   * start; 0, 30, 60 or 120 = that many minutes before it ends.
   */
  salesCloseBeforeEndMinutes?: number | null;
};

export type EventCreateResult =
  | { status: number; message?: string }
  | { status: 200; message?: string; eventId: string };

export type PreparedCheckoutSession = {
  checkoutSessionId: string;
  eventId: string;
  eventTitle: string;
  subtotal: number;
  discount: number;
  fee: number;
  total: number;
};

export type PreparedCheckoutPayment = {
  validSessions: PreparedCheckoutSession[];
  invalidSessionIds: string[];
  grandTotal: number;
  currency: string;
  /** What the "Use credit" switch offers; null when Rewards is off. */
  credit: CreditQuote | null;
};

// One `ticket_checkout` row joined with a slim event + ticket-type embed.
// The `*` is that table's own columns (verified — PROJECT.md §7.3); the two
// embeds are exactly the columns the route selects. `event_occurrence` under
// `event` is left loose. An index signature covers any column added to
// `ticket_checkout` later without breaking callers.
export type CheckoutSessionRow = {
  id: string;
  user_id: string | null;
  event_id: string;
  ticket_type_id: string;
  checkout_session_id: string;
  /** Tickets on the line (people). */
  quantity: number;
  /** People one purchase admits (servers before 2026-11-19 leave it out = 1). */
  admits?: number;
  group_discount_percent?: number | null;
  /** The price of one purchase. */
  unit_price: number;
  promo_code: string | null;
  discount: number;
  discounted_units: number;
  total_price: number;
  /** The buyer chose this line's amount (open-amount tickets); absent
   *  from servers before 2026-11-23. */
  open_amount?: boolean | null;
  status: string;
  occurrence_id: string | null;
  expires_at: string | null;
  created_at: string;
  updated_at: string | null;
  event: {
    title: string;
    event_code: string;
    starts_at: string | null;
    ends_at: string | null;
    event_occurrence: Record<string, unknown>[] | null;
  } | null;
  ticket_type: {
    type: string;
    currency: string;
    /** What the ticket includes; absent from servers before 2026-11-23. */
    description?: string | null;
  } | null;
  [key: string]: unknown;
};

// ---- pending-checkout basket -------------------------------------------
// Mirrors getUserPendingTicketCheckoutsCore's PendingCheckoutSession /
// PendingCheckoutSessionLine. `GET /api/mobile/checkout/pending` returns
// `ApiEnvelope<PendingCheckoutSession[]>`.

export type PendingCheckoutSessionLine = {
  ticketCheckoutId: string;
  ticketTypeId: string;
  type: string;
  /** What the ticket includes; absent from servers before 2026-11-23. */
  description?: string | null;
  /** The price of one purchase (a Couple ticket admitting two). */
  unitPrice: number;
  /** Tickets on the line (people). */
  quantity: number;
  /** People one purchase admits; absent from servers before 2026-11-19. */
  admits?: number;
  /** quantity / admits. */
  purchases?: number;
  groupDiscountPercent?: number | null;
  discount: number;
  discountedUnits: number;
  amount: number;
  currency: string;
  availableStock: number | null;
  /**
   * The buyer chose this line's amount (open-amount tickets): one ticket at
   * `amount`, not changed in the basket. Absent from older servers.
   */
  openAmount?: boolean;
};

export type PendingCheckoutSession = {
  checkoutSessionId: string;
  eventId: string;
  eventTitle: string;
  eventCode: string;
  eventDateAndTime: { date: string; time: string };
  expiresAt: string;
  promoCode: string | null;
  lines: PendingCheckoutSessionLine[];
  sessionSubtotal: number;
  /**
   * A payment already started for this checkout and not settled yet
   * ("finishing": paid, tickets still being issued). Absent from servers
   * older than 2026-11-17.
   */
  paymentInProgress?: {
    attemptId: string;
    stage: "awaiting" | "finishing";
    startedAt: string;
  } | null;
};

// ---- payment methods ---------------------------------------------------

export type PaymentMethodRow = {
  id: string;
  method_type: "momo" | "card";
  // momo: { networkCode, networkName, phone, label? }
  // card: { brand, last4, expiryMonth, expiryYear, authorizationCode, bank?, label? }
  details: Record<string, unknown>;
  is_default: boolean;
  created_at: string;
};

export type AddMomoWalletBody = {
  type: "momo";
  networkCode: string;
  networkName: string;
  phone: string;
  label?: string;
  /** The code texted by momoCode(); not needed for the caller's own verified phone. */
  code?: string;
};

// First step of saving a mobile money wallet or payout account.
export type RequestMomoCodeBody = {
  phone: string;
  use: "wallet" | "payout";
  /** A payout account's market; a wallet is always the home market's. */
  countryCode?: string;
};

export type MomoCodeData = {
  phoneE164: string;
  /** False when the number is the caller's own verified phone: save at once. */
  needsCode: boolean;
  /** Digits in the texted code (0 when none was sent). */
  codeLength: number;
};

// initCardVerificationCore result data. Open `authorizationUrl` in a
// browser session; pass `reference` back to confirmCard() once it closes.
export type CardVerificationInitData = {
  reference: string;
  accessCode: string;
  authorizationUrl: string;
};

export type MomoNetwork = { code: string; name: string };

// ---- payment attempt + verification ----------------------------------

export type CheckoutAttemptBody = {
  checkoutSessionIds: string[];
  /** A saved instrument; or `method`. Not needed when Abonten Credit covers the whole order. */
  paymentMethodId?: string | null;
  /** A way to pay on the provider's page, from payments.options(). */
  method?: string | null;
  useCredit?: boolean;
};

export type {
  AvailablePaymentMethod,
  CheckoutPaymentOptions,
  SavedInstrumentOption,
} from "@abonten/types/paymentOptionsType";

/**
 * How the client continues after the server started a payment, for any
 * provider: an in-page popup (Paystack inline), a hosted page to open
 * (Stripe Checkout), or a direct charge the person approves on their phone.
 */
export type PaymentInit =
  | {
      mode: "popup";
      provider: string;
      reference: string;
      accessCode: string;
      authorizationUrl: string;
      publicKey: string | null;
    }
  | {
      mode: "redirect";
      provider: string;
      reference: string;
      url: string;
    }
  | {
      mode: "direct";
      provider: string;
      reference: string;
      chargeStatus: string;
      displayMessage?: string;
    };

export type CheckoutAttemptResult =
  | {
      status: 200;
      data: {
        paymentGroupId: string;
        // payment_attempt rows — only `id` is read by the app
        attempts: { id: string }[];
        /** null when credit paid for everything. */
        payment: PaymentInit | null;
        credit: { appliedMinor: number; cashMinor: number } | null;
        /** Credit-only orders are finalized immediately; this is the outcome. */
        verification: VerifyPaymentResult | null;
      };
    }
  | { status: 400 | 401 | 404 | 500; message: string }
  | { status: 409; message: string; invalidSessionIds: string[] };

export type VerifyPaymentResult =
  | { status: 200; data: { finalized: "succeeded" } }
  | {
      status: 202;
      data: { finalized: "pending" | "already_processing" };
      message?: string;
    }
  | { status: 400; data: { finalized: "failed" }; message: string }
  | {
      status: 207;
      data: { finalized: "fulfillment_failed"; paymentAttemptId: string };
      message: string;
    }
  | { status: 401 | 403 | 404 | 500; message: string };

export type SubmitChargeOtpResult =
  | { status: 200; data: { chargeStatus: string } }
  | { status: 400 | 401 | 403 | 404 | 500; message: string };

// ---- organizer (read-only surfaces) ----------------------------------

export type OrganizerDashboardPeriod = "today" | "7d" | "30d" | "all";

// One row of get_organizer_dashboard_overview, one per sales currency (plus
// a single all-zero row when the organizer has no paid checkouts yet). The
// *_events_count columns are identical on every row. PostgREST can serialise
// the bigint columns as strings, so the app coerces with Number() on read.
export type OrganizerOverviewRow = {
  currency: string | null;
  gross_sales: number;
  total_discount: number;
  distinct_purchasers: number;
  paid_orders: number;
  tickets_sold: number;
  tickets_cancelled: number;
  registrations: number;
  active_events_count: number;
  upcoming_events_count: number;
  total_events_count: number;
};

export type OrganizerOverviewResult =
  | {
      status: 200;
      data: {
        current: OrganizerOverviewRow[];
        previous: OrganizerOverviewRow[] | null;
      };
    }
  | { status: 401 | 500; message: string };

export type OrganizerFinanceResult =
  | { status: 200; data: OrganizerFinanceOverviewRow[] }
  | { status: 401 | 500; message: string };

// ---- organizer dashboard widgets (read-only) ------------------------
//
// One aggregate call feeds every widget below the overview cards, mirroring
// the web Dashboard's five getOrganizer* section actions. The underlying
// get_organizer_* RPCs are read back from a jsonb document and PostgREST can serialise
// their bigint/numeric columns as strings, so the mobile screen coerces
// every numeric field with Number() on read.

export type DashboardBucket = "hour" | "day" | "month";

export type OrganizerTimelineRow = {
  bucket_start: string;
  gross: number | string;
  orders: number | string;
  [key: string]: unknown;
};

export type OrganizerPerformanceRow = {
  event_id: string;
  title: string | null;
  starts_at: string | null;
  status: string | null;
  currency: string | null;
  revenue: number | string;
  tickets_sold: number | string;
  [key: string]: unknown;
};

export type OrganizerUpcomingRow = {
  event_id: string;
  title: string | null;
  next_occurrence_starts_at: string | null;
  status: string | null;
  tickets_sold: number | string;
  capacity: number | string | null;
  [key: string]: unknown;
};

export type OrganizerAttentionRow = {
  event_id: string;
  event_title: string | null;
  message: string;
  rule_type: string;
  [key: string]: unknown;
};

export type OrganizerActivityRow = {
  event_id: string;
  event_title: string | null;
  activity_type: string;
  occurred_at: string;
  [key: string]: unknown;
};

export type OrganizerDashboardWidgets = {
  timeline: { rows: OrganizerTimelineRow[]; bucket: DashboardBucket };
  performance: OrganizerPerformanceRow[];
  upcoming: OrganizerUpcomingRow[];
  attention: OrganizerAttentionRow[];
  activity: OrganizerActivityRow[];
  // The KPI cards, in the same payload. Present since the route moved to
  // the single get_organizer_dashboard round trip; optional so an app
  // build talking to an older deploy keeps working via overview().
  overview?: {
    current: OrganizerOverviewRow[];
    previous: OrganizerOverviewRow[] | null;
  };
};

export type OrganizerDashboardWidgetsResult =
  | { status: 200; data: OrganizerDashboardWidgets }
  | { status: 401 | 500; message: string };

// ---- event drafts (save-as-draft for the create wizard) ------------
//
// Structural mirror of @abonten/validation eventDraftPayloadSchema — the
// routes re-validate with the real Zod schema (its date fields use
// z.coerce.date()), so this stays dependency-free. Every date field is an
// ISO string: JSON transport never carries a Date.

export type EventDraftDateRange = { from?: string; to?: string };
export type EventDraftDateEntry = { start: string; end: string };
export type EventDraftTicket = {
  category?: string;
  price: number;
  quantity?: number | null;
  /** People one purchase admits (a Couple: 2). */
  admits?: number | null;
  availableFrom?: string;
  availableUntil?: string;
  /** What the ticket includes (@abonten/core/ticketTypeNote). */
  description?: string | null;
  /** The buyer chooses the amount (@abonten/core/openAmountTickets). */
  amountMode?: "fixed" | "open" | null;
  minAmount?: number | null;
  maxAmount?: number | null;
  amountStep?: number | null;
};
export type EventDraftPromoCode = {
  promoCode: string;
  discount: number;
  maximumUse: number;
  expiryDate: string;
};
export type EventDraftReceivingAccount = {
  name?: string;
  email?: string;
  phone?: string;
  bankName?: string;
  branch?: string;
  bankAccountNumber?: string;
};
export type EventDraftPayload = {
  /** Booked directly with the organizer (docs/architecture/book-directly.md). */
  bookingUrl?: string;
  bookingPriceFrom?: number | null;
  title?: string;
  description?: string;
  websiteUrl?: string;
  capacity?: number;
  category?: string;
  types?: string[];
  address?: string;
  latitude?: number;
  longitude?: number;
  dateType?: "single" | "specific";
  singleDateRange?: EventDraftDateRange;
  multipleDates?: EventDraftDateEntry[];
  ticket?: string | null;
  singleTicket?: number | null;
  singleTicketQuantity?: number | null;
  multipleTickets?: EventDraftTicket[];
  groupDiscounts?: GroupDiscountTierBody[];
  promoCodes?: EventDraftPromoCode[];
  requireRegistration?: boolean;
  featured?: boolean;
  paymentOption?: string | null;
  selectedNetwork?: string | null;
  receivingAccountDetails?: EventDraftReceivingAccount;
  currency?: string | null;
  /** The refund-policy choice (@abonten/core/refundPolicy refundPolicyChoice). */
  refundPolicy?: string;
  /** When sales close, as a choice (@abonten/core/eventPurchaseEligibility salesCloseChoice). */
  salesClose?: string;
};

export type EventDraftListItem = {
  id: string;
  title: string | null;
  updatedAt: string;
  expiresAt: string;
  flyerPublicId: string | null;
  flyerVersion: string | null;
};

export type EventDraftDetail = {
  id: string;
  updatedAt: string;
  expiresAt: string;
  payload: EventDraftPayload;
  flyerPublicId: string | null;
  flyerVersion: string | null;
};

export type EventDraftsListResult =
  | { status: 200; data: EventDraftListItem[] }
  | { status: 401 | 500; message: string; data?: EventDraftListItem[] };

export type EventDraftDetailResult =
  | { status: 200; data: EventDraftDetail }
  | { status: 401 | 404 | 410 | 500; message: string };

export type SaveEventDraftBody = {
  draftId?: string;
  payload: EventDraftPayload;
  expectedUpdatedAt?: string;
  flyerPublicId?: string;
  flyerVersion?: string;
};

export type SaveEventDraftResult =
  | {
      status: 200;
      message: string;
      data: { draftId: string; updatedAt?: string };
    }
  | { status: 400 | 401 | 404 | 409 | 500; message: string };

export type DeleteEventDraftResult = {
  status: 200 | 401 | 404 | 500;
  message: string;
};

// ---- place drafts (save-as-draft for the place create wizard) ------
//
// Structural mirror of @abonten/validation placeDraftPayloadSchema (no date
// fields, so this is fully concrete). The routes re-validate with the real
// Zod schema. openingHours rows reuse PlaceOpeningHoursInput.

export type PlaceDraftService = {
  name?: string;
  description?: string;
  price?: number;
  priceUnit?: string;
  showPrice?: boolean;
};

export type PlaceDraftPayload = {
  name?: string;
  description?: string;
  categoryId?: number;
  address?: string;
  latitude?: number;
  longitude?: number;
  websiteUrl?: string;
  phone?: string;
  whatsapp?: string;
  socialLinks?: Record<string, string>;
  openingHours?: PlaceOpeningHoursInput[];
  services?: PlaceDraftService[];
};

export type PlaceDraftListItem = {
  id: string;
  title: string | null;
  updatedAt: string;
  expiresAt: string;
  coverPublicId: string | null;
  coverVersion: string | null;
};

export type PlaceDraftDetail = {
  id: string;
  updatedAt: string;
  expiresAt: string;
  payload: PlaceDraftPayload;
  coverPublicId: string | null;
  coverVersion: string | null;
};

export type PlaceDraftsListResult =
  | { status: 200; data: PlaceDraftListItem[] }
  | { status: 401 | 500; message: string; data?: PlaceDraftListItem[] };

export type PlaceDraftDetailResult =
  | { status: 200; data: PlaceDraftDetail }
  | { status: 401 | 404 | 410 | 500; message: string };

export type SavePlaceDraftBody = {
  draftId?: string;
  payload: PlaceDraftPayload;
  expectedUpdatedAt?: string;
  coverPublicId?: string;
  coverVersion?: string;
};

export type SavePlaceDraftResult =
  | {
      status: 200;
      message: string;
      data: { draftId: string; updatedAt?: string };
    }
  | { status: 400 | 401 | 404 | 409 | 500; message: string };

export type DeletePlaceDraftResult = {
  status: 200 | 401 | 404 | 500;
  message: string;
};

// ---- event insights (per-event analytics, read-only) ----------------
//
// The underlying get_event_*_analytics RPCs are typed in @abonten/types/eventAnalytics; the
// PostgREST layer can serialise their bigint/numeric columns as strings, so
// the mobile screen coerces every numeric field with Number() on read (same
// convention as OrganizerOverviewRow above).

export type EventInsightsOverview = {
  event_title: string | null;
  starts_at: string | null;
  ends_at: string | null;
  require_registration: boolean;
  capacity: number | null;
  currency: string | null;
  tickets_sold: number;
  tickets_cancelled: number;
  gross_sales: number;
  total_discount: number;
  promo_purchase_count: number;
  distinct_attendees: number;
  capacity_remaining: number | null;
  /** Times the event's page was opened, website and app (since 2026-10-18;
   *  absent from an older server). */
  page_views?: number;
  /** Of which in the app. */
  app_page_views?: number;
};

export type EventInsightsFinance = {
  currency: string;
  ticketSales: number;
  platformFee: number;
  refunds: number;
  netSales: number;
  pendingRefunds: number;
  completedRefunds: number;
  refundRequestCount: number;
  /** Promoter commissions net of reversals (Rewards Phase 8), ≤ 0. */
  promoterCommissions?: number;
  organizerEarnings: number;
  settled: boolean;
};

export type EventInsightsTicketTypeRow = {
  ticket_type_id: string;
  type: string;
  sold: number;
  quantity_capacity: number | null;
  percent_sold: number | null;
  price: number;
  currency: string | null;
  revenue: number;
  cancelled: number;
};

export type EventInsightsPromoRow = {
  promo_code: string;
  orders: number;
  units_discounted: number;
  total_discount: number;
};

export type EventInsightsDateRow = {
  occurrence_id: string | null;
  starts_at: string | null;
  ends_at: string | null;
  tickets_sold: number;
  tickets_cancelled: number;
};

export type EventInsightsReturning = {
  returning_count: number;
  first_time_count: number;
};

export type EventInsightsResult =
  | {
      status: 200;
      data: {
        overview: EventInsightsOverview | null;
        finance: EventInsightsFinance | null;
        ticketTypes: EventInsightsTicketTypeRow[];
        promos: EventInsightsPromoRow[];
        dates: { rows: EventInsightsDateRow[]; hasOccurrences: boolean };
        returning: EventInsightsReturning;
      };
    }
  | { status: 401 | 403 | 500; message: string };

// ---- per-event edit (core, non-ticketing fields) --------------------

export type EventForEditData = {
  id: string;
  title: string;
  /** The event's market currency, zone and country (fixed at creation). */
  currency: string;
  timezone: string;
  country_code: string;
  description: string;
  address: { full_address?: string } | null;
  capacity: number | null;
  website_url: string | null;
  event_category: string | null;
  event_type: string[] | string | null;
  require_registration: boolean | null;
  /** Booked directly with the organizer (absent from an older server). */
  booking_url?: string | null;
  booking_price_from?: number | null;
  featured: boolean | null;
  /** @abonten/core/refundPolicy (absent from an older server). */
  refund_policy?: string | null;
  refund_cutoff_hours?: number | null;
  /** @abonten/core/eventPurchaseEligibility (absent from an older server). */
  sales_close_before_end_minutes?: number | null;
  starts_at: string | null;
  ends_at: string | null;
  flyer_public_id: string;
  flyer_version: string;
  event_occurrence: { id: string; starts_at: string; ends_at: string }[] | null;
  ticket_type:
    | {
        id: string;
        type: string;
        price: number;
        /** Purchases left (a Couple counts once). */
        quantity: number | null;
        /** People one purchase admits; absent from servers before 2026-11-19. */
        admits?: number;
        currency: string | null;
        available_from: string | null;
        available_until: string | null;
        /** What the ticket includes; absent from servers before 2026-11-23. */
        description?: string | null;
        /**
         * "open": the buyer chooses the amount from min_amount to max_amount
         * in steps of amount_step (major units); absent before the
         * open-amount release (= "fixed").
         */
        amount_mode?: "fixed" | "open";
        min_amount?: number | null;
        max_amount?: number | null;
        amount_step?: number | null;
      }[]
    | null;
  /** Automatic group prices, smallest group first. */
  event_group_discount?: { min_tickets: number; percent_off: number }[] | null;
  /** Group tickets and group prices are switched on for this organizer. */
  group_pricing_enabled?: boolean;
  /** Ticket types whose amount the buyer chooses are switched on. */
  open_amount_enabled?: boolean;
};

export type EventEditContextResult =
  | {
      status: 200;
      data: { event: EventForEditData; hasConfirmedParticipation: boolean };
    }
  | { status: 401 | 404 | 500; message: string };

export type UpdateEventBody = {
  title: string;
  description: string;
  address: string;
  latitude: number;
  longitude: number;
  category: string;
  types: string[];
  /** require_registration */
  checked: boolean;
  capacity?: number | null;
  websiteUrl?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
  specificDates?: { start: string; end: string }[] | null;
  /** Omit both to keep the current flyer. */
  flyerPublicId?: string | null;
  flyerVersion?: string | null;
  /** The refund policy (@abonten/core/refundPolicy); omit to keep it. */
  refundPolicy?: string | null;
  refundCutoffHours?: number | null;
  /**
   * When online sales close (@abonten/core/eventPurchaseEligibility):
   * null = at the start, 0/30/60/120 = minutes before the end; omit to
   * keep it.
   */
  salesCloseBeforeEndMinutes?: number | null;
};

export type UpdateEventResult =
  | { status: 200; message?: string; eventCode?: string }
  | { status: 400 | 401 | 404 | 409 | 500; message: string };

// The event's ticket types, replaced wholesale. Editable only until the
// event's first confirmed ticket (409 after — hasConfirmedParticipation).
// Free, a single paid tier, or multiple named tiers — mirrors EventCreateBody.
export type UpdateEventTicketTypesBody = {
  /** Booked directly with the organizer (docs/architecture/book-directly.md). */
  bookDirectly?: { url: string; priceFrom: number } | null;
  currency?: string | null;
  freeEvent?: boolean;
  singleTicket?: { price: number; quantity: number | null } | null;
  multipleTickets?:
    | {
        type: string;
        price: number;
        /** Purchases on sale (a Couple counts once); null = no limit. */
        quantity: number | null;
        /** People one purchase admits (a Couple: 2). Default 1. */
        admits?: number | null;
        availableFrom?: string | null;
        availableUntil?: string | null;
        /** What the ticket includes: one line, at most 140 characters. */
        description?: string | null;
        /**
         * "open": the buyer chooses the amount from minAmount to maxAmount
         * in steps of amountStep (major units); the price is the minimum.
         * Needs the organizer's open-amount switch.
         */
        amountMode?: "fixed" | "open" | null;
        minAmount?: number | null;
        maxAmount?: number | null;
        amountStep?: number | null;
      }[]
    | null;
};

export type UpdateEventTicketTypesResult =
  | { status: 200; message?: string }
  | { status: 400 | 401 | 403 | 404 | 409 | 500; message: string };

/**
 * What each ticket type includes, changed on its own (allowed after the
 * first sale). Only the listed types change; null clears a note.
 */
export type UpdateTicketTypeNotesBody = {
  notes: { ticketTypeId: string; description: string | null }[];
};

export type UpdateTicketTypeNotesResult =
  | { status: 200; message: string }
  | { status: 400 | 401 | 403 | 404 | 500; message: string };

// ---- runs of shows ------------------------------------------------------
// A run is a series of events, one per show, made from a listing
// (docs/architecture/show-runs.md). POST .../shows adds shows (a weekly
// pattern or dates, at most 60 a request) or, with separate, makes one
// separate copy. `get_event_shows` (a public RPC) lists a run's shows.

export type ShowRunSlotBody = { weekday: number; time: string };

export type AddEventShowsBody = {
  rule?: {
    fromDate: string;
    untilDate: string;
    slots: ShowRunSlotBody[];
    durationMinutes: number;
  } | null;
  shows?: { startsAt: string; endsAt: string }[] | null;
  separate?: boolean;
  /** Another venue in the same country (a tour): a place, or an address. */
  venue?: ShowVenueBody | null;
  clientRequestId: string;
};

export type ShowVenueBody =
  | { placeId: string }
  | { address: string; latitude: number; longitude: number };

export type AddEventShowsResult =
  | {
      status: 200;
      message?: string;
      data: {
        shows: { id: string; eventCode: string; startsAt: string }[];
        skipped: number;
      };
    }
  | { status: 400 | 401 | 403 | 404 | 409 | 500; message: string };

/** One of the account's other runs that could join this listing's run. */
export type JoinableRun = {
  eventId: string;
  title: string;
  showCount: number;
  firstStartsAt: string | null;
  lastStartsAt: string | null;
  timezone: string;
};
export type JoinableRunsResult =
  | { status: 200; message?: string; data: JoinableRun[] }
  | { status: 400 | 401 | 403 | 404 | 500; message: string };
export type JoinEventRunsBody = { otherEventId: string };
export type JoinEventRunsResult =
  | { status: 200; message: string; data: { shows: number } }
  | { status: 400 | 401 | 403 | 404 | 409 | 500; message: string };

export type EventShow = {
  id: string;
  event_code: string;
  starts_at: string;
  ends_at: string;
  timezone: string;
  status: string;
  seats_left: number | null;
  sold_out: boolean;
  /** The show's venue (a tour plays several): a listed place, if any. */
  place_id: string | null;
  venue_name: string | null;
  venue_address: string | null;
  city: string | null;
  /** Postponed with no new date yet. */
  postponed: boolean;
};

// ---- complimentary tickets ------------------------------------------------
// Free tickets an organizer gives a named person (an account, by username
// or phone); real tickets, counted against stock and seats, no payment.

export type GiveComplimentaryTicketsBody = {
  ticketTypeId: string;
  /** Purchases of the type (a Couple counts once). */
  quantity: number;
  occurrenceId?: string | null;
  target:
    | { kind: "username"; username: string }
    | { kind: "phone"; phone: string };
  note?: string | null;
};

export type GiveComplimentaryTicketsResult =
  | { status: 200; message?: string; data: { tickets: number } }
  | { status: 400 | 401 | 403 | 404 | 409 | 500; message: string };

// ---- event photos -------------------------------------------------------
// Up to 8 photos besides the flyer, each about this event or from a past
// edition, shown only on the event page (docs/architecture/event-photos.md).

export type EventPhotoKind = "event" | "past_edition";

export type EventPhotoItem = {
  publicId: string;
  version: string;
  kind: EventPhotoKind;
  width: number | null;
  height: number | null;
};

export type SaveEventPhotosBody = {
  /** The whole list, in the order to show it. */
  photos: {
    publicId: string;
    version: string;
    kind: EventPhotoKind;
    width?: number | null;
    height?: number | null;
  }[];
  /** Needed when adding a photo: the person may use it. */
  rightsConfirmed?: boolean;
};

export type EventPhotosResult = ApiEnvelope<EventPhotoItem[]>;

/** A Field Ops member's view: the photos and the ones they added (may remove). */
export type FieldOpsEventPhotosResult = ApiEnvelope<{
  photos: EventPhotoItem[];
  removable: string[];
}>;

// ---- "Last time": an event's previous edition --------------------------
// (docs/architecture/event-videos-and-last-time.md)

export type PreviousEditionOption = {
  id: string;
  title: string;
  eventCode: string;
  startsAt: string | null;
  timezone: string | null;
};

export type PreviousEditionChoiceResult = ApiEnvelope<{
  current: string | null;
  options: PreviousEditionOption[];
}>;

export type SetPreviousEditionResult = ApiEnvelope<{
  previousEditionId: string | null;
}>;

// ---- passes for several shows -------------------------------------------
// A pass is a ticket type sold on every show of a run (pass_shows = N): the
// ticket bought admits to its show and lets its holder choose N - 1 other
// shows, each a ticket of its own (docs/architecture/show-passes.md).

export type AddShowPassBody = {
  name: string;
  /** Shows the pass covers, the one it is bought for included (2-30). */
  shows: number;
  /** In the event's currency, major units. */
  price: number;
  /** Passes each show takes; null = no limit of its own. */
  quantity: number | null;
};

export type AddShowPassResult =
  | { status: 200; message?: string; data: { added: number; skipped: number } }
  | { status: 400 | 401 | 403 | 404 | 409 | 500; message: string };

export type ShowPassShow = {
  eventId: string;
  eventCode: string;
  startsAt: string;
  endsAt: string | null;
  timezone: string;
  status: string;
  isBoughtShow: boolean;
  ticketId: string | null;
  ticketStatus: string | null;
  hasPass: boolean;
  /** Places left for passes at this show; null = no limit. */
  passesLeft: number | null;
  started: boolean;
};

export type ShowPassState = {
  passTicketId: string;
  passStatus: string;
  name: string;
  showsTotal: number;
  showsUsed: number;
  boughtEventId: string;
  shows: ShowPassShow[];
};

export type ShowPassResult =
  | { status: 200; message?: string; data: ShowPassState }
  | { status: 401 | 404 | 500; message: string };

export type ClaimShowPassBody = { eventId: string };

export type ClaimShowPassResult =
  | { status: 200; message?: string; data: { ticketId: string } }
  | { status: 400 | 401 | 403 | 404 | 409 | 500; message: string };

// ---- the amount paid on a ticket someone sent you ----------------------
// docs/architecture/open-amount-tickets.md. The holder's own session cannot
// read the buyer's checkout line, so the server reads the amount the buyer
// chose for the person who holds the ticket now. null: a fixed-price
// ticket, or one this person does not hold.
export type HeldTicketPaidAmountResult =
  | {
      status: 200;
      message?: string;
      data: { paidAmount: { amount: number; currency: string } | null };
    }
  | { status: 400 | 401 | 500; message: string };

// ---- moving an event ----------------------------------------------------
// docs/architecture/event-reschedule.md. The organizer moves a published
// event that has not started (or a postponed one) to a new date, a new
// venue or both, moves one date of an event with several dates, or
// postpones it with no new date yet, with a message; every holder is told
// and may keep their tickets or give them back (ticket price and service
// fee) until refundUntil (while postponed: until the new date is set).

export type RescheduleDate = {
  id: string;
  startsAt: string;
  endsAt: string;
  moves: number;
};

export type RescheduleSetup = {
  blocked: "not_published" | "started" | "too_many" | null;
  moves: number;
  maxMoves: number;
  holders: number;
  title: string;
  startsAt: string | null;
  endsAt: string | null;
  timezone: string;
  /** Postponed and waiting for its new date (since when). */
  postponedAt: string | null;
  canPostpone: boolean;
  /** A seating plan: the venue can't change. */
  seated: boolean;
  venue: string | null;
  /** An event with several dates: those still to come. */
  dates: RescheduleDate[];
};

export type RescheduleSetupResult =
  | { status: 200; message?: string; data: RescheduleSetup }
  | { status: 401 | 403 | 404 | 500; message: string };

export type RescheduleEventBody = {
  /** "Postponed, new date to come" (no date, no venue). */
  postpone?: boolean;
  /** One date of an event with several dates. */
  occurrenceId?: string | null;
  /** Instants, or wall-clock times in the venue's zone. */
  startsAt?: string | null;
  endsAt?: string | null;
  /** A new venue in the same country. */
  venue?: ShowVenueBody | null;
  message: string;
};

export type RescheduleEventResult =
  | {
      status: 200;
      message: string;
      data: {
        rescheduleId: string;
        holders: number;
        /** Null after a postponement (open until the new date is set). */
        refundUntil: string | null;
      };
    }
  | { status: 400 | 401 | 403 | 404 | 409 | 500; message: string };

export type HolderReschedule = {
  rescheduleId: string;
  eventId: string;
  title: string;
  kind: "move" | "postpone";
  /** The date of several that moved; null when the whole event moved. */
  occurrenceId: string | null;
  previousStartsAt: string;
  /** Null while postponed. */
  startsAt: string | null;
  endsAt: string | null;
  timezone: string;
  /** The new venue, when it changed. */
  venue: string | null;
  previousVenue: string | null;
  /** The event is postponed now. */
  postponed: boolean;
  message: string;
  /** Null while postponed (open until the new date is set). */
  refundUntil: string | null;
  refundOpen: boolean;
  choice: "keep" | "refund" | null;
  activeTickets: number;
  refund: { cashMinor: number; creditMinor: number; currency: string } | null;
  refundBlocked: string | null;
};

export type HolderRescheduleResult =
  | { status: 200; message?: string; data: HolderReschedule | null }
  | { status: 401 | 500; message: string };

export type RescheduleChoiceResult = { status: number; message: string };

// ---- group prices -------------------------------------------------------
// An event's automatic group prices ("10 or more tickets: 10% off"), up to
// three, a bigger group always getting more off. Editable any time (a
// checkout is priced when it is made). PUT .../group-prices replaces them;
// an empty list removes them. 403 = not switched on for this organizer.

export type GroupDiscountTierBody = { minTickets: number; percentOff: number };

export type SetEventGroupPricesBody = { tiers: GroupDiscountTierBody[] };

export type SetEventGroupPricesResult =
  | { status: 200; message?: string; data: GroupDiscountTierBody[] }
  | { status: 400 | 401 | 403 | 404 | 409 | 500; message: string };

// ---- per-event promotion (paid "Feature this event") ----------------

export type EventPromotionContext = {
  tiers: EventPromotionTier[];
  currentPromotion: { ends_at: string; tierLabel: string | null } | null;
  eligibility: {
    eventStatus: string | null;
    ended: boolean;
    soldOut: boolean;
  };
};

export type EventPromotionContextResult =
  | { status: 200; data: EventPromotionContext }
  | { status: 401 | 403 | 404 | 500; message: string };

export type PromoteEventResult =
  | {
      status: 200;
      data: {
        checkoutId: string;
        tierLabel: string;
        amount: number;
        currency: string;
      };
    }
  | { status: 400 | 401 | 403 | 404 | 500; message: string };

// Same discriminated Paystack shape the ticket checkout attempt returns; the
// screen opens `authorizationUrl` (popup) or approves on-device (direct),
// then polls the shared /api/mobile/payments/verify.
export type PromotionPaymentAttemptResult =
  | {
      status: 200;
      data: {
        attempt: {
          id: string;
          status: string;
          amount: number;
          currency: string;
        };
        /** null when Abonten Credit paid for everything. */
        payment: PaymentInit | null;
        credit: { appliedMinor: number; cashMinor: number } | null;
        /** Set for credit-only orders, which are finalized immediately. */
        verification: VerifyPaymentResult | null;
      };
    }
  | { status: 400 | 401 | 404 | 409 | 410 | 500; message: string };

// ---- per-event attendee list + check-in ----------------------------

// One row of the attendee list. `auth` carries the real account contact
// (email / phone), merged in server-side because auth.users can't be
// PostgREST-embedded. `ticket.status === "used"` means checked in.
export type AttendanceRow = {
  id: string;
  user_id: string;
  status: string;
  ticket_id: string | null;
  created_at: string;
  user_info: { username: string | null; full_name: string | null } | null;
  ticket_type: {
    type: string | null;
    price: number | null;
    currency: string | null;
  } | null;
  ticket: {
    status: string | null;
    used_at: string | null;
    /** An assigned seat ("Stalls · C12"); absent before 2026-11-19. */
    seat_number?: string | null;
    /** { complimentary: true } for a ticket the organizer gave away. */
    metadata?: unknown;
  } | null;
  auth: { email: string | null; phone: string | null } | null;
};

/**
 * What the door shows after a scan (absent from servers before the
 * open-amount release): the type and its note, and for a ticket whose
 * amount the buyer chose the amount paid, so staff load that many credits.
 */
export type CheckedInTicket = {
  /** The type's name as stored (FREE / SINGLE TICKET are codes). */
  type: string | null;
  note: string | null;
  /** Major units; null for a fixed-price ticket. */
  paidAmount: { amount: number; currency: string } | null;
};

export type CheckInTicketResult =
  | {
      status: 200;
      message: string;
      eventId?: string | null;
      ticket?: CheckedInTicket;
    }
  | { status: 400 | 401 | 403 | 404 | 500; message: string };

// ---- per-event promo-code management ------------------------------------

// One promo code as the manage list shows it. Promo codes are created only
// at event-creation time (the wizard's Promos step) — this surface edits
// the terms of an existing code or removes it, mirroring the web
// ManagePromoCodesModal.
export type EventPromoCode = {
  id: string;
  promoCode: string;
  discountPercentage: number | null;
  maxUses: number | null;
  timesUsed: number;
  expiresAt: string | null;
  isActive: boolean;
  createdAt: string;
};

export type EventPromoCodesResult =
  | {
      status: 200;
      message: string;
      data: EventPromoCode[];
      /** A free event takes no new codes (older servers leave it out). */
      freeEvent?: boolean;
    }
  | { status: 401 | 403 | 500; message: string; data: EventPromoCode[] };

// A new code on an event that already exists.
export type CreatePromoCodeBody = {
  promoCode: string;
  /** Whole percent, 1–100. */
  discountPercentage: number;
  /** null = no limit. */
  maxUses: number | null;
  /** ISO string; the day counts in the event's own calendar. */
  expiresAt: string;
};

export type CreatePromoCodeResult =
  | { status: 200; message: string }
  | { status: 400 | 401 | 403 | 409 | 500; message: string };

// Only the terms change — never the code text or the event it belongs to.
export type UpdatePromoCodeBody = {
  promoCodeId: string;
  discountPercentage: number;
  maxUses: number | null;
  /** ISO string. */
  expiresAt: string;
  isActive: boolean;
};

export type UpdatePromoCodeResult =
  | { status: 200; message: string }
  | { status: 400 | 401 | 403 | 404 | 500; message: string };

// `deactivatedOnly: true` means the code had already been redeemed, so it
// was deactivated (history preserved) rather than hard-deleted.
export type DeletePromoCodeResult =
  | { status: 200; message: string; deactivatedOnly?: boolean }
  | { status: 400 | 401 | 403 | 404 | 500; message: string };

// ---- per-place management ---------------------------------------------

// A place as the owner's "My places" list shows it — the place row plus
// its joined category. Untyped like every other joined Supabase row in
// this repo; read the fields the list needs.
export type OrganizerPlaceRow = {
  id: string;
  name: string;
  cover_public_id: string | null;
  cover_version: string | null;
  status: string | null;
  temporary_status: string | null;
  place_category: { name: string | null; slug: string | null } | null;
  // biome-ignore lint/suspicious/noExplicitAny: address + other columns vary; consumers read what they need
  [key: string]: any;
};

// Owner-only stat counts for one place. Keys are optional — a place with
// no analytics yet returns `{ favorites: 0, reviews: 0 }`.
export type PlaceInsights = {
  view?: number;
  direction_click?: number;
  phone_click?: number;
  whatsapp_click?: number;
  favorites?: number;
  reviews?: number;
  [key: string]: number | undefined;
};

export type PlaceInsightsResult =
  | { status: 200; data: PlaceInsights }
  | { status: 401 | 404 | 500; message: string };

export type PlaceTemporaryStatus =
  | "temporarily_closed"
  | "permanently_closed"
  | null;

// Everything to prefill the per-place management forms — the mobile echo of
// what manage/places/[placeId]/page.tsx assembles: the editable place row,
// weekly hours, special dates, and services.
export type PlaceManageContext = {
  place: {
    id: string;
    name: string;
    description: string;
    category_id: number;
    website_url: string | null;
    phone: string | null;
    whatsapp: string | null;
    social_links: Record<string, string> | null;
    address: { full_address?: string } | null;
    cover_public_id: string | null;
    cover_version: string | null;
    temporary_status: PlaceTemporaryStatus;
    temporary_status_note: string | null;
    /** The place's zone; absent from servers before 2026-11-23. */
    timezone?: string | null;
  };
  openingHours: {
    day_of_week: number;
    open_time: string | null;
    close_time: string | null;
    is_closed: boolean;
  }[];
  /** Special dates from today on; absent from servers before 2026-11-23. */
  specialHours?: PlaceSpecialHoursRow[];
  services: {
    id: string;
    name: string;
    description: string | null;
    price: number | null;
    price_unit: string | null;
    show_price: boolean;
    position: number;
  }[];
  photos: {
    id: string;
    public_id: string;
    version: string;
    position: number;
  }[];
};

export type PlaceManageContextResult =
  | { status: 200; data: PlaceManageContext }
  | { status: 401 | 403 | 404 | 500; message: string };

// Core, non-structural fields only — hours / services / the photo gallery
// have their own endpoints. Omit both cover fields to keep the current
// cover photo.
export type UpdatePlaceBody = {
  name: string;
  description: string;
  categoryId: number;
  address: string;
  latitude: number;
  longitude: number;
  websiteUrl?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
  socialLinks?: Record<string, string> | null;
  coverPublicId?: string | null;
  coverVersion?: string | null;
};

export type UpdatePlaceResult =
  | { status: 200; message: string }
  | { status: 400 | 401 | 403 | 404 | 500; message: string };

export type SetPlaceStatusBody = {
  status: PlaceTemporaryStatus;
  note?: string | null;
};

// Shared by the hours PUT and the status POST — both just report success.
export type PlaceHoursStatusResult =
  | { status: 200; message: string }
  | { status: 400 | 401 | 403 | 404 | 500; message: string };

// ---- special dates (holidays) in a place's hours -------------------------
// place_special_hours (PROJECT.md §90): one row per date of the place's own
// calendar, replacing that date's weekday hours.

export type PlaceSpecialHoursRow = {
  id: string;
  /** "yyyy-mm-dd" on the place's calendar. */
  special_date: string;
  open_time: string | null;
  close_time: string | null;
  is_closed: boolean;
  label: string | null;
};

/** Adds a special date, or replaces the one already set for that date. */
export type AddPlaceSpecialHoursBody = {
  date: string;
  isClosed: boolean;
  /** "HH:MM"; left out when closed. */
  openTime?: string | null;
  closeTime?: string | null;
  label?: string | null;
};

export type PlaceSpecialHoursResult =
  | { status: 200; message: string; data?: PlaceSpecialHoursRow }
  | { status: 400 | 401 | 403 | 404 | 409 | 500; message: string };

// One `place_service` row as the manage context returns it.
export type PlaceServiceRow = PlaceManageContext["services"][number];

export type AddPlaceServiceBody = {
  name: string;
  description?: string | null;
  price?: number | null;
  priceUnit?: string | null;
  showPrice: boolean;
};

// `null` clears a field; an omitted key leaves it unchanged.
export type UpdatePlaceServiceBody = {
  name?: string;
  description?: string | null;
  price?: number | null;
  priceUnit?: string | null;
  showPrice?: boolean;
};

// add / update / remove all report success the same way.
export type PlaceServiceResult =
  | { status: 200; message: string; data?: PlaceServiceRow }
  | { status: 400 | 401 | 403 | 404 | 500; message: string };

// One `place_photo` gallery row as the manage context returns it.
export type PlacePhotoRow = PlaceManageContext["photos"][number];

// The bytes are uploaded straight to Cloudinary first (kind "place_photo");
// this just records the resulting public id + version.
export type AddPlacePhotoBody = {
  publicId: string;
  version: string;
};

// add / reorder / remove all report success the same way.
export type PlacePhotoResult =
  | { status: 200; message: string; data?: PlacePhotoRow }
  | { status: 400 | 401 | 403 | 404 | 500; message: string };

// ---- per-place bookings + reviews (owner management tabs) -----------

// Accept is a direct action; Decline is confirmed first (web mirrors this
// with a ConfirmDeleteModal). Only `pending` bookings are respondable.
export type RespondToPlaceBookingBody = {
  bookingId: string;
  decision: "accept" | "decline";
};

export type PlaceBookingRespondResult = {
  status: 200 | 400 | 401 | 403 | 404 | 409 | 500;
  message: string;
};

// ---- customer-side booking (place detail "Book" + "My bookings") ----

// Reservation REQUEST only: no payment, no slot model. `requestedTime` is an
// ISO string and must be in the future; `serviceId` is one of the place's
// own services (optional); `partySize` >= 1 (optional).
export type RequestPlaceBookingBody = {
  serviceId?: string | null;
  requestedTime: string;
  partySize?: number | null;
  note?: string | null;
};

export type RequestPlaceBookingResult = {
  status: 200 | 400 | 401 | 403 | 404 | 500;
  message: string;
};

export type CancelPlaceBookingResult = {
  status: 200 | 401 | 403 | 404 | 409 | 500;
  message: string;
};

// One `place_review` row as the owner Reviews tab reads it — the approved
// review plus the reviewer's handle/avatar and its photos. Untyped like
// every other joined Supabase row in this repo; read
// the fields the list needs.
export type OwnerPlaceReviewRow = {
  id: string;
  rating: number;
  title: string | null;
  comment: string | null;
  created_at: string;
  owner_response: string | null;
  owner_response_at: string | null;
  user_info: {
    username: string | null;
    avatar_public_id: string | null;
    avatar_version: string | null;
    /** A deleted reviewer: no handle or picture ("Former Abonten member"). */
    deleted?: boolean;
  } | null;
  place_review_photo:
    | { id: string; public_id: string; version: string; position: number }[]
    | null;
  // biome-ignore lint/suspicious/noExplicitAny: other place_review columns vary; consumers read what they need
  [key: string]: any;
};

export type RespondToPlaceReviewBody = {
  reviewId: string;
  response: string;
};

export type PlaceReviewRespondResult = {
  status: 200 | 400 | 401 | 403 | 404 | 409 | 500;
  message: string;
  data?: {
    response: string | null;
    respondedAt: string | null;
    placeSlug?: string | null;
    eventCode?: string | null;
  };
};

// ---- per-place promotion (paid "Feature this Place") ---------------

// A place has no "ended" / "sold out" concept, so unlike the event
// Promotion tab there is no eligibility gate.
export type PlacePromotionContext = {
  tiers: PlacePromotionTier[];
  currentPromotion: { ends_at: string; tierLabel: string | null } | null;
};

export type PlacePromotionContextResult =
  | { status: 200; data: PlacePromotionContext }
  | { status: 401 | 403 | 404 | 500; message: string };

export type PromotePlaceResult =
  | {
      status: 200;
      data: {
        checkoutId: string;
        tierLabel: string;
        amount: number;
        currency: string;
      };
    }
  | { status: 400 | 401 | 403 | 404 | 500; message: string };

// The Paystack charge for a place promotion completes on the same shared
// /api/mobile/payments/verify path as an event promotion, so the result
// shape is the shared PromotionPaymentAttemptResult.

// ---- organizer write actions ----------------------------------------

export type PayoutAccountsResult =
  | { status: 200; data: PayoutAccountRow[] }
  | { status: 401 | 500; message: string };

export type PayoutsResult =
  | { status: 200; data: OrganizerPayoutRow[] }
  | { status: 401 | 500; message: string };

export type AddMobileMoneyPayoutBody = {
  accountType: "mobile_money";
  accountHolderName: string;
  networkCode: string;
  networkName: string;
  phone: string;
  /** The code texted by paymentMethods.momoCode({ use: "payout" }). */
  code?: string;
};

export type AddBankPayoutBody = {
  accountType: "bank";
  accountHolderName: string;
  bankName: string;
  accountNumber: string;
};

// Structural mirror of @abonten/validation addPayoutAccountSchema — the
// route re-validates with the real Zod schema, so this stays dependency-free.
export type AddPayoutAccountBody = AddMobileMoneyPayoutBody | AddBankPayoutBody;

export type AddPayoutAccountResult =
  | { status: 200; data: PayoutAccountRow }
  | { status: 400 | 401 | 403 | 429 | 500; message: string };

export type MutatePayoutAccountResult = {
  status: 200 | 400 | 401 | 404 | 500;
  message: string;
};

export type RequestPayoutBody = {
  payoutAccountId: string;
  amount: number;
  currency: string;
};

export type RequestPayoutResult =
  | { status: 200; data: { payoutId: string; reference: string } }
  | { status: 400 | 401 | 500; message: string; balanceStale?: boolean };

export type EventCancellationImpact = {
  paidTicketCount: number;
  freeTicketCount: number;
  attendeeCount: number;
};

export type EventCancellationImpactResult =
  | { status: 200; data: EventCancellationImpact }
  | { status: 400 | 401 | 403 | 404 | 500; message: string };

export type CancelEventResult =
  | {
      status: 200;
      message: string;
      data: { refundsInitiated: number; refundsFailedToStart: number };
    }
  | { status: 400 | 401 | 403 | 409 | 500; message: string };

// ---- devices (push notifications) -----------------------------------

export type DeviceRegisterBody = {
  token: string;
  platform: "ios" | "android";
};

export type DeviceTokenResult = {
  status: 200 | 400 | 401 | 500;
  message: string;
};

// ---- reports (user-facing content reporting) -----------------------

export type SubmitReportBody = {
  targetType:
    | "event"
    | "place"
    | "event_review"
    | "place_review"
    | "user_review"
    | "user"
    | "organizer"
    | "highlight"
    | "message"
    | "conversation"
    | "spotlight"
    | "story"
    | "content_comment"
    | "shop"
    | "shop_product"
    | "announcement";
  targetId: string;
  category:
    | "spam"
    | "fraud_scam"
    | "misleading"
    | "harassment"
    | "inappropriate"
    | "fake_listing"
    | "safety"
    | "copyright"
    | "impersonation"
    | "other";
  details?: string | null;
  attachment?: {
    storagePath: string;
    fileName: string | null;
    mimeType: string | null;
    sizeBytes: number | null;
  } | null;
};

export type SubmitReportResult =
  | { status: 200; message: string; data: { reportId: string } }
  | { status: 400 | 401 | 404 | 409 | 429 | 500; message: string };

// ---- field ops (regional promotion programme) -------------------------

export type {
  FieldOpsAssignment,
  FieldOpsAssignmentStatus,
  FieldOpsLeadDashboard,
  FieldOpsMe,
  FieldOpsProspect,
  FieldOpsTeamMember,
  FieldOpsTerritory,
  FieldOpsTerritoryView,
} from "@abonten/types/fieldOps";

export type FieldOpsMeResult = ApiEnvelope<FieldOpsMe>;
export type FieldOpsAssignmentsResult = ApiEnvelope<FieldOpsAssignment[]>;
export type FieldOpsAssignmentResult = ApiEnvelope<FieldOpsAssignment>;
export type FieldOpsTerritoryViewResult = ApiEnvelope<FieldOpsTerritoryView>;
export type FieldOpsProspectResult = ApiEnvelope<FieldOpsProspect>;
export type FieldOpsLeadDashboardResult = ApiEnvelope<FieldOpsLeadDashboard>;
export type FieldOpsTerritoriesResult = ApiEnvelope<FieldOpsTerritory[]>;
export type FieldOpsTerritoryResult = ApiEnvelope<FieldOpsTerritory>;
export type FieldOpsTeamResult = ApiEnvelope<FieldOpsTeamMember[]>;
export type FieldOpsTeamMemberResult = ApiEnvelope<FieldOpsTeamMember>;
export type FieldOpsMemberStatusResult = ApiEnvelope<{ status: string }>;
export type FieldOpsAnnouncementResult = ApiEnvelope<{ recipients: number }>;

export type {
  FieldOpsConsentView,
  FieldOpsEvidenceUploadTicket,
  FieldOpsOnboarding,
  FieldOpsOnboardingDetail,
  FieldOpsOnboardingDraft,
  FieldOpsOnboardingStatus,
  FieldOpsSimilarPlace,
} from "@abonten/types/fieldOps";

export type FieldOpsOnboardingResult = ApiEnvelope<FieldOpsOnboarding>;
export type FieldOpsOnboardingsResult = ApiEnvelope<FieldOpsOnboarding[]>;
export type FieldOpsOnboardingDraftResult =
  ApiEnvelope<FieldOpsOnboardingDraft>;
export type FieldOpsOnboardingDetailResult =
  ApiEnvelope<FieldOpsOnboardingDetail>;
export type FieldOpsSimilarPlacesResult = ApiEnvelope<FieldOpsSimilarPlace[]>;
export type FieldOpsOwnerOtpResult = ApiEnvelope<{
  ownerPhoneMasked: string;
  resendInSeconds: number;
  consentPath: string | null;
}>;
export type FieldOpsEvidenceTicketResult =
  ApiEnvelope<FieldOpsEvidenceUploadTicket>;
export type FieldOpsRemovedResult = ApiEnvelope<{ removed: boolean }>;

export type { FieldOpsMyEarnings } from "@abonten/types/fieldOps";
/** null when the caller is on no campaign at all. */
export type FieldOpsEarningsResult = ApiEnvelope<FieldOpsMyEarnings | null>;

export type {
  FieldOpsContentBrief,
  FieldOpsContentPlatform,
  FieldOpsContentSubmission,
  FieldOpsMyContent,
} from "@abonten/types/fieldOps";

export type FieldOpsContentResult = ApiEnvelope<FieldOpsMyContent | null>;
export type FieldOpsContentSubmissionResult =
  ApiEnvelope<FieldOpsContentSubmission>;
export type FieldOpsContentBriefResult = ApiEnvelope<FieldOpsContentBrief>;
export type FieldOpsTeamContentResult = ApiEnvelope<{
  briefs: FieldOpsContentBrief[];
  submissions: FieldOpsContentSubmission[];
}>;

export type FieldOpsContentSubmitBody = {
  campaignId: string;
  briefId?: string | null;
  platform: FieldOpsContentPlatform;
  url: string;
  caption?: string | null;
  postedAt?: string | null;
  selfReportedMetrics?: { views?: number; likes?: number; shares?: number };
};

export type FieldOpsContentBriefBody = {
  campaignId: string;
  briefId?: string;
  title: string;
  description?: string | null;
  platforms: FieldOpsContentPlatform[];
  assignedMemberId?: string | null;
  dueOn?: string | null;
  status?: "open" | "closed";
};

export type FieldOpsContentReviewBody = {
  campaignId: string;
  decision: "approved" | "rejected";
  note?: string | null;
};

export type FieldOpsClaimAssistBody = {
  campaignId: string;
  placeId: string;
  note?: string | null;
  submissionLocation?: { lat: number; lng: number } | null;
  submissionAccuracyM?: number | null;
};

export type FieldOpsEventSubmitBody = {
  campaignId: string;
  event: {
    title: string;
    description: string;
    category: string;
    types: string[];
    address: string;
    location: { lat: number; lng: number };
    startsAt: string;
    endsAt: string;
    capacity?: number | null;
    websiteUrl?: string | null;
    requireRegistration: boolean;
    freeEvent: boolean;
    singleTicket?: { price: number; quantity: number | null } | null;
    flyer: { publicId: string; version: string };
  };
  submissionLocation?: { lat: number; lng: number } | null;
  submissionAccuracyM?: number | null;
};

export type { FieldOpsAnalytics } from "@abonten/types/fieldOps";
export type FieldOpsAnalyticsResult = ApiEnvelope<FieldOpsAnalytics>;

export type { FieldOpsPayoutDestination } from "@abonten/types/fieldOps";
export type FieldOpsPayoutDestinationResult =
  ApiEnvelope<FieldOpsPayoutDestination>;
export type FieldOpsPayoutDestinationBody = {
  campaignId: string;
  momoNumber: string;
  /** A network the campaign country's provider lists (see availableNetworks). */
  momoNetwork: string;
  holderName: string;
};

export type FieldOpsOnboardingStartBody = {
  campaignId: string;
  territoryId: string;
  prospectId?: string | null;
  clientRequestId?: string;
};
export type FieldOpsSimilarSearchBody = {
  campaignId: string;
  name: string;
  location: { lat: number; lng: number };
  phoneE164?: string | null;
  whatsappE164?: string | null;
};
export type FieldOpsOwnerOtpRequestBody = {
  campaignId: string;
  ownerFullName: string;
  ownerPhoneE164: string;
};
export type FieldOpsEvidenceRequestBody = {
  campaignId: string;
  kind: "storefront" | "interior" | "owner_consent" | "other";
  mimeType: string;
  sizeBytes: number;
  capturedAt?: string | null;
  location?: { lat: number; lng: number } | null;
  accuracyM?: number | null;
};
export type FieldOpsPlaceDetailsBody = {
  name: string;
  categoryId: number;
  description: string;
  address: string;
  location: { lat: number; lng: number };
  websiteUrl?: string | null;
  phoneE164?: string | null;
  whatsappE164?: string | null;
  openingHours?: {
    dayOfWeek: number;
    openTime: string | null;
    closeTime: string | null;
    isClosed: boolean;
  }[];
  cover: { publicId: string; version: string };
  photos?: { publicId: string; version: string }[];
};
export type FieldOpsOnboardingSubmitBody = {
  campaignId: string;
  place: FieldOpsPlaceDetailsBody;
  submissionLocation?: { lat: number; lng: number } | null;
  submissionAccuracyM?: number | null;
  duplicateAcknowledged?: boolean;
};
export type FieldOpsReviewBody = {
  campaignId: string;
  decision: "verified" | "needs_changes" | "rejected";
  note?: string | null;
};

export type FieldOpsAssignmentStartBody = {
  campaignId: string;
  location?: { lat: number; lng: number } | null;
  accuracyM?: number | null;
};
export type FieldOpsProspectCreateBody = {
  campaignId: string;
  territoryId: string;
  kind: "place" | "event" | "organizer";
  name: string;
  contactName?: string | null;
  contactPhoneE164?: string | null;
  contactChannel?:
    | "in_person"
    | "phone"
    | "whatsapp"
    | "social"
    | "email"
    | null;
  notes?: string | null;
};
export type FieldOpsProspectUpdateBody = {
  campaignId: string;
  status?: "identified" | "contacted" | "interested" | "declined";
  contactAttempt?: {
    channel: "in_person" | "phone" | "whatsapp" | "social" | "email";
    outcome: "no_answer" | "call_back" | "interested" | "declined" | "other";
    note?: string | null;
  };
  contactName?: string | null;
  contactPhoneE164?: string | null;
  notes?: string | null;
};
export type FieldOpsLeadTerritoryBody = {
  campaignId: string;
  id?: string;
  parentTerritoryId?: string | null;
  name: string;
  kind: "town" | "area";
  centre: { lat: number; lng: number };
  radiusM: number;
  boundary?: { type: "Polygon"; coordinates: [number, number][][] } | null;
  priority?: number;
  notes?: string | null;
};
export type FieldOpsAssignmentCreateBody = {
  campaignId: string;
  memberId: string;
  territoryId: string;
  startsOn: string;
  endsOn: string;
  notes?: string | null;
};
export type FieldOpsLeadInviteBody = {
  campaignId: string;
  role: "content_creator" | "offline_member" | "online_member";
  invitedPhoneE164: string;
  fullName: string;
};
export type FieldOpsLeadMemberStatusBody = {
  campaignId: string;
  status: "active" | "suspended" | "left";
  reason: string;
};
export type FieldOpsAnnouncementBody = {
  campaignId: string;
  title: string;
  body: string;
};

// ── Trust & Verification (PROJECT.md §30) ───────────────────
// The DTOs themselves live in @abonten/types/verificationType, shared with
// the web app and the admin console; only the request bodies and the
// envelope aliases are declared here.

export type VerificationSubjectBody = {
  subjectType: VerificationSubjectType;
  subjectId: string;
};

export type StartVerificationBody = VerificationSubjectBody & {
  organizerType?: OrganizerType | null;
  legalName?: string | null;
  applicantNote?: string | null;
  contactPhone?: string | null;
  contactEmail?: string | null;
};

export type UpdateVerificationBody = {
  organizerType?: OrganizerType | null;
  legalName?: string | null;
  applicantNote?: string | null;
  contactPhone?: string | null;
  contactEmail?: string | null;
};

export type VerificationEvidenceBody = {
  evidenceType: string;
  mimeType: string;
  sizeBytes: number;
  fileName?: string | null;
};

export type VerificationProgramResult = ApiEnvelope<VerificationProgram>;
export type VerificationSubjectResult = ApiEnvelope<SubjectVerificationView>;
export type StartVerificationResult = ApiEnvelope<{ caseId: string }>;
export type VerificationEvidenceTicketResult =
  ApiEnvelope<VerificationUploadTicket>;
export type VerificationActionResult = { status: number; message?: string };

// ---- Spotlight + Stories (content platform) ----------------------------

export type {
  ContentAdminOverview,
  ContentCampaign,
  ContentCampaignCheckout,
  ContentCampaignEvent,
  ContentCampaignLedgerEntry,
  ContentCampaignObjective,
  ContentCampaignStatus,
  ContentClickKind,
  ContentComment,
  ContentCommentsPage,
  ContentFeedItem,
  ContentFeedPage,
  ContentFeedSurface,
  ContentInsights,
  ContentKind,
  ContentMediaItem,
  ContentOwnPost,
  ContentPostDocument,
  ContentProgram,
  ContentPublisher,
  ContentPublisherKind,
  ContentReactionEmoji,
  ContentShareChannel,
  ContentViewEventInput,
  ContentViewKind,
  ContentViewSurface,
  FollowStatus,
  FollowTargetKind,
  StorySequence,
  StoryTray,
  StoryTrayEntry,
} from "@abonten/types/contentType";

export type ContentProgramResult = ApiEnvelope<
  import("@abonten/types/contentType").ContentProgram
>;
export type ContentFeedResult = ApiEnvelope<
  import("@abonten/types/contentType").ContentFeedPage
>;
export type ContentPostResult =
  | {
      status: 200;
      data: { post: import("@abonten/types/contentType").ContentPostDocument };
    }
  | {
      status: 410;
      message: string;
      data: {
        expired: true;
        publisher: import("@abonten/types/contentType").ContentPublisher | null;
      };
    }
  | { status: 400 | 401 | 403 | 404 | 500; message: string };
export type ContentPostsPageResult = ApiEnvelope<{
  posts: import("@abonten/types/contentType").ContentPostDocument[];
  nextCursor: string | null;
  hasNextPage: boolean;
}>;
/** The Spotlights linked to one event (docs/architecture/event-videos-and-last-time.md). */
export type EventPostsResult = ApiEnvelope<{
  posts: import("@abonten/types/contentType").ContentPostDocument[];
}>;
export type ContentOwnPostsResult = ApiEnvelope<{
  posts: import("@abonten/types/contentType").ContentOwnPost[];
  nextCursor: string | null;
  hasNextPage: boolean;
}>;
export type ContentMediaResult = ApiEnvelope<
  import("@abonten/types/contentType").ContentMediaItem
>;
export type ContentDocumentResult = ApiEnvelope<
  import("@abonten/types/contentType").ContentPostDocument
>;
export type ContentCountsResult = ApiEnvelope<{
  liked?: boolean;
  saved?: boolean;
  reaction?: import("@abonten/types/contentType").ContentReactionEmoji | null;
  counts: import("@abonten/types/contentType").ContentCounts;
}>;
export type ContentCommentsResult = ApiEnvelope<
  import("@abonten/types/contentType").ContentCommentsPage
>;
export type ContentCommentResult = ApiEnvelope<
  import("@abonten/types/contentType").ContentComment
>;
export type FollowStatusResult = ApiEnvelope<
  import("@abonten/types/contentType").FollowStatus
>;
export type StoryTrayResult = ApiEnvelope<
  import("@abonten/types/contentType").StoryTray
>;
export type StoryReplyResult = ApiEnvelope<{
  conversationId: string;
  message: MessageRow;
}>;
export type StorySequenceResult = ApiEnvelope<
  import("@abonten/types/contentType").StorySequence
>;
export type ContentInsightsResult = ApiEnvelope<
  import("@abonten/types/contentType").ContentInsights
>;
export type ContentPromotionOptionsResult = ApiEnvelope<
  import("@abonten/types/contentType").ContentPromotionOptions
>;
export type ContentPromotionEstimateResult = ApiEnvelope<
  import("@abonten/types/contentType").ContentPromotionEstimate
>;
export type ContentCampaignsResult = ApiEnvelope<
  import("@abonten/types/contentType").ContentCampaign[]
>;
export type ContentCampaignResult = ApiEnvelope<
  import("@abonten/types/contentType").ContentCampaign
>;
export type ContentCampaignDetailResult = ApiEnvelope<{
  campaign: import("@abonten/types/contentType").ContentCampaign;
  events: import("@abonten/types/contentType").ContentCampaignEvent[];
  ledger: import("@abonten/types/contentType").ContentCampaignLedgerEntry[];
}>;
export type ContentCampaignCreateResult = ApiEnvelope<{
  campaign: import("@abonten/types/contentType").ContentCampaign;
  checkout: import("@abonten/types/contentType").ContentCampaignCheckout;
}>;
export type ContentCampaignCheckoutResult = ApiEnvelope<
  import("@abonten/types/contentType").ContentCampaignCheckout & {
    campaign: import("@abonten/types/contentType").ContentCampaign;
  }
>;

// ── Abonten Safety (/api/mobile/safety/**) ───────────────────────────

export type SafetyProgramResult = ApiEnvelope<SafetyProgram>;
export type SafetyOverviewResult = ApiEnvelope<SafetyOverview>;
export type SafetyContactResult = ApiEnvelope<SafetyContact>;
export type SafetySessionResult = ApiEnvelope<SafetySession>;
export type StartSafetySessionResponse = ApiEnvelope<StartSafetySessionResult>;
export type SafetyLocationResult = ApiEnvelope<{
  accepted: number;
  lastLocatedAt: string | null;
}>;
export type SafetyViewResult = ApiEnvelope<SafetyView>;

export type AddSafetyContactBody = {
  name: string;
  dialCode: string;
  phone: string;
  email?: string | null;
  relationship: SafetyRelationship;
  locale: string;
};

export type UpdateSafetyContactBody = {
  name?: string;
  email?: string | null;
  relationship?: SafetyRelationship;
  locale?: string;
  makeFirst?: boolean;
};

export type SafetyLocationBody = SafetyLocationPoint & {
  source?: "device" | "last_known" | "browser";
};

type StartSafetyBase = {
  clientRequestId: string;
  location?: SafetyLocationBody | null;
  eventId?: string | null;
  note?: string;
};

export type StartSafetySessionBody =
  | (StartSafetyBase & { kind: "sos" })
  | (StartSafetyBase & { kind: "check_in"; minutes: number })
  | (StartSafetyBase & {
      kind: "share";
      hours?: number;
      untilEventEnds?: boolean;
      contactIds?: string[];
    });

export type UpdateSafetySessionBody = {
  note?: string | null;
  extendMinutes?: number;
};

export type ResolveSafetySessionBody = {
  resolution: "safe" | "false_alarm" | "ended";
};

export type AcknowledgeSafetyBody = { acknowledgement: SafetyAcknowledgement };

// ── Identity verification (/api/mobile/identity/**) ──────────────────

export type IdentityOverviewResult = ApiEnvelope<
  import("@abonten/types/identityType").IdentityOverview
>;
export type StartIdentityVerificationResponse = ApiEnvelope<
  import("@abonten/types/identityType").StartIdentityVerificationResult
>;

export type StartIdentityVerificationBody = {
  documentCountry: string;
  documentType: string;
  consent: true;
  locale?: string;
};

// ── Pay small small (/api/mobile/ticket-plans/**) ─────────────────────

export type TicketPlanOfferResult = ApiEnvelope<
  import("@abonten/types/ticketPlanType").TicketPlanOffer
>;
export type TicketPlanResult = ApiEnvelope<
  import("@abonten/types/ticketPlanType").TicketPlanDetail
>;
export type TicketPlansResult = ApiEnvelope<
  import("@abonten/types/ticketPlanType").TicketPlanSummary[]
>;
export type BalanceOverviewResult = ApiEnvelope<
  import("@abonten/types/ticketPlanType").BalanceOverview
>;
export type EventTicketPlanSettingResult = ApiEnvelope<
  import("@abonten/types/ticketPlanType").EventTicketPlanSetting
>;

// Send a ticket to a friend (docs/architecture/ticket-transfers.md).
export type TicketTransfersOverview = {
  incoming: IncomingTicketTransfer[];
  outgoing: OutgoingTicketTransfer[];
  program: TicketTransferProgram;
};
export type TicketTransfersResult = ApiEnvelope<TicketTransfersOverview>;
export type TicketTransferStateResult = ApiEnvelope<TicketTransferState>;
export type TicketTransferRecipientResult =
  ApiEnvelope<TicketTransferRecipient>;
export type SendTicketBody = {
  ticketId: string;
  target: SendTicketTarget;
};
export type SendTicketResult = ApiEnvelope<OutgoingTicketTransfer>;
export type AcceptTicketTransferResult = ApiEnvelope<{ ticketId: string }>;
export type TicketTransferAnswerResult = ApiEnvelope<{ transferId: string }>;
export type EventTicketTransferSettingResult = ApiEnvelope<{
  enabled: boolean;
  programEnabled?: boolean;
}>;

// Team accounts (docs/architecture/team-accounts.md).
export type TeamsOverviewResult = ApiEnvelope<TeamsOverview>;
export type ActingTeamsResult = ApiEnvelope<ActingTeams>;
/** `adult`: they say they are 18 or older (K7). */
export type CreateTeamBody = {
  name: string;
  username: string;
  adult: true;
  /** The published team terms the person accepted for the team (N4). */
  termsVersion?: string | null;
};
export type CreateTeamResult = ApiEnvelope<TeamSummary>;
export type ConvertAccountToTeamBody = {
  name: string;
  adult: true;
  termsVersion?: string | null;
};
export type ConvertAccountToTeamResult = ApiEnvelope<TeamConversion>;
export type MoveEventToTeamOptionsResult = ApiEnvelope<MoveEventToTeamOptions>;
export type MoveEventToTeamBody = { teamId: string };
export type MoveEventToTeamResult = ApiEnvelope<MoveEventToTeamData>;
export type TeamDetailResult = ApiEnvelope<TeamDetail>;
export type RenameTeamResult = ApiEnvelope<{ name: string }>;
export type TeamInviteeResult = ApiEnvelope<TicketTransferRecipient>;
export type InviteTeamMemberBody = { role: TeamRoleCode; target: InviteTarget };
export type InviteTeamMemberResult = ApiEnvelope<TeamInviteSent>;
export type AnswerTeamInviteResult = ApiEnvelope<{
  teamId: string;
  joined: boolean;
}>;
export type TeamMemberRoleResult = ApiEnvelope<{ role: TeamRoleCode }>;
/** A Front desk or Door staff member's places (null = all the team's). */
export type TeamMemberPlacesResult = ApiEnvelope<{ placeIds: string[] | null }>;
export type TeamDoneResult = ApiEnvelope<Record<string, true>>;
export type AcceptTeamTermsResult = ApiEnvelope<{ version: string }>;
/** An Owner changes the team's profile (only the fields sent). */
export type UpdateTeamProfileBody = TeamProfilePatch;
export type UpdateTeamProfileResult = ApiEnvelope<{
  username: string;
  /** What changed: username, bio, website, social_links, photo. */
  changed: string[];
  invalidSocialLinks?: string[];
}>;
export type SaveTeamPhotoBody = {
  publicId: string;
  version: number | string;
  transformation?: string | null;
};
export type SaveTeamPhotoResult = ApiEnvelope<{
  avatarPublicId: string;
  avatarVersion: string;
}>;
/** Asking, approving or stopping the deletion of a team. */
export type TeamDeletionResult = ApiEnvelope<TeamDeletionOutcome>;
/** "Is this username free?" as the person types (people and teams). */
export type UsernameCheckBody = {
  username: string;
  /** A team the caller is an Owner of. */
  teamId?: string | null;
  /** The Make-a-team form: for a team not made yet. */
  forNewTeam?: boolean;
  /** The team name typed beside it, for suggestions. */
  name?: string | null;
};
export type UsernameCheckResult = ApiEnvelope<UsernameAvailability>;

export type StartTicketPlanBody = {
  eventId: string;
  occurrenceId?: string | null;
  quantities: Record<string, number>;
  referral?: {
    code: string;
    touchedAt: string;
    source?: "link" | "qr" | "install_referrer";
  } | null;
};

/** 409 with planId: the person is already paying for this event. */
export type StartTicketPlanResult =
  | { status: 200; data: { planId: string } }
  | { status: 409; message: string; planId?: string }
  | { status: 400 | 401 | 403 | 404 | 429 | 500 | 503; message: string };

export type PayTicketPlanPartBody = {
  amountMinor: number;
  paymentMethodId?: string | null;
  method?: string | null;
};

export type PayTicketPlanPartResult =
  | {
      status: 200;
      data: { attemptId: string; planId: string; payment: PaymentInit };
    }
  | {
      status: 400 | 401 | 403 | 404 | 409 | 500 | 503;
      message: string;
    };

// ── Shop (docs/architecture/shop.md) ────────────────────────────────

/** Every /api/mobile/shop/** answer: the data, or a worded refusal. */
export type ShopResult<T> =
  | { status: 200; data: T; message?: string }
  | {
      status: 400 | 401 | 403 | 404 | 409 | 429 | 500 | 503;
      message: string;
      data?: undefined;
    };

/** An order placed or paid: the attempt and the provider's payment. */
export type ShopPaymentStart = {
  orderId: string;
  code: string;
  attemptId: string;
  currency: string;
  totalMinor: number;
  payment: PaymentInit;
};

/** A boost or a featured shop paid for: the attempt and the provider's payment. */
export type ToolPaymentStart = {
  purchaseId: string;
  attemptId: string;
  currency: string;
  totalMinor: number;
  payment: PaymentInit;
};

/** Where the reader is, for Sponsored cards and featured shops. */
export type ToolNearQuery = {
  countryCode?: string | null;
  lat?: number | null;
  lng?: number | null;
  limit?: number | null;
};

export type ShopBrowseQuery = {
  shopId?: string | null;
  eventId?: string | null;
  category?: string | null;
  query?: string | null;
  lat?: number | null;
  lng?: number | null;
  countryCode?: string | null;
  cursor?: string | null;
  limit?: number;
};

export type ShopCheckoutBody = {
  shopId: string;
  lines: { productId: string; optionId?: string | null; quantity: number }[];
  fulfilment: "pickup" | "delivery";
  delivery?: { address: string; phone: string; note?: string | null } | null;
  buyerNote?: string | null;
  paymentMethodId?: string | null;
  method?: string | null;
};

export type ShopSellerActionBody = {
  action:
    | "accept"
    | "ready"
    | "out_for_delivery"
    | "complete"
    | "decline"
    | "cancel_seller";
  reason?:
    | "out_of_stock"
    | "cannot_fulfil"
    | "not_collected"
    | "shop_closed"
    | "other"
    | null;
  note?: string | null;
  pickupCode?: string | null;
};
