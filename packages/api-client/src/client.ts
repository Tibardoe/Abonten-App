import type {
  DiscoveryProgram,
  NotificationPreferences,
  NotificationPreferencesPatch,
  NotificationSubscription,
  PromptContext,
  PromptOffer,
  PromptResponse,
  RecommendationItem,
  SubscriptionSource,
  SubscriptionStatusResult,
  SubscriptionTarget,
} from "@abonten/types/discoveryType";
import type {
  AreaWaitlistJoinBody,
  AreaWaitlistStatus,
  ListingMarket,
  LocalePreferences,
  LocalePreferencesPatch,
  MarketContextResult,
} from "@abonten/types/marketType";
import type { ActivePromotionSummary } from "@abonten/types/promotionSummaryType";
import type {
  SearchClickInput,
  SearchRequest,
  SearchResults,
  SearchSuggestionsResponse,
} from "@abonten/types/searchType";
import type {
  ShopBuyerOrder,
  ShopInsights,
  ShopManage,
  ShopOrderHistoryEntry,
  ShopOrderPage,
  ShopPage,
  ShopProductDetail,
  ShopProductManage,
  ShopProductPage,
  ShopProductSaveInput,
  ShopProductView,
  ShopProgram,
  ShopPublic,
  ShopQuote,
  ShopSaveInput,
  ShopSellerHome,
  ShopSellerOrder,
} from "@abonten/types/shopType";
import type { ShowcaseWall } from "@abonten/types/showcaseType";
import type { InviteTarget, TeamRoleCode } from "@abonten/types/teamType";
import type { SendTicketTarget } from "@abonten/types/ticketTransferType";
import type {
  AnnouncementInput,
  AnnouncementView,
  AnnouncementsManage,
  FeaturedShop,
  PageExtras,
  PageExtrasManage,
  PageFaq,
  PageLink,
  PageOwnerKind,
  SponsoredAnnouncement,
  ToolPrograms,
  ToolPurchaseKind,
  ToolPurchaseOptions,
  ToolPurchaseView,
  ToolsOverview,
  WaitlistEventRow,
  WaitlistOrganizerView,
  WaitlistStatus,
} from "@abonten/types/toolsType";
import type {
  WeeklyEditionResult,
  WeeklyProgram,
  WeeklyTeaser,
} from "@abonten/types/weeklyType";
import type {
  ShopBrowseQuery,
  ShopCheckoutBody,
  ShopPaymentStart,
  ShopResult,
  ShopSellerActionBody,
  ToolNearQuery,
  ToolPaymentStart,
} from "./types";
import type {
  AcceptTeamTermsResult,
  AcceptTicketTransferResult,
  AcknowledgeSafetyBody,
  ActingTeamsResult,
  AddSafetyContactBody,
  AnswerTeamInviteResult,
  BalanceOverviewResult,
  ConvertAccountToTeamBody,
  ConvertAccountToTeamResult,
  CreateTeamBody,
  CreateTeamResult,
  EventTicketPlanSettingResult,
  EventTicketTransferSettingResult,
  HeldTicketPaidAmountResult,
  IdentityOverviewResult,
  InviteTeamMemberBody,
  InviteTeamMemberResult,
  MoveEventToTeamBody,
  MoveEventToTeamOptionsResult,
  MoveEventToTeamResult,
  PayTicketPlanPartBody,
  PayTicketPlanPartResult,
  RenameTeamResult,
  ResolveSafetySessionBody,
  SafetyContactResult,
  SafetyLocationBody,
  SafetyLocationResult,
  SafetyOverviewResult,
  SafetyProgramResult,
  SafetySessionResult,
  SafetyViewResult,
  SaveTeamPhotoBody,
  SaveTeamPhotoResult,
  SendTicketBody,
  SendTicketResult,
  StartIdentityVerificationBody,
  StartIdentityVerificationResponse,
  StartSafetySessionBody,
  StartSafetySessionResponse,
  StartTicketPlanBody,
  StartTicketPlanResult,
  TeamDeletionResult,
  TeamDetailResult,
  TeamDoneResult,
  TeamInviteeResult,
  TeamMemberPlacesResult,
  TeamMemberRoleResult,
  TeamsOverviewResult,
  TicketPlanOfferResult,
  TicketPlanResult,
  TicketPlansResult,
  TicketTransferAnswerResult,
  TicketTransferRecipientResult,
  TicketTransferStateResult,
  TicketTransfersResult,
  UpdateSafetyContactBody,
  UpdateSafetySessionBody,
  UpdateTeamProfileBody,
  UpdateTeamProfileResult,
  UsernameCheckBody,
  UsernameCheckResult,
} from "./types";
import type {
  AddEventShowsBody,
  AddEventShowsResult,
  AddMomoWalletBody,
  AddPayoutAccountBody,
  AddPayoutAccountResult,
  AddPlacePhotoBody,
  AddPlaceServiceBody,
  AddPlaceSpecialHoursBody,
  AddShowPassBody,
  AddShowPassResult,
  AddressSuggestion,
  ApiEnvelope,
  AttendanceRow,
  BlockParticipantBody,
  BookingStatus,
  CancelEventResult,
  CancelEventTicketsResult,
  CancelPlaceBookingResult,
  CancelTicketBody,
  CancelTicketResult,
  CardVerificationInitData,
  ChangePhoneResult,
  CheckInTicketResult,
  CheckoutAttemptBody,
  CheckoutAttemptResult,
  CheckoutPaymentOptions,
  CheckoutSessionRow,
  ClaimShowPassBody,
  ClaimShowPassResult,
  CloudinarySignatureData,
  ContentCampaignCheckoutResult,
  ContentCampaignCreateResult,
  ContentCampaignDetailResult,
  ContentCampaignResult,
  ContentCampaignsResult,
  ContentCommentResult,
  ContentCommentsResult,
  ContentCountsResult,
  ContentDocumentResult,
  ContentFeedResult,
  ContentFeedSurface,
  ContentInsightsResult,
  ContentKind,
  ContentMediaResult,
  ContentOwnPostsResult,
  ContentPostResult,
  ContentPostsPageResult,
  ContentProgramResult,
  ContentPromotionEstimateResult,
  ContentPromotionOptionsResult,
  ContentPublisherKind,
  ContentReactionEmoji,
  ContentShareChannel,
  ContentViewEventInput,
  ConversationDetailResult,
  ConversationFilter,
  ConversationMessagesResult,
  ConversationRoleScope,
  ConversationType,
  ConversationsListResult,
  CreatePromoCodeBody,
  CreatePromoCodeResult,
  CreditActivityResult,
  CreditQuoteResult,
  CreditSummaryResult,
  DeleteEventDraftResult,
  DeleteHighlightResult,
  DeleteMessageBody,
  DeletePlaceDraftResult,
  DeletePromoCodeResult,
  DeviceRegisterBody,
  DeviceTokenResult,
  EditMessageBody,
  EventCancelQuoteResult,
  EventCancellationImpactResult,
  EventCreateBody,
  EventCreateResult,
  EventDraftDetailResult,
  EventDraftsListResult,
  EventEditContextResult,
  EventInsightsResult,
  EventPhotosResult,
  EventPostsResult,
  EventPromoCodesResult,
  EventPromoterCommissionResult,
  EventPromoterOfferResult,
  EventPromotionContextResult,
  EventTicketsBody,
  FieldOpsAnalyticsResult,
  FieldOpsAnnouncementBody,
  FieldOpsAnnouncementResult,
  FieldOpsAssignmentCreateBody,
  FieldOpsAssignmentResult,
  FieldOpsAssignmentStartBody,
  FieldOpsAssignmentStatus,
  FieldOpsAssignmentsResult,
  FieldOpsClaimAssistBody,
  FieldOpsContentBriefBody,
  FieldOpsContentBriefResult,
  FieldOpsContentResult,
  FieldOpsContentReviewBody,
  FieldOpsContentSubmissionResult,
  FieldOpsContentSubmitBody,
  FieldOpsEarningsResult,
  FieldOpsEventPhotosResult,
  FieldOpsEventSubmitBody,
  FieldOpsEvidenceRequestBody,
  FieldOpsEvidenceTicketResult,
  FieldOpsLeadDashboardResult,
  FieldOpsLeadInviteBody,
  FieldOpsLeadMemberStatusBody,
  FieldOpsLeadTerritoryBody,
  FieldOpsMeResult,
  FieldOpsMemberStatusResult,
  FieldOpsOnboardingDetailResult,
  FieldOpsOnboardingDraftResult,
  FieldOpsOnboardingResult,
  FieldOpsOnboardingStartBody,
  FieldOpsOnboardingStatus,
  FieldOpsOnboardingSubmitBody,
  FieldOpsOnboardingsResult,
  FieldOpsOwnerOtpRequestBody,
  FieldOpsOwnerOtpResult,
  FieldOpsPayoutDestinationBody,
  FieldOpsPayoutDestinationResult,
  FieldOpsProspectCreateBody,
  FieldOpsProspectResult,
  FieldOpsProspectUpdateBody,
  FieldOpsRemovedResult,
  FieldOpsReviewBody,
  FieldOpsSimilarPlacesResult,
  FieldOpsSimilarSearchBody,
  FieldOpsTeamContentResult,
  FieldOpsTeamMemberResult,
  FieldOpsTeamResult,
  FieldOpsTerritoriesResult,
  FieldOpsTerritoryResult,
  FieldOpsTerritoryViewResult,
  FollowStatusResult,
  FollowTargetKind,
  FreeRsvpBody,
  FreeRsvpResult,
  GiveComplimentaryTicketsBody,
  GiveComplimentaryTicketsResult,
  HighlightPlaybackBody,
  HighlightPlaybackResult,
  HolderRescheduleResult,
  JoinEventRunsBody,
  JoinEventRunsResult,
  JoinableRunsResult,
  LoyaltyProgressResult,
  MarkConversationReadBody,
  MarkConversationUnreadBody,
  MessagingActionResult,
  MomoCodeData,
  MomoNetwork,
  MutatePayoutAccountResult,
  NotificationType,
  OpenConversationInput,
  OpenConversationResult,
  OrganizerDashboardPeriod,
  OrganizerDashboardWidgetsResult,
  OrganizerFinanceResult,
  OrganizerLedgerTransactionRow,
  OrganizerOverviewResult,
  OrganizerPlaceRow,
  OwnerPlaceBooking,
  OwnerPlaceReviewRow,
  PaginatedResult,
  PaymentMethodRow,
  PayoutAccountsResult,
  PayoutsResult,
  PendingCheckoutSession,
  PhoneSession,
  PlaceBookingRespondResult,
  PlaceCreateBody,
  PlaceCreateResult,
  PlaceDraftDetailResult,
  PlaceDraftsListResult,
  PlaceHoursStatusResult,
  PlaceInsightsResult,
  PlaceManageContextResult,
  PlaceOpeningHoursInput,
  PlacePhotoResult,
  PlacePromotionContextResult,
  PlaceReviewRespondResult,
  PlaceServiceResult,
  PlaceSpecialHoursResult,
  PlaceVisitBody,
  PlaceVisitPanelResult,
  PlaceVisitResultEnvelope,
  PreparedCheckoutPayment,
  PreviousEditionChoiceResult,
  ProfileData,
  ProfileUpdateBody,
  ProfileUpdateResult,
  PromoPreviewResult,
  PromoteEventResult,
  PromotePlaceResult,
  PromotionCreditResult,
  PromotionPaymentAttemptResult,
  ReferralBindBody,
  ReferralBindResultEnvelope,
  ReferralInviteResult,
  ReferralLinkResult,
  ReferralResolveResult,
  ReferralTouchBody,
  ReferralTouchResult,
  RequestEmailOtpBody,
  RequestEmailOtpData,
  RequestMomoCodeBody,
  RequestPayoutBody,
  RequestPayoutResult,
  RequestPhoneOtpBody,
  RequestPhoneOtpData,
  RequestPlaceBookingBody,
  RequestPlaceBookingResult,
  RequestTicketRefundBody,
  RequestTicketRefundResult,
  RescheduleChoiceResult,
  RescheduleEventBody,
  RescheduleEventResult,
  RescheduleSetupResult,
  ResolvedAddress,
  RespondToPlaceBookingBody,
  RespondToPlaceReviewBody,
  RewardEmailPreferenceResult,
  RewardsProgramResult,
  SaveEventDraftBody,
  SaveEventDraftResult,
  SaveEventPhotosBody,
  SavePlaceDraftBody,
  SavePlaceDraftResult,
  SendMessageInput,
  SendMessageResult,
  SetConversationStateBody,
  SetEventGroupPricesBody,
  SetEventGroupPricesResult,
  SetPlaceStatusBody,
  SetPreviousEditionResult,
  ShowPassResult,
  StartVerificationBody,
  StartVerificationResult,
  StoryReplyResult,
  StorySequenceResult,
  StoryTrayResult,
  SubmitChargeOtpResult,
  SubmitReportBody,
  SubmitReportResult,
  TicketCancelQuoteBody,
  TicketCancelQuoteResult,
  ToggleMessageReactionBody,
  ToggleMessageReactionResult,
  UnreadMessageCountResult,
  UpdateEventBody,
  UpdateEventResult,
  UpdateEventTicketTypesBody,
  UpdateEventTicketTypesResult,
  UpdatePlaceBody,
  UpdatePlaceResult,
  UpdatePlaceServiceBody,
  UpdatePromoCodeBody,
  UpdatePromoCodeResult,
  UpdateTicketTypeNotesBody,
  UpdateTicketTypeNotesResult,
  UpdateVerificationBody,
  UploadSignatureKind,
  UserPostType,
  ValidateCheckoutBody,
  ValidateCheckoutResult,
  VerificationActionResult,
  VerificationEvidenceBody,
  VerificationEvidenceTicketResult,
  VerificationProgramResult,
  VerificationSubjectBody,
  VerificationSubjectResult,
  VerifyPaymentResult,
  VerifyPhoneOtpBody,
} from "./types";

/**
 * `&tz=<the device's IANA zone>` for endpoints that count "today" and "this
 * month": the organizer's day, not UTC's. Empty when the runtime cannot say.
 */
function deviceZoneParam(): string {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return zone ? `&tz=${encodeURIComponent(zone)}` : "";
  } catch {
    return "";
  }
}

/** `?countryCode=…&lat=…` for the near-the-reader tool lists. */
function nearQuery(query: ToolNearQuery): string {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== null && value !== undefined && value !== "") {
      qs.set(key, String(value));
    }
  }
  const tail = qs.toString();
  return tail ? `?${tail}` : "";
}

export type ApiClientOptions = {
  /** Origin of the web deployment that hosts /api/mobile, no trailing slash. */
  baseUrl: string;
  /**
   * Returns the current Supabase access token, or null when signed out.
   * Called on every authenticated request so a refreshed token is always
   * picked up. Auth endpoints (phone request/verify) ignore it.
   */
  getAccessToken?: () => string | null | Promise<string | null>;
  /** Defaults to the global `fetch`. */
  fetch?: typeof fetch;
  /**
   * Per-request timeout in ms. A mobile `fetch` on a flaky connection can
   * otherwise hang indefinitely, leaving a React Query stuck in its loading
   * state forever (no reject → no error UI, no retry). Defaults to 20 000.
   */
  timeoutMs?: number;
  /**
   * Fraction [0..1] of requests to beacon into `app_request_metric` via
   * POST /api/mobile/observability/metric (fire-and-forget, best effort).
   * 0 / undefined disables it. Set ~0.1 in release builds, 0 in dev.
   */
  metricSampleRate?: number;
  /**
   * A stable id for this app install (created once, kept in secure storage),
   * sent as `x-abonten-install-id`. The server records which accounts use an
   * install as a Rewards fraud signal; it never gates a request.
   */
  getInstallId?: () => string | null | Promise<string | null>;
  /** "android" | "ios", sent as `x-abonten-platform` with the install id. */
  platform?: "android" | "ios";
  /**
   * The language the app is showing (its Language setting), sent as
   * `x-abonten-locale` with every request so the server words its answer
   * in it. Without it the server falls back to Accept-Language, then English.
   */
  getLocale?: () => string | null | undefined;
  /**
   * The team the person is managing as (organizer screens' "Managing as"),
   * sent as `x-abonten-team` on signed-in requests. It only selects: the
   * server re-checks the membership and the role every time, and routes
   * that do not act for an account ignore it.
   */
  getActingTeam?: () => string | null | undefined;
};

// The internal telemetry sink. Referenced here as a literal so the
// api-parity guard (scripts/check-mobile-api-parity.mjs) sees the route.
const METRIC_PATH = "/api/mobile/observability/metric";

// Collapse ids so timings group by shape: /events/ab12…/attendees -> /events/:id/attendees
function metricRouteKey(path: string): string {
  return path
    .split("?")[0]
    .replace(
      /\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?=\/|$)/gi,
      "/:id",
    )
    .replace(/\/\d+(?=\/|$)/g, "/:n");
}

/** Thrown only for transport/parse failures — HTTP error *statuses* come
 *  back in the body for the caller to branch on, same as a Server Action
 *  result. */
export class ApiTransportError extends Error {
  constructor(
    message: string,
    readonly cause?: unknown,
  ) {
    super(message);
    this.name = "ApiTransportError";
  }
}

function joinUrl(base: string, path: string): string {
  return `${base.replace(/\/$/, "")}${path}`;
}

export function createApiClient(options: ApiClientOptions) {
  const doFetch = options.fetch ?? globalThis.fetch;
  const metricRate = options.metricSampleRate ?? 0;
  const timeoutMs = options.timeoutMs ?? 20_000;

  // Fire-and-forget request-timing beacon. Never throws, never awaited by
  // the caller. Skips itself so the beacon can't beacon.
  function beaconMetric(m: {
    route: string;
    method: string;
    statusCode: number | null;
    durationMs: number;
    ok: boolean;
  }): void {
    if (metricRate <= 0 || Math.random() >= metricRate) return;
    if (m.route === METRIC_PATH) return;
    void (async () => {
      try {
        const headers: Record<string, string> = {
          "content-type": "application/json",
        };
        const token = (await options.getAccessToken?.()) ?? null;
        if (token) headers.Authorization = `Bearer ${token}`;
        await doFetch(joinUrl(options.baseUrl, METRIC_PATH), {
          method: "POST",
          headers,
          body: JSON.stringify(m),
        });
      } catch {
        // best effort — a dropped metric must never surface to the user
      }
    })();
  }

  async function request<TResponse extends { status: number }>(
    path: string,
    init: {
      method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
      body?: unknown;
      auth: boolean;
      /** This call's own deadline, when the client-wide one does not fit. */
      timeoutMs?: number;
    },
  ): Promise<TResponse> {
    const headers: Record<string, string> = {};

    if (init.body !== undefined) {
      headers["content-type"] = "application/json";
    }

    if (init.auth) {
      const token = (await options.getAccessToken?.()) ?? null;
      if (token) headers.Authorization = `Bearer ${token}`;
      const team = options.getActingTeam?.();
      if (token && team) headers["x-abonten-team"] = team;
    }

    const installId = (await options.getInstallId?.()) ?? null;
    if (installId) {
      headers["x-abonten-install-id"] = installId;
      if (options.platform) headers["x-abonten-platform"] = options.platform;
    }

    const locale = options.getLocale?.();
    if (locale) headers["x-abonten-locale"] = locale;

    const startedAt = Date.now();
    const controller = new AbortController();
    const deadline = init.timeoutMs ?? timeoutMs;
    const timer = setTimeout(() => controller.abort(), deadline);
    let response: Response;
    try {
      response = await doFetch(joinUrl(options.baseUrl, path), {
        method: init.method,
        headers,
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
        signal: controller.signal,
      });
    } catch (error) {
      beaconMetric({
        route: metricRouteKey(path),
        method: init.method,
        statusCode: null,
        durationMs: Date.now() - startedAt,
        ok: false,
      });
      const timedOut = controller.signal.aborted;
      throw new ApiTransportError(
        timedOut
          ? `Request to ${path} timed out after ${deadline}ms`
          : `Request to ${path} failed`,
        error,
      );
    } finally {
      clearTimeout(timer);
    }

    let parsed: unknown;
    try {
      parsed = await response.json();
    } catch (error) {
      throw new ApiTransportError(
        `Response from ${path} was not JSON (HTTP ${response.status})`,
        error,
      );
    }

    const body = (parsed ?? {}) as TResponse;

    // Routes always set `status`, but fall back to the HTTP code just in case.
    if (typeof body.status !== "number") {
      (body as { status: number }).status = response.status;
    }

    beaconMetric({
      route: metricRouteKey(path),
      method: init.method,
      statusCode: body.status,
      durationMs: Date.now() - startedAt,
      ok: body.status < 400,
    });

    return body;
  }

  return {
    auth: {
      requestPhoneOtp(body: RequestPhoneOtpBody) {
        return request<ApiEnvelope<RequestPhoneOtpData>>(
          "/api/mobile/auth/phone/request",
          { method: "POST", body, auth: false },
        );
      },
      verifyPhoneOtp(body: VerifyPhoneOtpBody) {
        return request<ApiEnvelope<PhoneSession>>(
          "/api/mobile/auth/phone/verify",
          { method: "POST", body, auth: false },
        );
      },
      // Sends a 6-digit email sign-in code. There is no verifyEmailOtp here
      // on purpose: the app consumes the code with
      // supabase.auth.verifyOtp({ type: "email" }) directly (no server
      // secret needed), so the session persists to secure-store natively —
      // same split as Google sign-in.
      requestEmailOtp(body: RequestEmailOtpBody) {
        return request<ApiEnvelope<RequestEmailOtpData>>(
          "/api/mobile/auth/email/request",
          { method: "POST", body, auth: false },
        );
      },
    },

    notifications: {
      list(params?: { cursor?: string | null; pageSize?: number }) {
        const query = new URLSearchParams();
        if (params?.cursor) query.set("cursor", params.cursor);
        if (params?.pageSize) query.set("pageSize", String(params.pageSize));
        const qs = query.toString();
        return request<PaginatedResult<NotificationType>>(
          `/api/mobile/notifications${qs ? `?${qs}` : ""}`,
          { method: "GET", auth: true },
        );
      },
      markRead(notificationId: string) {
        return request<ApiEnvelope<never>>("/api/mobile/notifications/read", {
          method: "POST",
          body: { notificationId },
          auth: true,
        });
      },
      markAllRead() {
        return request<ApiEnvelope<never>>(
          "/api/mobile/notifications/read-all",
          { method: "POST", auth: true },
        );
      },
      unreadCount() {
        return request<ApiEnvelope<{ count: number }>>(
          "/api/mobile/notifications/unread-count",
          { method: "GET", auth: true },
        );
      },
      /** Whether the caller gets Abonten Rewards emails (and to where). */
      rewardEmails() {
        return request<RewardEmailPreferenceResult>(
          "/api/mobile/notifications/reward-emails",
          { method: "GET", auth: true },
        );
      },
      setRewardEmails(enabled: boolean) {
        return request<RewardEmailPreferenceResult>(
          "/api/mobile/notifications/reward-emails",
          { method: "PUT", body: { enabled }, auth: true },
        );
      },
    },

    messaging: {
      /** Get-or-create the caller's conversation for a subject. Idempotent —
       *  the same body always resolves to the same conversationId. */
      open(body: OpenConversationInput) {
        return request<OpenConversationResult>("/api/mobile/messages/open", {
          method: "POST",
          body,
          auth: true,
        });
      },
      /** The caller's inbox, newest activity first, with per-conversation
       *  unread counts. */
      list(params?: {
        filter?: ConversationFilter;
        roleScope?: ConversationRoleScope;
        cursor?: string | null;
        pageSize?: number;
        search?: string | null;
        type?: ConversationType | null;
        muted?: boolean | null;
      }) {
        const query = new URLSearchParams();
        if (params?.filter) query.set("filter", params.filter);
        if (params?.roleScope && params.roleScope !== "all") {
          query.set("roleScope", params.roleScope);
        }
        if (params?.cursor) query.set("cursor", params.cursor);
        if (params?.pageSize) query.set("pageSize", String(params.pageSize));
        if (params?.search?.trim()) query.set("search", params.search.trim());
        if (params?.type) query.set("type", params.type);
        if (params?.muted != null) query.set("muted", String(params.muted));
        const qs = query.toString();
        return request<ConversationsListResult>(
          `/api/mobile/messages${qs ? `?${qs}` : ""}`,
          { method: "GET", auth: true },
        );
      },
      /** Global unread-conversation count for the Messages tab badge. */
      unreadCount() {
        return request<UnreadMessageCountResult>(
          "/api/mobile/messages/unread-count",
          { method: "GET", auth: true },
        );
      },
      /** Header/context for one conversation (subject, participants, blocks).
       *  404 if the caller isn't a participant. */
      detail(conversationId: string) {
        return request<ConversationDetailResult>(
          `/api/mobile/messages/${encodeURIComponent(conversationId)}`,
          { method: "GET", auth: true },
        );
      },
      /** Newest-first, keyset-paginated page of one conversation's messages
       *  (scroll up for older). Soft-deleted messages come back redacted. */
      messages(
        conversationId: string,
        params?: { cursor?: string | null; pageSize?: number },
      ) {
        const query = new URLSearchParams();
        if (params?.cursor) query.set("cursor", params.cursor);
        if (params?.pageSize) query.set("pageSize", String(params.pageSize));
        const qs = query.toString();
        return request<ConversationMessagesResult>(
          `/api/mobile/messages/${encodeURIComponent(
            conversationId,
          )}/messages${qs ? `?${qs}` : ""}`,
          { method: "GET", auth: true },
        );
      },
      /** Send one message. Idempotent on `clientGeneratedId` so an optimistic
       *  retry collapses onto the same row. */
      send(body: SendMessageInput) {
        return request<SendMessageResult>("/api/mobile/messages/send", {
          method: "POST",
          body,
          auth: true,
        });
      },
      /** Edit one of the caller's own text messages (15-minute window). */
      edit(body: EditMessageBody) {
        return request<MessagingActionResult>("/api/mobile/messages/edit", {
          method: "POST",
          body,
          auth: true,
        });
      },
      /** Soft-delete one of the caller's own messages. Idempotent. */
      remove(body: DeleteMessageBody) {
        return request<MessagingActionResult>("/api/mobile/messages/delete", {
          method: "POST",
          body,
          auth: true,
        });
      },
      /** Advance the caller's read position (drives unread + read receipts). */
      markRead(body: MarkConversationReadBody) {
        return request<MessagingActionResult>("/api/mobile/messages/read", {
          method: "POST",
          body,
          auth: true,
        });
      },
      /** Per-participant mute / archive. */
      setState(body: SetConversationStateBody) {
        return request<MessagingActionResult>("/api/mobile/messages/state", {
          method: "POST",
          body,
          auth: true,
        });
      },
      /** Rewind the caller's read cursor so the conversation reads as
       *  unread again (inbox row menu / swipe action). */
      markUnread(body: MarkConversationUnreadBody) {
        return request<MessagingActionResult>("/api/mobile/messages/unread", {
          method: "POST",
          body,
          auth: true,
        });
      },
      /** Block / unblock another participant. Enforced server-side in
       *  send_message — once a block exists in either direction, neither can
       *  send. */
      block(body: BlockParticipantBody) {
        return request<MessagingActionResult>("/api/mobile/messages/block", {
          method: "POST",
          body,
          auth: true,
        });
      },
      /** Add or remove the caller's reaction on one message. Idempotent
       *  toggle; `data.added` says which way it went. */
      react(body: ToggleMessageReactionBody) {
        return request<ToggleMessageReactionResult>(
          "/api/mobile/messages/react",
          { method: "POST", body, auth: true },
        );
      },
    },

    profile: {
      get() {
        return request<ApiEnvelope<ProfileData>>("/api/mobile/profile", {
          method: "GET",
          auth: true,
        });
      },
      /** Edit Profile: username, name, bio, website and the social
       *  accounts Abonten credits when it posts the person's events. Same
       *  service as the website's updateUserDetails. */
      update(body: ProfileUpdateBody) {
        return request<ProfileUpdateResult>("/api/mobile/profile", {
          method: "PATCH",
          body,
          auth: true,
        });
      },
    },

    account: {
      /** Home market, estimate currency, distance unit and locale. */
      localePreferences() {
        return request<ApiEnvelope<LocalePreferences>>(
          "/api/mobile/account/locale",
          {
            method: "GET",
            auth: true,
          },
        );
      },
      /** Change them; the home market must be an open market. */
      updateLocalePreferences(body: LocalePreferencesPatch) {
        return request<ApiEnvelope<LocalePreferences>>(
          "/api/mobile/account/locale",
          {
            method: "PATCH",
            body,
            auth: true,
          },
        );
      },
      /** Send a phone OTP to change/add the signed-in user's phone number
       *  (purpose "phone-update"). */
      requestPhoneChange(body: RequestPhoneOtpBody) {
        return request<ApiEnvelope<RequestPhoneOtpData>>(
          "/api/mobile/account/phone/request",
          { method: "POST", body, auth: true },
        );
      },
      /** Confirm the OTP; on 200 the number is attached + marked verified. */
      verifyPhoneChange(body: VerifyPhoneOtpBody) {
        return request<ChangePhoneResult>("/api/mobile/account/phone/verify", {
          method: "POST",
          body,
          auth: true,
        });
      },
      /** Permanently delete the caller's own account. On 200 the client must
       *  sign out locally — the session is already invalid server-side. */
      deleteAccount() {
        return request<{ status: 200 | 401 | 500; message: string }>(
          "/api/mobile/account/delete",
          { method: "POST", auth: true },
        );
      },
      /** Live and queued promotions the caller owns (events, places, Spotlights). */
      activePromotions() {
        return request<ApiEnvelope<ActivePromotionSummary[]>>(
          "/api/mobile/account/promotions",
          { method: "GET", auth: true },
        );
      },
    },

    uploads: {
      signature(kind: UploadSignatureKind) {
        return request<ApiEnvelope<CloudinarySignatureData>>(
          "/api/mobile/uploads/signature",
          { method: "POST", body: { kind }, auth: true },
        );
      },
    },

    checkout: {
      /** Reserve inventory + open a pending checkout session. */
      validate(body: ValidateCheckoutBody) {
        return request<ValidateCheckoutResult>(
          "/api/mobile/checkout/validate",
          {
            method: "POST",
            body,
            auth: true,
          },
        );
      },
      /** Read-only promo-code check for the Buy Tickets screen. Returns the
       *  discount % + remaining uses so the client can preview the saving;
       *  the code is only *claimed* later, by validate(). */
      promoPreview(eventId: string, code: string) {
        return request<PromoPreviewResult>(
          "/api/mobile/checkout/promo-preview",
          { method: "POST", body: { eventId, code }, auth: true },
        );
      },
      /** One-click RSVP for a free ("FREE" ticket type) event — no session,
       *  no payment, quantity always 1. */
      freeRsvp(body: FreeRsvpBody) {
        return request<FreeRsvpResult>("/api/mobile/checkout/free-rsvp", {
          method: "POST",
          body,
          auth: true,
        });
      },
      /** Authoritative amount owed for the given pending sessions. */
      prepare(checkoutSessionIds: string[]) {
        return request<ApiEnvelope<PreparedCheckoutPayment>>(
          "/api/mobile/checkout/prepare",
          { method: "POST", body: { checkoutSessionIds }, auth: true },
        );
      },
      /** The caller's line items for one checkout session. */
      getSession(checkoutSessionId: string) {
        return request<ApiEnvelope<CheckoutSessionRow[]>>(
          `/api/mobile/checkout/session/${encodeURIComponent(checkoutSessionId)}`,
          { method: "GET", auth: true },
        );
      },
      /** Cancel a pending session and release its reservations. */
      cancel(checkoutSessionId: string) {
        return request<ApiEnvelope<never>>("/api/mobile/checkout/cancel", {
          method: "POST",
          body: { checkoutSessionId },
          auth: true,
        });
      },
      /** Every active, non-expired pending checkout session for the caller
       *  (across all their events) — the "resume checkout" basket. */
      pending() {
        return request<ApiEnvelope<PendingCheckoutSession[]>>(
          "/api/mobile/checkout/pending",
          { method: "GET", auth: true },
        );
      },
      /** Record a payment_attempt and start the Paystack charge. */
      attempt(body: CheckoutAttemptBody) {
        return request<CheckoutAttemptResult>("/api/mobile/checkout/attempt", {
          method: "POST",
          body,
          auth: true,
        });
      },
      /**
       * Start paying for a pending event-promotion checkout. Completion is
       * the shared payments.verify path. With `useCredit` the quoted Abonten
       * Credit is applied; if it covers everything, no paymentMethodId is
       * needed, `data.payment` is null and `data.verification` holds the
       * outcome.
       */
      promotionAttempt(body: {
        eventPromotionCheckoutId: string;
        paymentMethodId?: string | null;
        method?: string | null;
        useCredit?: boolean;
      }) {
        return request<PromotionPaymentAttemptResult>(
          "/api/mobile/checkout/promotion-attempt",
          { method: "POST", body, auth: true },
        );
      },
      /**
       * The place sibling of promotionAttempt — same body semantics for a
       * pending place-promotion checkout.
       */
      placePromotionAttempt(body: {
        placePromotionCheckoutId: string;
        paymentMethodId?: string | null;
        method?: string | null;
        useCredit?: boolean;
      }) {
        return request<PromotionPaymentAttemptResult>(
          "/api/mobile/checkout/place-promotion-attempt",
          { method: "POST", body, auth: true },
        );
      },
      /**
       * The Spotlight sibling of promotionAttempt — a pending campaign
       * checkout. Cash only: `useCredit` is refused for this kind.
       */
      spotlightPromotionAttempt(body: {
        contentCampaignCheckoutId: string;
        paymentMethodId?: string | null;
        method?: string | null;
      }) {
        return request<PromotionPaymentAttemptResult>(
          "/api/mobile/checkout/spotlight-promotion-attempt",
          { method: "POST", body, auth: true },
        );
      },
      /** What the "Use credit" switch can apply to a promotion checkout. */
      promotionCreditQuote(params: {
        kind: "event" | "place" | "spotlight";
        checkoutId: string;
      }) {
        const query = new URLSearchParams(params);
        return request<CreditQuoteResult>(
          `/api/mobile/checkout/promotion-credit-quote?${query.toString()}`,
          { method: "GET", auth: true },
        );
      },
    },

    payments: {
      /** Optimistically finalize a Paystack payment (races the webhook). */
      verify(paymentAttemptId: string) {
        return request<VerifyPaymentResult>("/api/mobile/payments/verify", {
          method: "POST",
          body: { paymentAttemptId },
          auth: true,
        });
      },
      /** Submit an OTP for a direct charge that returned "send_otp". */
      submitChargeOtp(paymentAttemptId: string, otp: string) {
        return request<SubmitChargeOtpResult>(
          "/api/mobile/payments/charge-otp",
          { method: "POST", body: { paymentAttemptId, otp }, auth: true },
        );
      },
      /** Recover a "paid but ticket issuance failed" (207) payment. Never
       *  re-charges — re-runs the same finalize pipeline. Same result shape
       *  as verify(). */
      retry(paymentAttemptId: string) {
        return request<VerifyPaymentResult>("/api/mobile/payments/retry", {
          method: "POST",
          body: { paymentAttemptId },
          auth: true,
        });
      },
    },

    tickets: {
      /** Cancel one of the caller's tickets. Pass transactionId (from the
       *  ticket row) for a paid ticket so the refund can be gated. */
      cancel(body: CancelTicketBody) {
        return request<CancelTicketResult>("/api/mobile/tickets/cancel", {
          method: "POST",
          body,
          auth: true,
        });
      },
      /** What cancelling all of the caller's tickets for an event would
       *  give back. Asked before the "cancel all" dialog. */
      eventCancelQuote(body: EventTicketsBody) {
        return request<EventCancelQuoteResult>(
          "/api/mobile/tickets/cancel-event/quote",
          { method: "POST", body, auth: true },
        );
      },
      /** Cancel every active ticket the caller holds for an event. */
      cancelEvent(body: EventTicketsBody) {
        return request<CancelEventTicketsResult>(
          "/api/mobile/tickets/cancel-event",
          { method: "POST", body, auth: true },
        );
      },
      /** Ask again for the refund of the caller's cancelled tickets on a
       *  payment (a refused one, or one never asked for). */
      requestRefund(body: RequestTicketRefundBody) {
        return request<RequestTicketRefundResult>(
          "/api/mobile/tickets/refund",
          { method: "POST", body, auth: true },
        );
      },
      /** What cancelling this ticket would give back, and whether the
       *  payment's other tickets go with it. Asked before the dialog. */
      cancelQuote(body: TicketCancelQuoteBody) {
        return request<TicketCancelQuoteResult>(
          "/api/mobile/tickets/cancel/quote",
          { method: "POST", body, auth: true },
        );
      },
      /** The pass this ticket carries (404 when it is not a pass). */
      showPass(ticketId: string) {
        return request<ShowPassResult>(
          `/api/mobile/tickets/${encodeURIComponent(ticketId)}/pass`,
          { method: "GET", auth: true },
        );
      },
      /** Uses the pass for one more show of its run. */
      claimShowPass(ticketId: string, body: ClaimShowPassBody) {
        return request<ClaimShowPassResult>(
          `/api/mobile/tickets/${encodeURIComponent(ticketId)}/pass`,
          { method: "POST", body, auth: true },
        );
      },
      /** The amount the buyer chose for a ticket this person holds
       *  (open-amount tickets), read by the server: the holder of a ticket
       *  someone sent them cannot read the buyer's checkout line. */
      paidAmount(ticketId: string) {
        return request<HeldTicketPaidAmountResult>(
          `/api/mobile/tickets/${encodeURIComponent(ticketId)}/paid-amount`,
          { method: "GET", auth: true },
        );
      },
    },

    highlights: {
      /** Delete every slide in one of the caller's highlight groups
       *  (Cloudinary asset first). Upload is client-side — the
       *  highlight_owner_insert RLS + a signed uploads.signature("highlight")
       *  Cloudinary POST — so there is no create method here. */
      deleteGroup(groupId: string) {
        return request<DeleteHighlightResult>(
          "/api/mobile/highlights/group/delete",
          { method: "POST", body: { groupId }, auth: true },
        );
      },
      /** Delete one slide from one of the caller's highlights. */
      deleteSlide(slideId: string) {
        return request<DeleteHighlightResult>(
          "/api/mobile/highlights/slide/delete",
          { method: "POST", body: { slideId }, auth: true },
        );
      },
      /** Build an optimised playback rendition for a just-uploaded highlight
       *  video (the derivation needs the Cloudinary API secret, which only
       *  the server has). A null playbackUrl means the source was already
       *  within the playback profile -- serve the original. */
      playback(body: HighlightPlaybackBody) {
        return request<HighlightPlaybackResult>(
          "/api/mobile/highlights/playback",
          { method: "POST", body, auth: true },
        );
      },
    },

    places: {
      /** Publish a place. Upload the cover photo first via
       *  uploads.signature("place_photo") + a direct Cloudinary POST, then
       *  pass its public_id/version here. Reuse the same clientRequestId on
       *  a retry so a replay returns the same place, not a duplicate. */
      create(body: PlaceCreateBody) {
        return request<PlaceCreateResult>("/api/mobile/places", {
          method: "POST",
          body,
          auth: true,
        });
      },

      /** Check in at a place with the code its owner shows (once a day).
       *  The server checks the code and that the caller is at the place. */
      recordVisit(body: PlaceVisitBody) {
        return request<PlaceVisitResultEnvelope>("/api/mobile/places/visits", {
          method: "POST",
          body,
          auth: true,
        });
      },

      /** Request a reservation at a place (pending; the owner accepts or
       *  declines). Same rules as the web requestPlaceBooking action. */
      requestBooking(placeId: string, body: RequestPlaceBookingBody) {
        return request<RequestPlaceBookingResult>(
          `/api/mobile/places/${encodeURIComponent(placeId)}/bookings`,
          { method: "POST", body, auth: true },
        );
      },

      /** Cancel one of the caller's own bookings (pending or accepted). */
      cancelBooking(placeId: string, bookingId: string) {
        return request<CancelPlaceBookingResult>(
          `/api/mobile/places/${encodeURIComponent(placeId)}/bookings/cancel`,
          { method: "POST", body: { bookingId }, auth: true },
        );
      },
    },

    events: {
      /** Publish an event. Upload the flyer first via
       *  uploads.signature("event_flyer") + a direct Cloudinary POST, then
       *  pass its public_id/version here. Reuse the same clientRequestId on
       *  a retry so a replay returns the same event, not a duplicate. */
      create(body: EventCreateBody) {
        return request<EventCreateResult>("/api/mobile/events", {
          method: "POST",
          body,
          auth: true,
        });
      },
      /** The event's latest move as the caller (a holder) sees it, or null. */
      reschedule(eventId: string) {
        return request<HolderRescheduleResult>(
          `/api/mobile/events/${encodeURIComponent(eventId)}/reschedule`,
          { method: "GET", auth: true },
        );
      },
      /** Keep my tickets for the new date. */
      keepAfterReschedule(eventId: string) {
        return request<RescheduleChoiceResult>(
          `/api/mobile/events/${encodeURIComponent(eventId)}/reschedule/keep`,
          { method: "POST", auth: true },
        );
      },
      /** Give my tickets back for the ticket price and the service fee. */
      refundAfterReschedule(eventId: string) {
        return request<RescheduleChoiceResult>(
          `/api/mobile/events/${encodeURIComponent(eventId)}/reschedule/refund`,
          { method: "POST", auth: true },
        );
      },
    },

    paymentMethods: {
      list() {
        return request<ApiEnvelope<PaymentMethodRow[]>>(
          "/api/mobile/payment-methods",
          { method: "GET", auth: true },
        );
      },
      /** Text a code to a mobile money number before it is saved (a wallet
       *  or a payout account); `needsCode: false` for the caller's own
       *  verified phone. */
      momoCode(body: RequestMomoCodeBody) {
        return request<ApiEnvelope<MomoCodeData>>(
          "/api/mobile/payment-methods/momo-code",
          { method: "POST", body, auth: true },
        );
      },
      /** Add a mobile money wallet (network + phone, and the code momoCode
       *  texted unless the number is the caller's own verified phone). */
      addMomo(body: AddMomoWalletBody) {
        return request<ApiEnvelope<PaymentMethodRow>>(
          "/api/mobile/payment-methods",
          { method: "POST", body, auth: true },
        );
      },
      /** Start the GHS 1 card-verification charge. Open `authorizationUrl`
       *  in a browser session, then call confirmCard(reference) once it
       *  closes. */
      initCard() {
        return request<ApiEnvelope<CardVerificationInitData>>(
          "/api/mobile/payment-methods/card/init",
          { method: "POST", auth: true },
        );
      },
      /** Finish the card save after the verification popup closes — verifies
       *  the charge, captures the reusable authorization, refunds the GHS 1,
       *  saves the card. */
      confirmCard(reference: string, label?: string) {
        return request<ApiEnvelope<PaymentMethodRow>>(
          "/api/mobile/payment-methods/card/confirm",
          { method: "POST", body: { reference, label }, auth: true },
        );
      },
      remove(paymentMethodId: string) {
        return request<ApiEnvelope<never>>(
          "/api/mobile/payment-methods/remove",
          { method: "POST", body: { paymentMethodId }, auth: true },
        );
      },
      setDefault(paymentMethodId: string) {
        return request<ApiEnvelope<never>>(
          "/api/mobile/payment-methods/default",
          { method: "POST", body: { paymentMethodId }, auth: true },
        );
      },
    },

    // Markets: what makes the app local (open markets, the viewer's locale
    // context, display rates, feature flags) and the market of a venue point.
    /**
     * Address search for location fields (PROJECT.md §45): Google Places
     * suggestions asked by the server, so no paid Google key lives in the
     * app. `session` is one token for the typing and the pick that ends it.
     * Works signed out.
     */
    addresses: {
      suggest(params: {
        q: string;
        session: string;
        lat?: number | null;
        lng?: number | null;
      }) {
        const q = new URLSearchParams({ q: params.q, session: params.session });
        if (params.lat != null && params.lng != null) {
          q.set("lat", params.lat.toFixed(3));
          q.set("lng", params.lng.toFixed(3));
        }
        return request<ApiEnvelope<AddressSuggestion[]>>(
          `/api/mobile/addresses/suggest?${q.toString()}`,
          { method: "GET", auth: true },
        );
      },
      resolve(params: { placeId: string; session: string }) {
        const q = new URLSearchParams(params);
        return request<ApiEnvelope<ResolvedAddress>>(
          `/api/mobile/addresses/resolve?${q.toString()}`,
          { method: "GET", auth: true },
        );
      },
    },

    markets: {
      context(params: {
        platform: "ios" | "android";
        country?: string | null;
        /** The browsing area's centre; the server finds its country. */
        lat?: number | null;
        lng?: number | null;
        appVersion?: string | null;
        installId?: string | null;
        tz?: string | null;
        locale?: string | null;
      }) {
        const q = new URLSearchParams();
        q.set("platform", params.platform);
        if (params.country) q.set("country", params.country);
        if (params.lat != null && params.lng != null) {
          q.set("lat", params.lat.toFixed(3));
          q.set("lng", params.lng.toFixed(3));
        }
        if (params.appVersion) q.set("appVersion", params.appVersion);
        if (params.installId) q.set("installId", params.installId);
        if (params.tz) q.set("tz", params.tz);
        if (params.locale) q.set("locale", params.locale);
        // Signed out is fine: the helper only attaches a token when it has one.
        return request<ApiEnvelope<MarketContextResult>>(
          `/api/mobile/markets/context?${q.toString()}`,
          { method: "GET", auth: true },
        );
      },
      /** The market (currency, zone) of a venue point, for the create/edit forms. */
      at(params: { lat: number; lng: number; country?: string | null }) {
        const q = new URLSearchParams({
          lat: String(params.lat),
          lng: String(params.lng),
        });
        if (params.country) q.set("country", params.country);
        return request<ApiEnvelope<ListingMarket>>(
          `/api/mobile/markets/at?${q.toString()}`,
          { method: "GET", auth: true },
        );
      },
      /**
       * Whether the signed-in person asked to be told when Abonten launches
       * in the area at this point ("Tell me when it launches").
       */
      waitlistStatus(params: { lat: number; lng: number }) {
        const q = new URLSearchParams({
          lat: params.lat.toFixed(3),
          lng: params.lng.toFixed(3),
        });
        return request<ApiEnvelope<AreaWaitlistStatus>>(
          `/api/mobile/markets/waitlist?${q.toString()}`,
          { method: "GET", auth: true },
        );
      },
      /** Joins the waiting list; 409 when Abonten is already open there. */
      joinWaitlist(body: AreaWaitlistJoinBody) {
        return request<ApiEnvelope<AreaWaitlistStatus>>(
          "/api/mobile/markets/waitlist",
          { method: "POST", body, auth: true },
        );
      },
      leaveWaitlist(params: { lat: number; lng: number }) {
        const q = new URLSearchParams({
          lat: params.lat.toFixed(3),
          lng: params.lng.toFixed(3),
        });
        return request<ApiEnvelope<AreaWaitlistStatus>>(
          `/api/mobile/markets/waitlist?${q.toString()}`,
          { method: "DELETE", auth: true },
        );
      },
    },

    // Market-aware payment helpers.
    paymentsCatalog: {
      /**
       * How this order can be paid: the order's market decides the methods
       * (card, bank transfer, USSD, Apple Pay…); `saved` says which wallet
       * entries work there. Pass the chosen `method` (or a usable saved
       * `paymentMethodId`) to the matching checkout attempt call.
       */
      options(
        target:
          | { kind: "ticket"; checkoutSessionIds: string[] }
          | { kind: "event" | "place" | "spotlight"; checkoutId: string }
          | { kind: "plan"; planId: string }
          | { kind: "shop"; shopId: string }
          | {
              kind: "tool";
              toolKind: "announcement_boost" | "shop_feature";
              subjectId: string;
            },
      ) {
        const q = new URLSearchParams({
          kind: target.kind === "tool" ? target.toolKind : target.kind,
        });
        if (target.kind === "ticket")
          q.set("ids", target.checkoutSessionIds.join(","));
        else if (target.kind === "plan") q.set("id", target.planId);
        else if (target.kind === "shop") q.set("id", target.shopId);
        else if (target.kind === "tool") q.set("id", target.subjectId);
        else q.set("id", target.checkoutId);
        return request<ApiEnvelope<CheckoutPaymentOptions>>(
          `/api/mobile/payments/options?${q.toString()}`,
          { method: "GET", auth: true },
        );
      },
      /** Live mobile money networks for the person's market (add-wallet picker). */
      momoNetworks() {
        return request<ApiEnvelope<MomoNetwork[]>>(
          "/api/mobile/payments/momo-networks",
          { method: "GET", auth: true },
        );
      },
    },

    devices: {
      /** Save this device's Expo push token for the signed-in user. */
      register(body: DeviceRegisterBody) {
        return request<DeviceTokenResult>("/api/mobile/devices/register", {
          method: "POST",
          body,
          auth: true,
        });
      },
      /** Drop this device's push token (on sign-out). */
      unregister(token: string) {
        return request<DeviceTokenResult>("/api/mobile/devices/unregister", {
          method: "POST",
          body: { token },
          auth: true,
        });
      },
      /** Settings › Security: sign out of every other device. This phone
       *  stays signed in and keeps its notifications (`keepDeviceToken`). */
      signOutOthers(keepDeviceToken: string | null) {
        return request<ApiEnvelope<undefined>>(
          "/api/mobile/devices/sign-out-others",
          { method: "POST", body: { keepDeviceToken }, auth: true },
        );
      },
    },

    organizer: {
      /** Dashboard KPIs for the period + its comparison window. */
      overview(period: OrganizerDashboardPeriod = "30d") {
        return request<OrganizerOverviewResult>(
          `/api/mobile/organizer/overview?period=${period}${deviceZoneParam()}`,
          { method: "GET", auth: true },
        );
      },
      /** Balance figures per currency (pending / available / total). */
      finance() {
        return request<OrganizerFinanceResult>(
          "/api/mobile/organizer/finance",
          { method: "GET", auth: true },
        );
      },
      /**
       * The whole Dashboard screen for the period in one call: every widget
       * section (sales timeline, event performance, upcoming events, needs
       * attention, recent activity) plus, on current deploys, the KPI
       * `overview` overview() used to be a separate call for.
       */
      dashboardWidgets(period: OrganizerDashboardPeriod = "30d") {
        return request<OrganizerDashboardWidgetsResult>(
          `/api/mobile/organizer/dashboard?period=${period}${deviceZoneParam()}`,
          { method: "GET", auth: true },
        );
      },
      /** The caller's non-expired event drafts, newest first (list columns
       *  only — no jsonb payload). */
      eventDrafts() {
        return request<EventDraftsListResult>(
          "/api/mobile/organizer/event-drafts",
          { method: "GET", auth: true },
        );
      },
      /** The full payload + flyer ids for one event draft, to resume it in
       *  the create wizard. 404 if not owned, 410 if expired. */
      eventDraft(draftId: string) {
        return request<EventDraftDetailResult>(
          `/api/mobile/organizer/event-drafts/${encodeURIComponent(draftId)}`,
          { method: "GET", auth: true },
        );
      },
      /** Create (`draftId` omitted) or update an event draft. Upload a
       *  replacement flyer from the device first (kind "event_flyer") and
       *  pass its `flyerPublicId` / `flyerVersion`, or omit both to keep the
       *  current one. `expectedUpdatedAt` guards against a concurrent edit
       *  (409). */
      saveEventDraft(body: SaveEventDraftBody) {
        return request<SaveEventDraftResult>(
          "/api/mobile/organizer/event-drafts",
          { method: "POST", body, auth: true },
        );
      },
      /** Delete one event draft (row + best-effort Cloudinary flyer). */
      deleteEventDraft(draftId: string) {
        return request<DeleteEventDraftResult>(
          `/api/mobile/organizer/event-drafts/${encodeURIComponent(
            draftId,
          )}/delete`,
          { method: "POST", auth: true },
        );
      },
      /** The caller's non-expired place drafts, newest first (list columns
       *  only — no jsonb payload). */
      placeDrafts() {
        return request<PlaceDraftsListResult>(
          "/api/mobile/organizer/place-drafts",
          { method: "GET", auth: true },
        );
      },
      /** The full payload + cover ids for one place draft, to resume it in
       *  the create wizard. 404 if not owned, 410 if expired. */
      placeDraft(draftId: string) {
        return request<PlaceDraftDetailResult>(
          `/api/mobile/organizer/place-drafts/${encodeURIComponent(draftId)}`,
          { method: "GET", auth: true },
        );
      },
      /** Create (`draftId` omitted) or update a place draft. Upload a
       *  replacement cover from the device first (kind "place_photo") and
       *  pass its `coverPublicId` / `coverVersion`, or omit both to keep the
       *  current one. `expectedUpdatedAt` guards against a concurrent edit
       *  (409). */
      savePlaceDraft(body: SavePlaceDraftBody) {
        return request<SavePlaceDraftResult>(
          "/api/mobile/organizer/place-drafts",
          { method: "POST", body, auth: true },
        );
      },
      /** Delete one place draft (row + best-effort Cloudinary cover). */
      deletePlaceDraft(draftId: string) {
        return request<DeletePlaceDraftResult>(
          `/api/mobile/organizer/place-drafts/${encodeURIComponent(
            draftId,
          )}/delete`,
          { method: "POST", auth: true },
        );
      },
      /** The caller's own events, newest first, every status. */
      events(params?: { cursor?: string | null; pageSize?: number }) {
        const query = new URLSearchParams();
        if (params?.cursor) query.set("cursor", params.cursor);
        if (params?.pageSize) query.set("pageSize", String(params.pageSize));
        const qs = query.toString();
        return request<PaginatedResult<UserPostType>>(
          `/api/mobile/organizer/events${qs ? `?${qs}` : ""}`,
          { method: "GET", auth: true },
        );
      },
      /** Paginated transactions feed (sales, fees, refunds, payouts). */
      ledger(params?: { cursor?: string | null; pageSize?: number }) {
        const query = new URLSearchParams();
        if (params?.cursor) query.set("cursor", params.cursor);
        if (params?.pageSize) query.set("pageSize", String(params.pageSize));
        const qs = query.toString();
        return request<PaginatedResult<OrganizerLedgerTransactionRow>>(
          `/api/mobile/organizer/ledger${qs ? `?${qs}` : ""}`,
          { method: "GET", auth: true },
        );
      },

      /** Active payout destinations. */
      payoutAccounts() {
        return request<PayoutAccountsResult>(
          "/api/mobile/organizer/payout-accounts",
          { method: "GET", auth: true },
        );
      },
      /** Add a payout destination (mobile money or bank). */
      addPayoutAccount(body: AddPayoutAccountBody) {
        return request<AddPayoutAccountResult>(
          "/api/mobile/organizer/payout-accounts",
          { method: "POST", body, auth: true },
        );
      },
      removePayoutAccount(payoutAccountId: string) {
        return request<MutatePayoutAccountResult>(
          "/api/mobile/organizer/payout-accounts/remove",
          { method: "POST", body: { payoutAccountId }, auth: true },
        );
      },
      setDefaultPayoutAccount(payoutAccountId: string) {
        return request<MutatePayoutAccountResult>(
          "/api/mobile/organizer/payout-accounts/default",
          { method: "POST", body: { payoutAccountId }, auth: true },
        );
      },
      /** Withdrawal history, newest first (simple offset pagination). */
      payouts(params?: { offset?: number; limit?: number }) {
        const query = new URLSearchParams();
        if (params?.offset) query.set("offset", String(params.offset));
        if (params?.limit) query.set("limit", String(params.limit));
        const qs = query.toString();
        return request<PayoutsResult>(
          `/api/mobile/organizer/payouts${qs ? `?${qs}` : ""}`,
          { method: "GET", auth: true },
        );
      },
      /** Request a withdrawal to a saved payout account. */
      requestPayout(body: RequestPayoutBody) {
        return request<RequestPayoutResult>("/api/mobile/organizer/payout", {
          method: "POST",
          body,
          auth: true,
        });
      },
      /** Server-verified impact counts for the cancel-event confirm screen. */
      eventCancellationImpact(eventId: string) {
        return request<EventCancellationImpactResult>(
          `/api/mobile/organizer/events/cancellation-impact?eventId=${encodeURIComponent(
            eventId,
          )}`,
          { method: "GET", auth: true },
        );
      },
      /** Cancel an event: release tickets, start refunds, notify attendees. */
      cancelEvent(eventId: string) {
        return request<CancelEventResult>(
          "/api/mobile/organizer/events/cancel",
          { method: "POST", body: { eventId }, auth: true },
        );
      },
      /**
       * Full Event Insights payload (overview, finance, ticket-type / promo /
       * per-date breakdowns, returning-attendee stats) for the period, in one
       * call. 403 if the event isn't the caller's.
       */
      eventInsights(eventId: string, period: OrganizerDashboardPeriod = "all") {
        return request<EventInsightsResult>(
          `/api/mobile/organizer/events/${encodeURIComponent(
            eventId,
          )}/analytics?period=${period}${deviceZoneParam()}`,
          { method: "GET", auth: true },
        );
      },
      /**
       * The caller's own event row for prefilling the edit form, plus
       * `hasConfirmedParticipation` (dates / location / capacity locked).
       * 404 if the event isn't the caller's.
       */
      eventEditContext(eventId: string) {
        return request<EventEditContextResult>(
          `/api/mobile/organizer/events/${encodeURIComponent(eventId)}/edit`,
          { method: "GET", auth: true },
        );
      },
      /**
       * Edit the core, non-ticketing fields of the caller's own event. A
       * replacement flyer is uploaded from the device first; pass its
       * `flyerPublicId` / `flyerVersion`, or omit both to keep the current
       * one. Ticket types are a separate endpoint.
       */
      updateEvent(eventId: string, body: UpdateEventBody) {
        return request<UpdateEventResult>(
          `/api/mobile/organizer/events/${encodeURIComponent(eventId)}`,
          { method: "PATCH", body, auth: true },
        );
      },
      /**
       * Replace the caller's event's ticket types. Editable only until the
       * event's first confirmed ticket (409 after).
       */
      updateEventTicketTypes(
        eventId: string,
        body: UpdateEventTicketTypesBody,
      ) {
        return request<UpdateEventTicketTypesResult>(
          `/api/mobile/organizer/events/${encodeURIComponent(
            eventId,
          )}/ticket-types`,
          { method: "PUT", body, auth: true },
        );
      },
      /**
       * What each ticket type includes (its note), changed on its own:
       * allowed before and after the first sale (it changes no money).
       */
      updateTicketTypeNotes(eventId: string, body: UpdateTicketTypeNotesBody) {
        return request<UpdateTicketTypeNotesResult>(
          `/api/mobile/organizer/events/${encodeURIComponent(
            eventId,
          )}/ticket-types/notes`,
          { method: "PUT", body, auth: true },
        );
      },
      /**
       * Adds shows to a listing's run (a weekly pattern or dates), or makes
       * a separate copy with one date (body.separate).
       */
      addEventShows(eventId: string, body: AddEventShowsBody) {
        return request<AddEventShowsResult>(
          `/api/mobile/organizer/events/${encodeURIComponent(eventId)}/shows`,
          { method: "POST", body, auth: true },
        );
      },
      /** The account's other runs that could join this listing's run. */
      joinableRuns(eventId: string) {
        return request<JoinableRunsResult>(
          `/api/mobile/organizer/events/${encodeURIComponent(eventId)}/shows/join`,
          { method: "GET", auth: true },
        );
      },
      /** Brings another listing, with every show of its run, into this run. */
      joinEventRuns(eventId: string, body: JoinEventRunsBody) {
        return request<JoinEventRunsResult>(
          `/api/mobile/organizer/events/${encodeURIComponent(eventId)}/shows/join`,
          { method: "POST", body, auth: true },
        );
      },
      /**
       * What "Move to a team" can offer for one of the caller's own events:
       * the teams they own, how many listings move, whether sales stop it.
       */
      moveEventToTeamOptions(eventId: string) {
        return request<MoveEventToTeamOptionsResult>(
          `/api/mobile/organizer/events/${encodeURIComponent(eventId)}/move-to-team`,
          { method: "GET", auth: true },
        );
      },
      /** Moves one of the caller's own events (its whole run) into a team. */
      moveEventToTeam(eventId: string, body: MoveEventToTeamBody) {
        return request<MoveEventToTeamResult>(
          `/api/mobile/organizer/events/${encodeURIComponent(eventId)}/move-to-team`,
          { method: "POST", body, auth: true },
        );
      },
      /** Gives free tickets of one of the event's types to a named person. */
      giveComplimentaryTickets(
        eventId: string,
        body: GiveComplimentaryTicketsBody,
      ) {
        return request<GiveComplimentaryTicketsResult>(
          `/api/mobile/organizer/events/${encodeURIComponent(eventId)}/complimentary`,
          { method: "POST", body, auth: true },
        );
      },
      /** "Last time": the organizer's earlier events this one may follow. */
      previousEditionOptions(eventId: string) {
        return request<PreviousEditionChoiceResult>(
          `/api/mobile/organizer/events/${encodeURIComponent(eventId)}/last-time`,
          { method: "GET", auth: true },
        );
      },
      /** Names (or clears, with null) the event's previous edition. */
      setPreviousEdition(eventId: string, previousEventId: string | null) {
        return request<SetPreviousEditionResult>(
          `/api/mobile/organizer/events/${encodeURIComponent(eventId)}/last-time`,
          { method: "PUT", body: { previousEventId }, auth: true },
        );
      },
      /** The event's photos besides the flyer (docs/architecture/event-photos.md). */
      eventPhotos(eventId: string) {
        return request<EventPhotosResult>(
          `/api/mobile/organizer/events/${encodeURIComponent(eventId)}/photos`,
          { method: "GET", auth: true },
        );
      },
      /** Saves the whole photo list in order; returns it as saved. */
      saveEventPhotos(eventId: string, body: SaveEventPhotosBody) {
        return request<EventPhotosResult>(
          `/api/mobile/organizer/events/${encodeURIComponent(eventId)}/photos`,
          { method: "PUT", body, auth: true },
        );
      },
      /** Whether the event can move to a new date, and who would be told. */
      rescheduleSetup(eventId: string) {
        return request<RescheduleSetupResult>(
          `/api/mobile/organizer/events/${encodeURIComponent(eventId)}/reschedule`,
          { method: "GET", auth: true },
        );
      },
      /**
       * Moves the event to a new date with a message; every holder is told
       * and may keep their tickets or give them back for a full refund.
       */
      rescheduleEvent(eventId: string, body: RescheduleEventBody) {
        return request<RescheduleEventResult>(
          `/api/mobile/organizer/events/${encodeURIComponent(eventId)}/reschedule`,
          { method: "POST", body, auth: true },
        );
      },
      /** Sells a pass on every show of the event's run still to come. */
      addShowPass(eventId: string, body: AddShowPassBody) {
        return request<AddShowPassResult>(
          `/api/mobile/organizer/events/${encodeURIComponent(eventId)}/passes`,
          { method: "POST", body, auth: true },
        );
      },
      /**
       * Replace the caller's event's automatic group prices (an empty list
       * removes them). Editable any time; 403 when group pricing is not
       * switched on for the organizer.
       */
      setEventGroupPrices(eventId: string, body: SetEventGroupPricesBody) {
        return request<SetEventGroupPricesResult>(
          `/api/mobile/organizer/events/${encodeURIComponent(
            eventId,
          )}/group-prices`,
          { method: "PUT", body, auth: true },
        );
      },
      /**
       * The Promotion tab payload: seeded tiers, the current active promotion
       * (if any), and whether a new promotion is ineligible. 403 if the event
       * isn't the caller's.
       */
      eventPromotionContext(eventId: string) {
        return request<EventPromotionContextResult>(
          `/api/mobile/organizer/events/${encodeURIComponent(
            eventId,
          )}/promotion`,
          { method: "GET", auth: true },
        );
      },
      /**
       * Reserve step: create a pending event-promotion checkout priced from
       * the seeded tier, and get its id + amount for the payment screen.
       */
      /**
       * The commission the organizer offers promoters on this event and how
       * promoters' sales are going. 403 if the event isn't the caller's.
       */
      eventPromoterCommission(eventId: string) {
        return request<EventPromoterCommissionResult>(
          `/api/mobile/organizer/events/${encodeURIComponent(
            eventId,
          )}/promoter-commission`,
          { method: "GET", auth: true },
        );
      },
      /**
       * Sets the promoter commission (basis points), or stops it (null);
       * `invitedOnly` says only the promoters on the list earn (X33).
       */
      setEventPromoterCommission(
        eventId: string,
        rateBps: number | null,
        invitedOnly?: boolean,
      ) {
        return request<EventPromoterCommissionResult>(
          `/api/mobile/organizer/events/${encodeURIComponent(
            eventId,
          )}/promoter-commission`,
          {
            method: "PUT",
            body:
              invitedOnly === undefined
                ? { rateBps }
                : { rateBps, invitedOnly },
            auth: true,
          },
        );
      },
      /**
       * Adds a promoter by username (their own rate, or the event's when
       * null), or changes the rate of one on the list. Adding a member of
       * the team takes an Owner (X36).
       */
      addEventPromoter(
        eventId: string,
        input: { username: string; rateBps: number | null },
      ) {
        return request<EventPromoterCommissionResult>(
          `/api/mobile/organizer/events/${encodeURIComponent(
            eventId,
          )}/promoters`,
          { method: "POST", body: input, auth: true },
        );
      },
      /** Takes a promoter off the event. */
      removeEventPromoter(eventId: string, promoterId: string) {
        return request<EventPromoterCommissionResult>(
          `/api/mobile/organizer/events/${encodeURIComponent(
            eventId,
          )}/promoters/${encodeURIComponent(promoterId)}`,
          { method: "DELETE", auth: true },
        );
      },
      /**
       * The Pay small small switch for one of the caller's events, and what
       * plans hold on it (PROJECT.md §67). `available` is false while the
       * programme is not open to this organizer.
       */
      eventTicketPlans(eventId: string) {
        return request<EventTicketPlanSettingResult>(
          `/api/mobile/organizer/events/${encodeURIComponent(
            eventId,
          )}/ticket-plans`,
          { method: "GET", auth: true },
        );
      },
      /** On lets buyers pay small small; off stops new plans only. */
      setEventTicketPlans(eventId: string, enabled: boolean) {
        return request<EventTicketPlanSettingResult>(
          `/api/mobile/organizer/events/${encodeURIComponent(
            eventId,
          )}/ticket-plans`,
          { method: "PUT", body: { enabled }, auth: true },
        );
      },
      /**
       * May guests send this event's tickets to friends (on unless the
       * organizer switched it off), and is the programme open to them.
       */
      eventTicketTransfers(eventId: string) {
        return request<EventTicketTransferSettingResult>(
          `/api/mobile/organizer/events/${encodeURIComponent(
            eventId,
          )}/ticket-transfers`,
          { method: "GET", auth: true },
        );
      },
      /** Off stops new offers; open ones can still be answered. */
      setEventTicketTransfers(eventId: string, enabled: boolean) {
        return request<EventTicketTransferSettingResult>(
          `/api/mobile/organizer/events/${encodeURIComponent(
            eventId,
          )}/ticket-transfers`,
          { method: "PUT", body: { enabled }, auth: true },
        );
      },
      promoteEvent(eventId: string, tierId: number) {
        return request<PromoteEventResult>(
          `/api/mobile/organizer/events/${encodeURIComponent(eventId)}/promote`,
          { method: "POST", body: { tierId }, auth: true },
        );
      },
      /**
       * Cursor-paginated attendee list for one of the caller's own events,
       * each row carrying the attendee's real account email / phone.
       * `row.ticket?.status === "used"` means checked in. 403 if not owned.
       */
      eventAttendees(
        eventId: string,
        params?: { cursor?: string | null; pageSize?: number },
      ) {
        const query = new URLSearchParams();
        if (params?.cursor) query.set("cursor", params.cursor);
        if (params?.pageSize) query.set("pageSize", String(params.pageSize));
        const qs = query.toString();
        return request<PaginatedResult<AttendanceRow>>(
          `/api/mobile/organizer/events/${encodeURIComponent(
            eventId,
          )}/attendees${qs ? `?${qs}` : ""}`,
          { method: "GET", auth: true },
        );
      },
      /**
       * Flip one ticket between checked-in (`true`) and not (`false`) — the
       * same transition as the web attendee list's Check in / undo buttons.
       * 403 unless the caller owns the ticket's event.
       */
      checkInTicket(
        ticketId: string,
        checkedIn: boolean,
        eventId?: string | null,
      ) {
        return request<CheckInTicketResult>(
          `/api/mobile/organizer/tickets/${encodeURIComponent(
            ticketId,
          )}/check-in`,
          {
            method: "POST",
            // Scopes the scan to the gate doing it — see checkInTicketCore.
            body: eventId ? { checkedIn, eventId } : { checkedIn },
            auth: true,
          },
        );
      },
      /**
       * The caller's own event's promo codes, newest first, with usage
       * counts. 403 if not owned.
       */
      eventPromoCodes(eventId: string) {
        return request<EventPromoCodesResult>(
          `/api/mobile/organizer/events/${encodeURIComponent(
            eventId,
          )}/promo-codes`,
          { method: "GET", auth: true },
        );
      },
      /**
       * Add a promo code to the caller's own existing event. 409 when the
       * event already has that code, 400 on a free event. 403 if not owned.
       */
      createPromoCode(eventId: string, body: CreatePromoCodeBody) {
        return request<CreatePromoCodeResult>(
          `/api/mobile/organizer/events/${encodeURIComponent(
            eventId,
          )}/promo-codes`,
          { method: "POST", body, auth: true },
        );
      },
      /**
       * Edit the terms of one existing promo code (discount, usage cap,
       * expiry, active flag) — never its text or event. 403 unless the
       * caller owns the code's event.
       */
      updatePromoCode(body: UpdatePromoCodeBody) {
        return request<UpdatePromoCodeResult>(
          "/api/mobile/organizer/promo-codes/update",
          { method: "POST", body, auth: true },
        );
      },
      /**
       * Remove one promo code. A code that has already been redeemed is
       * deactivated instead (`deactivatedOnly: true`) so its usage history
       * survives. 403 unless the caller owns the code's event.
       */
      deletePromoCode(promoCodeId: string) {
        return request<DeletePromoCodeResult>(
          "/api/mobile/organizer/promo-codes/delete",
          { method: "POST", body: { promoCodeId }, auth: true },
        );
      },
      /** The caller's own places, newest first, every status. */
      places(params?: { cursor?: string | null; pageSize?: number }) {
        const query = new URLSearchParams();
        if (params?.cursor) query.set("cursor", params.cursor);
        if (params?.pageSize) query.set("pageSize", String(params.pageSize));
        const qs = query.toString();
        return request<PaginatedResult<OrganizerPlaceRow>>(
          `/api/mobile/organizer/places${qs ? `?${qs}` : ""}`,
          { method: "GET", auth: true },
        );
      },
      /**
       * Owner-only stat counts for one place (views / directions / phone /
       * whatsapp / favorites / reviews). 404 if the place isn't the caller's.
       */
      placeInsights(placeId: string) {
        return request<PlaceInsightsResult>(
          `/api/mobile/organizer/places/${encodeURIComponent(
            placeId,
          )}/insights`,
          { method: "GET", auth: true },
        );
      },
      /**
       * The caller's own place row (editable fields) + its weekly hours +
       * its services — one read to prefill the per-place management forms.
       * 404 if the place isn't the caller's.
       */
      placeManageContext(placeId: string) {
        return request<PlaceManageContextResult>(
          `/api/mobile/organizer/places/${encodeURIComponent(placeId)}/manage`,
          { method: "GET", auth: true },
        );
      },
      /**
       * Edit a place's core fields (name / description / category / contact
       * / location / cover). A replacement cover is uploaded from the device
       * first; pass `coverPublicId` / `coverVersion`, or omit both to keep
       * the current one. Hours / services are separate endpoints.
       */
      updatePlace(placeId: string, body: UpdatePlaceBody) {
        return request<UpdatePlaceResult>(
          `/api/mobile/organizer/places/${encodeURIComponent(placeId)}`,
          { method: "PATCH", body, auth: true },
        );
      },
      /** Replace a place's whole weekly opening-hours schedule. */
      updatePlaceHours(
        placeId: string,
        openingHours: PlaceOpeningHoursInput[],
      ) {
        return request<PlaceHoursStatusResult>(
          `/api/mobile/organizer/places/${encodeURIComponent(placeId)}/hours`,
          { method: "PUT", body: { openingHours }, auth: true },
        );
      },
      /**
       * Add a special date (a holiday) to a place's hours, or replace the
       * one already set for that date. Today or later, up to a year ahead.
       */
      addPlaceSpecialHours(placeId: string, body: AddPlaceSpecialHoursBody) {
        return request<PlaceSpecialHoursResult>(
          `/api/mobile/organizer/places/${encodeURIComponent(
            placeId,
          )}/special-hours`,
          { method: "POST", body, auth: true },
        );
      },
      /** Remove one special date from a place's hours. */
      removePlaceSpecialHours(placeId: string, specialHoursId: string) {
        return request<PlaceSpecialHoursResult>(
          `/api/mobile/organizer/places/${encodeURIComponent(
            placeId,
          )}/special-hours/${encodeURIComponent(specialHoursId)}`,
          { method: "DELETE", auth: true },
        );
      },
      /**
       * Set (or clear, with `status: null`) a place's temporary-closed
       * status. A note without a status is dropped.
       */
      setPlaceStatus(placeId: string, body: SetPlaceStatusBody) {
        return request<PlaceHoursStatusResult>(
          `/api/mobile/organizer/places/${encodeURIComponent(placeId)}/status`,
          { method: "POST", body, auth: true },
        );
      },
      /** Add a service to one of the caller's places. */
      addPlaceService(placeId: string, body: AddPlaceServiceBody) {
        return request<PlaceServiceResult>(
          `/api/mobile/organizer/places/${encodeURIComponent(
            placeId,
          )}/services`,
          { method: "POST", body, auth: true },
        );
      },
      /**
       * Edit one service (`null` clears a field, an omitted key leaves it).
       * 403 unless the caller owns the service's place.
       */
      updatePlaceService(
        placeId: string,
        serviceId: string,
        body: UpdatePlaceServiceBody,
      ) {
        return request<PlaceServiceResult>(
          `/api/mobile/organizer/places/${encodeURIComponent(
            placeId,
          )}/services/${encodeURIComponent(serviceId)}`,
          { method: "PATCH", body, auth: true },
        );
      },
      /** Remove one service. 403 unless the caller owns its place. */
      removePlaceService(placeId: string, serviceId: string) {
        return request<PlaceServiceResult>(
          `/api/mobile/organizer/places/${encodeURIComponent(
            placeId,
          )}/services/${encodeURIComponent(serviceId)}/delete`,
          { method: "POST", auth: true },
        );
      },
      /**
       * Record one gallery photo after uploading its bytes straight to
       * Cloudinary via uploads.signature("place_photo"). 403 if the
       * publicId isn't in this caller's place_photos folder.
       */
      addPlacePhoto(placeId: string, body: AddPlacePhotoBody) {
        return request<PlacePhotoResult>(
          `/api/mobile/organizer/places/${encodeURIComponent(placeId)}/photos`,
          { method: "POST", body, auth: true },
        );
      },
      /** Set each gallery photo's position to its index in `photoIds`. */
      reorderPlacePhotos(placeId: string, photoIds: string[]) {
        return request<PlacePhotoResult>(
          `/api/mobile/organizer/places/${encodeURIComponent(
            placeId,
          )}/photos/reorder`,
          { method: "POST", body: { photoIds }, auth: true },
        );
      },
      /** Remove one gallery photo (row + best-effort Cloudinary asset). */
      removePlacePhoto(placeId: string, photoId: string) {
        return request<PlacePhotoResult>(
          `/api/mobile/organizer/places/${encodeURIComponent(
            placeId,
          )}/photos/${encodeURIComponent(photoId)}/delete`,
          { method: "POST", auth: true },
        );
      },
      /** Promote an existing gallery photo to the place's cover. */
      setPlaceCover(placeId: string, photoId: string) {
        return request<PlacePhotoResult>(
          `/api/mobile/organizer/places/${encodeURIComponent(
            placeId,
          )}/photos/${encodeURIComponent(photoId)}/set-cover`,
          { method: "POST", auth: true },
        );
      },
      /**
       * Cursor-paginated booking requests for one of the caller's own
       * places. Omit `status` for the "All" view. 403 if not owned.
       */
      placeBookings(
        placeId: string,
        params?: {
          status?: BookingStatus;
          cursor?: string | null;
          pageSize?: number;
        },
      ) {
        const query = new URLSearchParams();
        if (params?.status) query.set("status", params.status);
        if (params?.cursor) query.set("cursor", params.cursor);
        if (params?.pageSize) query.set("pageSize", String(params.pageSize));
        const qs = query.toString();
        return request<PaginatedResult<OwnerPlaceBooking>>(
          `/api/mobile/organizer/places/${encodeURIComponent(
            placeId,
          )}/bookings${qs ? `?${qs}` : ""}`,
          { method: "GET", auth: true },
        );
      },
      /**
       * Accept or decline a pending booking request. 409 if it was already
       * responded to; 403 unless the caller owns the booking's place. The
       * customer is notified either way.
       */
      respondToPlaceBooking(placeId: string, body: RespondToPlaceBookingBody) {
        return request<PlaceBookingRespondResult>(
          `/api/mobile/organizer/places/${encodeURIComponent(
            placeId,
          )}/bookings/respond`,
          { method: "POST", body, auth: true },
        );
      },
      /**
       * Cursor-paginated approved reviews for one of the caller's own
       * places (the same list the public detail page shows). 403 if not
       * owned.
       */
      placeReviews(
        placeId: string,
        params?: { cursor?: string | null; pageSize?: number },
      ) {
        const query = new URLSearchParams();
        if (params?.cursor) query.set("cursor", params.cursor);
        if (params?.pageSize) query.set("pageSize", String(params.pageSize));
        const qs = query.toString();
        return request<PaginatedResult<OwnerPlaceReviewRow>>(
          `/api/mobile/organizer/places/${encodeURIComponent(
            placeId,
          )}/reviews${qs ? `?${qs}` : ""}`,
          { method: "GET", auth: true },
        );
      },
      /**
       * Create or edit the owner's public reply to one review. 403 unless
       * the caller owns the review's place.
       */
      respondToPlaceReview(placeId: string, body: RespondToPlaceReviewBody) {
        return request<PlaceReviewRespondResult>(
          `/api/mobile/organizer/places/${encodeURIComponent(
            placeId,
          )}/reviews/respond`,
          { method: "POST", body, auth: true },
        );
      },
      /**
       * Remove the owner's public reply to one review. Idempotent. 403
       * unless the caller owns the review's place.
       */
      deletePlaceReviewResponse(placeId: string, reviewId: string) {
        return request<PlaceReviewRespondResult>(
          `/api/mobile/organizer/places/${encodeURIComponent(
            placeId,
          )}/reviews/respond?reviewId=${encodeURIComponent(reviewId)}`,
          { method: "DELETE", auth: true },
        );
      },
      /**
       * The Promotion tab payload for one of the caller's own places: the
       * seeded tiers + the current active promotion (if any). 403 if not
       * owned.
       */
      placePromotionContext(placeId: string) {
        return request<PlacePromotionContextResult>(
          `/api/mobile/organizer/places/${encodeURIComponent(
            placeId,
          )}/promotion`,
          { method: "GET", auth: true },
        );
      },
      /**
       * Reserve step: create a pending place-promotion checkout priced from
       * the seeded tier, and get its id + amount for the payment screen.
       */
      /**
       * The place's check-in QR code right now (it changes every 30 seconds;
       * call again at expiresAt) and its visit figures. Owner only.
       */
      placeVisitCode(placeId: string) {
        return request<PlaceVisitPanelResult>(
          `/api/mobile/organizer/places/${encodeURIComponent(
            placeId,
          )}/visit-code`,
          { method: "GET", auth: true },
        );
      },
      promotePlace(placeId: string, tierId: number) {
        return request<PromotePlaceResult>(
          `/api/mobile/organizer/places/${encodeURIComponent(placeId)}/promote`,
          { method: "POST", body: { tierId }, auth: true },
        );
      },
    },

    rewards: {
      /**
       * What the caller earns by sharing this event: their own rate if the
       * organizer added them as a promoter, else the event's; null when
       * there is nothing to earn.
       */
      promoterOffer(eventId: string) {
        return request<EventPromoterOfferResult>(
          `/api/mobile/rewards/promoter-offer?eventId=${encodeURIComponent(
            eventId,
          )}`,
          { method: "GET", auth: true },
        );
      },
      /** The caller's Abonten Credit balance + whether Rewards is on for them. */
      summary() {
        return request<CreditSummaryResult>("/api/mobile/rewards/summary", {
          method: "GET",
          auth: true,
        });
      },
      /** Credit activity, newest first (opaque cursor). */
      activity(params?: { cursor?: string | null; pageSize?: number }) {
        const query = new URLSearchParams();
        if (params?.cursor) query.set("cursor", params.cursor);
        if (params?.pageSize) query.set("pageSize", String(params.pageSize));
        const qs = query.toString();
        return request<CreditActivityResult>(
          `/api/mobile/rewards/activity${qs ? `?${qs}` : ""}`,
          { method: "GET", auth: true },
        );
      },
      /** Active reward terms, for "How to earn" copy. */
      program() {
        return request<RewardsProgramResult>("/api/mobile/rewards/program", {
          method: "GET",
          auth: true,
        });
      },
      /**
       * The caller's referral code for share links (created on first use);
       * code is null while referral capture is off.
       */
      referral() {
        return request<ReferralLinkResult>("/api/mobile/rewards/referral", {
          method: "GET",
          auth: true,
        });
      },
      /**
       * Log that a referral link was opened in the app (fire-and-forget).
       * Works signed out too; a signed-in visitor's touch also counts for
       * their later checkout on any device.
       */
      touch(body: ReferralTouchBody) {
        return request<ReferralTouchResult>("/api/mobile/rewards/touch", {
          method: "POST",
          body,
          auth: true,
        });
      },
      /**
       * The caller's friend-invite link, the offer, their invite stats and
       * who invited them (the code is created on first use while invites
       * are live).
       */
      invite() {
        return request<ReferralInviteResult>("/api/mobile/rewards/invite", {
          method: "GET",
          auth: true,
        });
      },
      /**
       * The caller's promotion credit (what they can spend on featuring) and
       * the monthly organizer / venue rebates it came from.
       */
      promotionCredit() {
        return request<PromotionCreditResult>(
          "/api/mobile/rewards/promotion-credit",
          { method: "GET", auth: true },
        );
      },
      /**
       * The caller's count towards the next loyalty fee rebate (null data
       * while the reward isn't live).
       */
      loyalty() {
        return request<LoyaltyProgressResult>("/api/mobile/rewards/loyalty", {
          method: "GET",
          auth: true,
        });
      },
      /**
       * Join a friend's invite. The server decides (new accounts only,
       * first bind wins); `data.result` says what happened.
       */
      bindReferral(body: ReferralBindBody) {
        return request<ReferralBindResultEnvelope>(
          "/api/mobile/rewards/referral/bind",
          { method: "POST", body, auth: true },
        );
      },
      /**
       * What the invite screen shows for a code (works signed out). With no
       * code, only `programOn`: whether friend invites are live.
       */
      resolveReferral(code?: string) {
        return request<ReferralResolveResult>(
          `/api/mobile/rewards/referral/resolve${
            code ? `?code=${encodeURIComponent(code)}` : ""
          }`,
          { method: "GET", auth: false },
        );
      },
    },

    fieldOps: {
      /**
       * Whether the Field Ops programme is on for the caller, their
       * memberships and the campaign to show (today's assignments + stats).
       * `data.current` is null for someone who isn't on a team.
       */
      me() {
        return request<FieldOpsMeResult>("/api/mobile/field-ops/me", {
          method: "GET",
          auth: true,
        });
      },
      /** The caller's own assignments in a campaign. */
      assignments(params: {
        campaignId: string;
        status?: FieldOpsAssignmentStatus;
      }) {
        const query = new URLSearchParams({ campaignId: params.campaignId });
        if (params.status) query.set("status", params.status);
        return request<FieldOpsAssignmentsResult>(
          `/api/mobile/field-ops/assignments?${query.toString()}`,
          { method: "GET", auth: true },
        );
      },
      /** Start an assignment; offline members send their GPS position. */
      startAssignment(assignmentId: string, body: FieldOpsAssignmentStartBody) {
        return request<FieldOpsAssignmentResult>(
          `/api/mobile/field-ops/assignments/${encodeURIComponent(assignmentId)}/start`,
          { method: "POST", body, auth: true },
        );
      },
      completeAssignment(assignmentId: string, campaignId: string) {
        return request<FieldOpsAssignmentResult>(
          `/api/mobile/field-ops/assignments/${encodeURIComponent(assignmentId)}/complete`,
          { method: "POST", body: { campaignId }, auth: true },
        );
      },
      /** A territory with the caller's assignments and prospects there. */
      territory(territoryId: string, campaignId: string) {
        return request<FieldOpsTerritoryViewResult>(
          `/api/mobile/field-ops/territories/${encodeURIComponent(territoryId)}?campaignId=${encodeURIComponent(campaignId)}`,
          { method: "GET", auth: true },
        );
      },
      /** Log a business found in an assigned territory. */
      createProspect(body: FieldOpsProspectCreateBody) {
        return request<FieldOpsProspectResult>(
          "/api/mobile/field-ops/prospects",
          {
            method: "POST",
            body,
            auth: true,
          },
        );
      },
      updateProspect(prospectId: string, body: FieldOpsProspectUpdateBody) {
        return request<FieldOpsProspectResult>(
          `/api/mobile/field-ops/prospects/${encodeURIComponent(prospectId)}`,
          { method: "PATCH", body, auth: true },
        );
      },
      /** The caller's onboardings in a campaign. */
      onboardings(params: {
        campaignId: string;
        status?: FieldOpsOnboardingStatus;
      }) {
        const query = new URLSearchParams({ campaignId: params.campaignId });
        if (params.status) query.set("status", params.status);
        return request<FieldOpsOnboardingsResult>(
          `/api/mobile/field-ops/onboardings?${query.toString()}`,
          { method: "GET", auth: true },
        );
      },
      /** Open (or resume, via clientRequestId) a draft onboarding. */
      startOnboarding(body: FieldOpsOnboardingStartBody) {
        return request<FieldOpsOnboardingResult>(
          "/api/mobile/field-ops/onboardings",
          { method: "POST", body, auth: true },
        );
      },
      /** The wizard's resume state. */
      onboardingDraft(onboardingId: string, campaignId: string) {
        return request<FieldOpsOnboardingDraftResult>(
          `/api/mobile/field-ops/onboardings/${encodeURIComponent(onboardingId)}?campaignId=${encodeURIComponent(campaignId)}`,
          { method: "GET", auth: true },
        );
      },
      /**
       * The photos of an event the member listed, and which ones they added
       * (docs/architecture/event-photos.md).
       */
      onboardingEventPhotos(onboardingId: string, campaignId: string) {
        return request<FieldOpsEventPhotosResult>(
          `/api/mobile/field-ops/onboardings/${encodeURIComponent(onboardingId)}/photos?campaignId=${encodeURIComponent(campaignId)}`,
          { method: "GET", auth: true },
        );
      },
      /** Saves them (the organiser's own photos stay). */
      saveOnboardingEventPhotos(
        onboardingId: string,
        body: { campaignId: string } & SaveEventPhotosBody,
      ) {
        return request<FieldOpsEventPhotosResult>(
          `/api/mobile/field-ops/onboardings/${encodeURIComponent(onboardingId)}/photos`,
          { method: "PUT", body, auth: true },
        );
      },
      /** Full detail (evidence, timeline, checklist) for the member or their lead. */
      onboardingDetail(onboardingId: string, campaignId: string) {
        return request<FieldOpsOnboardingDetailResult>(
          `/api/mobile/field-ops/onboardings/${encodeURIComponent(onboardingId)}/detail?campaignId=${encodeURIComponent(campaignId)}`,
          { method: "GET", auth: true },
        );
      },
      /** Existing listings that look like this business. */
      similarPlaces(onboardingId: string, body: FieldOpsSimilarSearchBody) {
        return request<FieldOpsSimilarPlacesResult>(
          `/api/mobile/field-ops/onboardings/${encodeURIComponent(onboardingId)}/similar`,
          { method: "POST", body, auth: true },
        );
      },
      /** Send the consent code to the business owner's phone. */
      requestOwnerOtp(onboardingId: string, body: FieldOpsOwnerOtpRequestBody) {
        return request<FieldOpsOwnerOtpResult>(
          `/api/mobile/field-ops/onboardings/${encodeURIComponent(onboardingId)}/owner-otp`,
          { method: "POST", body, auth: true },
        );
      },
      verifyOwnerOtp(
        onboardingId: string,
        body: { campaignId: string; code: string },
      ) {
        return request<FieldOpsOnboardingResult>(
          `/api/mobile/field-ops/onboardings/${encodeURIComponent(onboardingId)}/owner-otp/verify`,
          { method: "POST", body, auth: true },
        );
      },
      /** A signed upload ticket for one evidence photo (then storage.uploadToSignedUrl). */
      requestEvidenceUpload(
        onboardingId: string,
        body: FieldOpsEvidenceRequestBody,
      ) {
        return request<FieldOpsEvidenceTicketResult>(
          `/api/mobile/field-ops/onboardings/${encodeURIComponent(onboardingId)}/evidence`,
          { method: "POST", body, auth: true },
        );
      },
      removeEvidence(
        onboardingId: string,
        evidenceId: string,
        campaignId: string,
      ) {
        return request<FieldOpsRemovedResult>(
          `/api/mobile/field-ops/onboardings/${encodeURIComponent(onboardingId)}/evidence/${encodeURIComponent(evidenceId)}`,
          { method: "DELETE", body: { campaignId }, auth: true },
        );
      },
      /** Create the place under the verified owner and send it for review. */
      submitOnboarding(
        onboardingId: string,
        body: FieldOpsOnboardingSubmitBody,
      ) {
        return request<FieldOpsOnboardingResult>(
          `/api/mobile/field-ops/onboardings/${encodeURIComponent(onboardingId)}/submit`,
          { method: "POST", body, auth: true },
        );
      },
      withdrawOnboarding(
        onboardingId: string,
        body: { campaignId: string; reason?: string | null },
      ) {
        return request<FieldOpsOnboardingResult>(
          `/api/mobile/field-ops/onboardings/${encodeURIComponent(onboardingId)}/withdraw`,
          { method: "POST", body, auth: true },
        );
      },
      /**
       * Another event for this onboarding's owner, under the code they
       * already entered: no new code, for 30 days after it, and no
       * commission (@abonten/core/fieldOps/followUp).
       */
      startFollowUpOnboarding(
        onboardingId: string,
        body: { campaignId: string; clientRequestId?: string },
      ) {
        return request<FieldOpsOnboardingResult>(
          `/api/mobile/field-ops/onboardings/${encodeURIComponent(onboardingId)}/follow-up`,
          { method: "POST", body, auth: true },
        );
      },
      /**
       * The caller's own commission lines and money totals. Read-only:
       * amounts and statuses are set by the eligibility sweep.
       */
      earnings(params: { campaignId?: string } = {}) {
        const query = new URLSearchParams();
        if (params.campaignId) query.set("campaignId", params.campaignId);
        const qs = query.toString();
        return request<FieldOpsEarningsResult>(
          `/api/mobile/field-ops/earnings${qs ? `?${qs}` : ""}`,
          { method: "GET", auth: true },
        );
      },
      /** Create the event under the organiser who verified their phone. */
      submitEventOnboarding(
        onboardingId: string,
        body: FieldOpsEventSubmitBody,
      ) {
        return request<FieldOpsOnboardingResult>(
          `/api/mobile/field-ops/onboardings/${encodeURIComponent(onboardingId)}/submit-event`,
          { method: "POST", body, auth: true },
        );
      },
      /** File a claim on a listing that is already on Abonten, for its owner. */
      submitClaimAssist(onboardingId: string, body: FieldOpsClaimAssistBody) {
        return request<FieldOpsOnboardingResult>(
          `/api/mobile/field-ops/onboardings/${encodeURIComponent(onboardingId)}/claim-assist`,
          { method: "POST", body, auth: true },
        );
      },
      /** The campaign's content briefs and the caller's own deliverables. */
      content(params: { campaignId?: string } = {}) {
        const query = new URLSearchParams();
        if (params.campaignId) query.set("campaignId", params.campaignId);
        const qs = query.toString();
        return request<FieldOpsContentResult>(
          `/api/mobile/field-ops/content${qs ? `?${qs}` : ""}`,
          { method: "GET", auth: true },
        );
      },
      /** Send in a posted deliverable. Content creator only. */
      submitContent(body: FieldOpsContentSubmitBody) {
        return request<FieldOpsContentSubmissionResult>(
          "/api/mobile/field-ops/content",
          { method: "POST", body, auth: true },
        );
      },
      /** Where the caller's own earnings are sent (masked). */
      payoutDestination(campaignId: string) {
        return request<FieldOpsPayoutDestinationResult>(
          `/api/mobile/field-ops/payout-destination?campaignId=${encodeURIComponent(campaignId)}`,
          { method: "GET", auth: true },
        );
      },
      setPayoutDestination(body: FieldOpsPayoutDestinationBody) {
        return request<FieldOpsPayoutDestinationResult>(
          "/api/mobile/field-ops/payout-destination",
          { method: "PUT", body, auth: true },
        );
      },
      lead: {
        /** The team's and territories' figures, computed live. */
        performance(campaignId: string) {
          return request<FieldOpsAnalyticsResult>(
            `/api/mobile/field-ops/lead/performance?campaignId=${encodeURIComponent(campaignId)}`,
            { method: "GET", auth: true },
          );
        },
        /** The team's content briefs and deliverables. */
        content(campaignId: string) {
          return request<FieldOpsTeamContentResult>(
            `/api/mobile/field-ops/lead/content?campaignId=${encodeURIComponent(campaignId)}`,
            { method: "GET", auth: true },
          );
        },
        /** Write or edit a brief for the content creator. */
        upsertContentBrief(body: FieldOpsContentBriefBody) {
          return request<FieldOpsContentBriefResult>(
            "/api/mobile/field-ops/lead/content/briefs",
            { method: "POST", body, auth: true },
          );
        },
        /** Approve or reject a deliverable. */
        reviewContent(submissionId: string, body: FieldOpsContentReviewBody) {
          return request<FieldOpsContentSubmissionResult>(
            `/api/mobile/field-ops/lead/content/${encodeURIComponent(submissionId)}`,
            { method: "POST", body, auth: true },
          );
        },
        /** The lead's review queue (submitted first). */
        review(params: {
          campaignId: string;
          status?: FieldOpsOnboardingStatus;
        }) {
          const query = new URLSearchParams({ campaignId: params.campaignId });
          if (params.status) query.set("status", params.status);
          return request<FieldOpsOnboardingsResult>(
            `/api/mobile/field-ops/lead/review?${query.toString()}`,
            { method: "GET", auth: true },
          );
        },
        /** Verify / return / reject a submitted onboarding. */
        decide(onboardingId: string, body: FieldOpsReviewBody) {
          return request<FieldOpsOnboardingResult>(
            `/api/mobile/field-ops/lead/review/${encodeURIComponent(onboardingId)}`,
            { method: "POST", body, auth: true },
          );
        },
        /** Coverage board, today's assignments, team headcount (team lead only). */
        dashboard(campaignId: string) {
          return request<FieldOpsLeadDashboardResult>(
            `/api/mobile/field-ops/lead/dashboard?campaignId=${encodeURIComponent(campaignId)}`,
            { method: "GET", auth: true },
          );
        },
        territories(campaignId: string) {
          return request<FieldOpsTerritoriesResult>(
            `/api/mobile/field-ops/lead/territories?campaignId=${encodeURIComponent(campaignId)}`,
            { method: "GET", auth: true },
          );
        },
        /** Add (no id) or edit (id) a town/area in the campaign's region. */
        upsertTerritory(body: FieldOpsLeadTerritoryBody) {
          return request<FieldOpsTerritoryResult>(
            "/api/mobile/field-ops/lead/territories",
            { method: "POST", body, auth: true },
          );
        },
        setTerritoryStatus(
          territoryId: string,
          body: { campaignId: string; status: "active" | "completed" },
        ) {
          return request<FieldOpsTerritoryResult>(
            `/api/mobile/field-ops/lead/territories/${encodeURIComponent(territoryId)}`,
            { method: "PATCH", body, auth: true },
          );
        },
        assignments(params: {
          campaignId: string;
          date?: string;
          status?: FieldOpsAssignmentStatus;
        }) {
          const query = new URLSearchParams({ campaignId: params.campaignId });
          if (params.date) query.set("date", params.date);
          if (params.status) query.set("status", params.status);
          return request<FieldOpsAssignmentsResult>(
            `/api/mobile/field-ops/lead/assignments?${query.toString()}`,
            { method: "GET", auth: true },
          );
        },
        createAssignment(body: FieldOpsAssignmentCreateBody) {
          return request<FieldOpsAssignmentResult>(
            "/api/mobile/field-ops/lead/assignments",
            { method: "POST", body, auth: true },
          );
        },
        cancelAssignment(
          assignmentId: string,
          body: { campaignId: string; reason: string },
        ) {
          return request<FieldOpsAssignmentResult>(
            `/api/mobile/field-ops/lead/assignments/${encodeURIComponent(assignmentId)}/cancel`,
            { method: "POST", body, auth: true },
          );
        },
        team(campaignId: string) {
          return request<FieldOpsTeamResult>(
            `/api/mobile/field-ops/lead/team?campaignId=${encodeURIComponent(campaignId)}`,
            { method: "GET", auth: true },
          );
        },
        invite(body: FieldOpsLeadInviteBody) {
          return request<FieldOpsTeamMemberResult>(
            "/api/mobile/field-ops/lead/team",
            { method: "POST", body, auth: true },
          );
        },
        setMemberStatus(memberId: string, body: FieldOpsLeadMemberStatusBody) {
          return request<FieldOpsMemberStatusResult>(
            `/api/mobile/field-ops/lead/team/${encodeURIComponent(memberId)}`,
            { method: "PATCH", body, auth: true },
          );
        },
        announce(body: FieldOpsAnnouncementBody) {
          return request<FieldOpsAnnouncementResult>(
            "/api/mobile/field-ops/lead/announce",
            { method: "POST", body, auth: true },
          );
        },
      },
    },

    /**
     * Discovery (PROJECT.md §31): unified search across events, places and
     * organizers, and type-ahead suggestions. Works signed out.
     */
    search: {
      query(params: SearchRequest) {
        const qs = new URLSearchParams();
        for (const [key, value] of Object.entries(params)) {
          if (value === undefined || value === null || value === "") continue;
          qs.set(key, Array.isArray(value) ? value.join(",") : String(value));
        }
        return request<SearchResults>(`/api/mobile/search?${qs.toString()}`, {
          method: "GET",
          auth: true,
        });
      },
      /** Type-ahead: rate-limited and logged without identity. */
      suggest(params: { q: string; lat?: number; lng?: number }) {
        const qs = new URLSearchParams({ q: params.q });
        if (params.lat != null && params.lng != null) {
          qs.set("lat", String(params.lat));
          qs.set("lng", String(params.lng));
        }
        return request<SearchSuggestionsResponse>(
          `/api/mobile/search/suggest?${qs.toString()}`,
          { method: "GET", auth: true },
        );
      },
      /** The first result or suggestion opened (searchId from either call). */
      click(body: SearchClickInput) {
        return request<ApiEnvelope<never>>("/api/mobile/search/click", {
          method: "POST",
          body,
          auth: false,
        });
      },
    },

    weekly: {
      /** Whether Abonten Weekly is on for the caller. Ships off. */
      program() {
        return request<ApiEnvelope<WeeklyProgram>>(
          "/api/mobile/weekly/program",
          { method: "GET", auth: true },
        );
      },
      /**
       * An edition: `week` (a Monday, yyyy-mm-dd) for an exact one, otherwise
       * the current one for `scope` or for the area containing `lat`/`lng`.
       * Status 404 when that edition or area is not available.
       */
      edition(params: {
        scope?: string;
        week?: string;
        lat?: number;
        lng?: number;
      }) {
        const qs = new URLSearchParams();
        for (const [key, value] of Object.entries(params)) {
          if (value === undefined || value === null || value === "") continue;
          qs.set(key, String(value));
        }
        const query = qs.toString();
        return request<
          ApiEnvelope<
            WeeklyEditionResult & { visibility: "public" | "personal" }
          >
        >(`/api/mobile/weekly${query ? `?${query}` : ""}`, {
          method: "GET",
          auth: true,
        });
      },
      /** The Explore teaser, or data: null. */
      teaser(params: { lat?: number; lng?: number }) {
        const qs = new URLSearchParams();
        if (params.lat != null) qs.set("lat", String(params.lat));
        if (params.lng != null) qs.set("lng", String(params.lng));
        return request<ApiEnvelope<WeeklyTeaser | null>>(
          `/api/mobile/weekly/teaser?${qs.toString()}`,
          { method: "GET", auth: true },
        );
      },
    },

    showcase: {
      /**
       * The "On Abonten" wall for the Explore tab: data null when it is not
       * on for the caller or too thin to show. Never cached by the server.
       */
      wall(params: { lat?: number; lng?: number }) {
        const qs = new URLSearchParams();
        if (params.lat != null) qs.set("lat", String(params.lat));
        if (params.lng != null) qs.set("lng", String(params.lng));
        const query = qs.toString();
        return request<ApiEnvelope<ShowcaseWall | null>>(
          `/api/mobile/showcase${query ? `?${query}` : ""}`,
          { method: "GET", auth: true },
        );
      },
      /**
       * "See all": every host and place that shows on the wall, in two
       * groups (wall null: nothing to list yet). Status 404 while it is
       * not on for the caller.
       */
      directory(params: { lat?: number; lng?: number }) {
        const qs = new URLSearchParams();
        if (params.lat != null) qs.set("lat", String(params.lat));
        if (params.lng != null) qs.set("lng", String(params.lng));
        const query = qs.toString();
        return request<
          ApiEnvelope<{ wall: ShowcaseWall | null; isPublic: boolean }>
        >(`/api/mobile/showcase/directory${query ? `?${query}` : ""}`, {
          method: "GET",
          auth: true,
        });
      },
      /** Count a tap on a tile. Never in the way: failures are ignored. */
      tap(entryId: string) {
        return request<ApiEnvelope<{ counted: boolean }>>(
          "/api/mobile/showcase/tap",
          { method: "POST", body: { entryId }, auth: true },
        );
      },
    },

    discovery: {
      /** Which Discovery features the caller may use. Ships all-off. */
      program() {
        return request<ApiEnvelope<DiscoveryProgram>>(
          "/api/mobile/discovery/program",
          { method: "GET", auth: true },
        );
      },
    },

    alerts: {
      preferences() {
        return request<ApiEnvelope<NotificationPreferences>>(
          "/api/mobile/notifications/preferences",
          { method: "GET", auth: true },
        );
      },
      updatePreferences(body: NotificationPreferencesPatch) {
        return request<ApiEnvelope<NotificationPreferences>>(
          "/api/mobile/notifications/preferences",
          { method: "PUT", body, auth: true },
        );
      },
      subscriptions() {
        return request<ApiEnvelope<NotificationSubscription[]>>(
          "/api/mobile/notifications/subscriptions",
          { method: "GET", auth: true },
        );
      },
      subscribe(
        target: SubscriptionTarget,
        source: Extract<
          SubscriptionSource,
          "profile" | "search" | "settings"
        > = "profile",
      ) {
        return request<ApiEnvelope<{ subscriptionId: string }>>(
          "/api/mobile/notifications/subscriptions",
          { method: "POST", body: { target, source }, auth: true },
        );
      },
      unsubscribe(subscriptionId: string) {
        return request<ApiEnvelope<{ subscriptionId: string }>>(
          `/api/mobile/notifications/subscriptions/${encodeURIComponent(subscriptionId)}`,
          { method: "DELETE", auth: true },
        );
      },
      status(kind: "organizer" | "place", targetId: string) {
        const qs = new URLSearchParams({ kind, targetId }).toString();
        return request<ApiEnvelope<SubscriptionStatusResult>>(
          `/api/mobile/notifications/subscriptions/status?${qs}`,
          { method: "GET", auth: true },
        );
      },
      prompt(context: PromptContext) {
        const qs = new URLSearchParams(
          context as unknown as Record<string, string>,
        ).toString();
        return request<ApiEnvelope<PromptOffer>>(
          `/api/mobile/notifications/prompt?${qs}`,
          { method: "GET", auth: true },
        );
      },
      promptShown(context: PromptContext) {
        return request<ApiEnvelope<{ recorded: boolean }>>(
          "/api/mobile/notifications/prompt/shown",
          { method: "POST", body: context, auth: true },
        );
      },
      respondToPrompt(body: PromptResponse) {
        return request<ApiEnvelope<{ subscribed: string[] }>>(
          "/api/mobile/notifications/prompt/respond",
          { method: "POST", body, auth: true },
        );
      },
    },

    recommendations: {
      list() {
        return request<ApiEnvelope<RecommendationItem[]>>(
          "/api/mobile/recommendations",
          { method: "GET", auth: true },
        );
      },
      dismiss(subjectType: "event" | "place", subjectId: string) {
        return request<ApiEnvelope<{ dismissed: boolean; paused: boolean }>>(
          "/api/mobile/recommendations/dismiss",
          { method: "POST", body: { subjectType, subjectId }, auth: true },
        );
      },
      opened(subjectType: "event" | "place", subjectId: string) {
        return request<ApiEnvelope<never>>(
          "/api/mobile/recommendations/opened",
          { method: "POST", body: { subjectType, subjectId }, auth: true },
        );
      },
    },

    reports: {
      /**
       * File a user-facing content report (event / place / review / user /
       * organizer / highlight). The reporter identity is taken from the
       * Bearer token server-side — never the body. A second open report on
       * the same target by the same user returns 409; a burst returns 429.
       */
      submit(body: SubmitReportBody) {
        return request<SubmitReportResult>("/api/mobile/reports", {
          method: "POST",
          body,
          auth: true,
        });
      },
    },

    /**
     * Abonten Safety (PROJECT.md §65): trusted contacts, SOS, check in on
     * me and share my location. Ships switched off.
     */
    safety: {
      program() {
        return request<SafetyProgramResult>("/api/mobile/safety/program", {
          method: "GET",
          auth: true,
        });
      },
      /** The whole Safety screen in one call. */
      overview() {
        return request<SafetyOverviewResult>("/api/mobile/safety/overview", {
          method: "GET",
          auth: true,
        });
      },
      addContact(body: AddSafetyContactBody) {
        return request<SafetyContactResult>("/api/mobile/safety/contacts", {
          method: "POST",
          body,
          auth: true,
        });
      },
      updateContact(contactId: string, body: UpdateSafetyContactBody) {
        return request<SafetyContactResult>(
          `/api/mobile/safety/contacts/${encodeURIComponent(contactId)}`,
          { method: "PATCH", body, auth: true },
        );
      },
      removeContact(contactId: string) {
        return request<{ status: number; message?: string }>(
          `/api/mobile/safety/contacts/${encodeURIComponent(contactId)}`,
          { method: "DELETE", auth: true },
        );
      },
      resendInvite(contactId: string) {
        return request<SafetyContactResult>(
          `/api/mobile/safety/contacts/${encodeURIComponent(contactId)}/invite`,
          { method: "POST", auth: true },
        );
      },
      /**
       * SOS, a check-in or a share. The texts go out inside this request, so
       * it may take longer than other calls; the same clientRequestId twice
       * is one session, which is what makes a retry after a lost answer safe.
       */
      start(body: StartSafetySessionBody) {
        return request<StartSafetySessionResponse>(
          "/api/mobile/safety/sessions",
          {
            method: "POST",
            body,
            auth: true,
            timeoutMs: 25_000,
          },
        );
      },
      update(sessionId: string, body: UpdateSafetySessionBody) {
        return request<SafetySessionResult>(
          `/api/mobile/safety/sessions/${encodeURIComponent(sessionId)}`,
          { method: "PATCH", body, auth: true },
        );
      },
      recordLocation(sessionId: string, points: SafetyLocationBody[]) {
        return request<SafetyLocationResult>(
          `/api/mobile/safety/sessions/${encodeURIComponent(sessionId)}/location`,
          { method: "POST", body: { points }, auth: true },
        );
      },
      resolve(sessionId: string, body: ResolveSafetySessionBody) {
        return request<SafetySessionResult>(
          `/api/mobile/safety/sessions/${encodeURIComponent(sessionId)}/resolve`,
          { method: "POST", body, auth: true, timeoutMs: 25_000 },
        );
      },
      tellEventTeam(sessionId: string) {
        return request<SafetySessionResult>(
          `/api/mobile/safety/sessions/${encodeURIComponent(sessionId)}/event-team`,
          { method: "POST", auth: true },
        );
      },
      /** A contact's own view of an alert (their token; no account needed). */
      view(token: string) {
        return request<SafetyViewResult>(
          `/api/mobile/safety/view/${encodeURIComponent(token)}`,
          { method: "GET", auth: true },
        );
      },
      acknowledge(token: string, body: AcknowledgeSafetyBody) {
        return request<SafetyViewResult>(
          `/api/mobile/safety/view/${encodeURIComponent(token)}/ack`,
          { method: "POST", body, auth: true },
        );
      },
    },
    /**
     * Identity verification (PROJECT.md §66). The person proves who they are
     * on the provider's hosted page (a government ID and a live selfie);
     * Abonten keeps the verdict and a few details. `overview.program` says
     * whether it is open to this account; it ships switched off.
     */
    identity: {
      /** The whole identity screen in one call. */
      overview() {
        return request<IdentityOverviewResult>(
          "/api/mobile/identity/overview",
          {
            method: "GET",
            auth: true,
          },
        );
      },
      /** Opens an attempt; answers with the provider page to open. */
      start(body: StartIdentityVerificationBody) {
        return request<StartIdentityVerificationResponse>(
          "/api/mobile/identity/start",
          { method: "POST", body, auth: true, timeoutMs: 25_000 },
        );
      },
      cancel(verificationId: string) {
        return request<{ status: number; message?: string }>(
          `/api/mobile/identity/verifications/${encodeURIComponent(verificationId)}/cancel`,
          { method: "POST", auth: true },
        );
      },
    },
    /**
     * Pay small small (PROJECT.md §67): paying for an event's tickets in
     * parts before the event. The price is locked and the seats held; each
     * part is a normal charge confirmed through `payments.verify`, and the
     * tickets are issued when the last part arrives. Ships switched off.
     */
    ticketPlans: {
      /** Whether this event can be paid small small; works signed out. */
      offer(eventId: string, occurrenceId?: string | null) {
        const qs = new URLSearchParams({ eventId });
        if (occurrenceId) qs.set("occurrenceId", occurrenceId);
        return request<TicketPlanOfferResult>(
          `/api/mobile/ticket-plans/offer?${qs.toString()}`,
          { method: "GET", auth: true },
        );
      },
      /** Locks the price and holds the seats; the first part is paid next. */
      start(body: StartTicketPlanBody) {
        return request<StartTicketPlanResult>("/api/mobile/ticket-plans", {
          method: "POST",
          body,
          auth: true,
        });
      },
      list() {
        return request<TicketPlansResult>("/api/mobile/ticket-plans", {
          method: "GET",
          auth: true,
        });
      },
      get(planId: string) {
        return request<TicketPlanResult>(
          `/api/mobile/ticket-plans/${encodeURIComponent(planId)}`,
          { method: "GET", auth: true },
        );
      },
      /**
       * Starts the charge for one part. The answer has the attempt id and
       * the provider's payment, like `checkout.attempt`.
       */
      pay(planId: string, body: PayTicketPlanPartBody) {
        return request<PayTicketPlanPartResult>(
          `/api/mobile/ticket-plans/${encodeURIComponent(planId)}/pay`,
          { method: "POST", body, auth: true, timeoutMs: 25_000 },
        );
      },
      /** Ends the caller's unfinished plan, with its refund. */
      cancel(planId: string) {
        return request<TicketPlanResult>(
          `/api/mobile/ticket-plans/${encodeURIComponent(planId)}/cancel`,
          { method: "POST", auth: true },
        );
      },
      /** The Balance screen: money put towards tickets, plans and credit. */
      balance() {
        return request<BalanceOverviewResult>(
          "/api/mobile/ticket-plans/balance",
          { method: "GET", auth: true },
        );
      },
    },
    /**
     * The Shop (docs/architecture/shop.md): places and organizers sell
     * items; buyers order for pickup (with a 6-digit code) or the seller's
     * own delivery and pay through the usual providers, confirmed through
     * `payments.verify`. Browsing works signed out. Seller calls act for
     * the account chosen in "Managing as". Ships switched off:
     * `program().data.enabled` says whether to show it.
     */
    shop: {
      program() {
        return request<ShopResult<ShopProgram>>("/api/mobile/shop/program", {
          method: "GET",
          auth: true,
        });
      },
      products(query: ShopBrowseQuery = {}) {
        const qs = new URLSearchParams();
        for (const [key, value] of Object.entries(query)) {
          if (value !== null && value !== undefined && value !== "") {
            qs.set(key, String(value));
          }
        }
        const tail = qs.toString();
        return request<ShopResult<ShopProductPage>>(
          `/api/mobile/shop/products${tail ? `?${tail}` : ""}`,
          { method: "GET", auth: true },
        );
      },
      product(productId: string) {
        return request<ShopResult<ShopProductDetail>>(
          `/api/mobile/shop/products/${encodeURIComponent(productId)}`,
          { method: "GET", auth: true },
        );
      },
      page(slug: string, cursor?: string | null) {
        const qs = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
        return request<ShopResult<ShopPage>>(
          `/api/mobile/shop/shops/${encodeURIComponent(slug)}${qs}`,
          { method: "GET", auth: true },
        );
      },
      /** A place's Shop tab; data null when it has nothing to show. */
      place(placeId: string) {
        return request<ShopResult<ShopPage | null>>(
          `/api/mobile/shop/places/${encodeURIComponent(placeId)}`,
          { method: "GET", auth: true },
        );
      },
      /** An account's own shop, for its profile; data null when none. */
      account(accountId: string) {
        return request<ShopResult<ShopPublic | null>>(
          `/api/mobile/shop/accounts/${encodeURIComponent(accountId)}`,
          { method: "GET", auth: true },
        );
      },
      /** An event's Extras, picked up at the event. */
      eventExtras(eventId: string) {
        return request<
          ShopResult<{ items: ShopProductView[]; shops: ShopPublic[] }>
        >(`/api/mobile/shop/events/${encodeURIComponent(eventId)}`, {
          method: "GET",
          auth: true,
        });
      },
      quote(body: Pick<ShopCheckoutBody, "shopId" | "lines" | "fulfilment">) {
        return request<ShopResult<ShopQuote>>("/api/mobile/shop/quote", {
          method: "POST",
          body,
          auth: true,
        });
      },
      /** Places the order and starts its payment (like `checkout.attempt`). */
      placeOrder(body: ShopCheckoutBody) {
        return request<ShopResult<ShopPaymentStart>>(
          "/api/mobile/shop/orders",
          {
            method: "POST",
            body,
            auth: true,
            timeoutMs: 25_000,
          },
        );
      },
      orders(cursor?: string | null) {
        const qs = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
        return request<ShopResult<ShopOrderPage<ShopBuyerOrder>>>(
          `/api/mobile/shop/orders${qs}`,
          { method: "GET", auth: true },
        );
      },
      order(code: string) {
        return request<ShopResult<ShopBuyerOrder>>(
          `/api/mobile/shop/orders/${encodeURIComponent(code)}`,
          { method: "GET", auth: true },
        );
      },
      payOrder(
        code: string,
        body: { paymentMethodId?: string | null; method?: string | null },
      ) {
        return request<ShopResult<ShopPaymentStart>>(
          `/api/mobile/shop/orders/${encodeURIComponent(code)}/pay`,
          { method: "POST", body, auth: true, timeoutMs: 25_000 },
        );
      },
      cancelOrder(code: string) {
        return request<ShopResult<ShopBuyerOrder>>(
          `/api/mobile/shop/orders/${encodeURIComponent(code)}/cancel`,
          { method: "POST", auth: true },
        );
      },
      reportProblem(code: string, note: string) {
        return request<ShopResult<ShopBuyerOrder>>(
          `/api/mobile/shop/orders/${encodeURIComponent(code)}/problem`,
          { method: "POST", body: { note }, auth: true },
        );
      },
      /** The seller's side, for the account acting ("Managing as"). */
      manage: {
        home() {
          return request<ShopResult<ShopSellerHome>>(
            "/api/mobile/shop/manage",
            {
              method: "GET",
              auth: true,
            },
          );
        },
        shop(shopId: string) {
          return request<ShopResult<ShopManage>>(
            `/api/mobile/shop/manage/shops/${encodeURIComponent(shopId)}`,
            { method: "GET", auth: true },
          );
        },
        /** Opens a shop (no shopId) or saves its details. */
        saveShop(body: ShopSaveInput & { shopId?: string | null }) {
          return request<ShopResult<ShopManage>>(
            "/api/mobile/shop/manage/shops",
            {
              method: "POST",
              body,
              auth: true,
            },
          );
        },
        setStatus(shopId: string, status: "open" | "paused" | "closed") {
          return request<ShopResult<ShopManage>>(
            `/api/mobile/shop/manage/shops/${encodeURIComponent(shopId)}/status`,
            { method: "POST", body: { status }, auth: true },
          );
        },
        products(shopId: string) {
          return request<ShopResult<ShopProductManage[]>>(
            `/api/mobile/shop/manage/shops/${encodeURIComponent(shopId)}/products`,
            { method: "GET", auth: true },
          );
        },
        /** Adds an item (no productId) or saves one. */
        saveProduct(
          shopId: string,
          body: ShopProductSaveInput & { productId?: string | null },
        ) {
          return request<ShopResult<ShopProductManage>>(
            `/api/mobile/shop/manage/shops/${encodeURIComponent(shopId)}/products`,
            { method: "POST", body, auth: true },
          );
        },
        reorderProducts(shopId: string, productIds: string[]) {
          return request<ShopResult<{ count: number }>>(
            `/api/mobile/shop/manage/shops/${encodeURIComponent(shopId)}/products/order`,
            { method: "POST", body: { productIds }, auth: true },
          );
        },
        setProductStatus(
          productId: string,
          status: "active" | "hidden" | "archived",
        ) {
          return request<ShopResult<{ productId: string; status: string }>>(
            `/api/mobile/shop/manage/products/${encodeURIComponent(productId)}/status`,
            { method: "POST", body: { status }, auth: true },
          );
        },
        /** The orders a buyer's 6-digit pickup code opens. */
        pickup(shopId: string, pickupCode: string) {
          return request<ShopResult<ShopSellerOrder[]>>(
            `/api/mobile/shop/manage/shops/${encodeURIComponent(shopId)}/pickup`,
            { method: "POST", body: { pickupCode }, auth: true },
          );
        },
        insights(shopId: string, days?: number) {
          const qs = days ? `?days=${days}` : "";
          return request<ShopResult<ShopInsights>>(
            `/api/mobile/shop/manage/shops/${encodeURIComponent(shopId)}/insights${qs}`,
            { method: "GET", auth: true },
          );
        },
        orders(
          query: {
            shopId?: string | null;
            view?: "open" | "done" | "all";
            cursor?: string | null;
          } = {},
        ) {
          const qs = new URLSearchParams();
          if (query.shopId) qs.set("shopId", query.shopId);
          if (query.view) qs.set("view", query.view);
          if (query.cursor) qs.set("cursor", query.cursor);
          const tail = qs.toString();
          return request<ShopResult<ShopOrderPage<ShopSellerOrder>>>(
            `/api/mobile/shop/manage/orders${tail ? `?${tail}` : ""}`,
            { method: "GET", auth: true },
          );
        },
        order(code: string) {
          return request<
            ShopResult<ShopSellerOrder & { history: ShopOrderHistoryEntry[] }>
          >(`/api/mobile/shop/manage/orders/${encodeURIComponent(code)}`, {
            method: "GET",
            auth: true,
          });
        },
        act(code: string, body: ShopSellerActionBody) {
          return request<ShopResult<ShopSellerOrder>>(
            `/api/mobile/shop/manage/orders/${encodeURIComponent(code)}/action`,
            { method: "POST", body, auth: true },
          );
        },
      },
    },
    /**
     * Send a ticket to a friend (docs/architecture/ticket-transfers.md). An
     * offer moves the ticket only when the receiver accepts; it then gets a
     * new code. Ships switched off: `list().program.enabled` says whether
     * the caller may send.
     */
    /**
     * The business tools (docs/architecture/business-tools.md): the Tools
     * hub, updates to followers and their boost, waiting lists, page links
     * and questions, featured shops. Answers use the Shop envelope.
     */
    tools: {
      /** The hub for the account acting ("Managing as"). */
      overview() {
        return request<ShopResult<ToolsOverview>>("/api/mobile/tools", {
          method: "GET",
          auth: true,
        });
      },
      programs() {
        return request<ShopResult<ToolPrograms>>("/api/mobile/tools/programs", {
          method: "GET",
          auth: true,
        });
      },
      announcements() {
        return request<ShopResult<AnnouncementsManage>>(
          "/api/mobile/tools/announcements",
          { method: "GET", auth: true },
        );
      },
      postAnnouncement(body: AnnouncementInput) {
        return request<ShopResult<AnnouncementsManage>>(
          "/api/mobile/tools/announcements",
          { method: "POST", body, auth: true, timeoutMs: 25_000 },
        );
      },
      deleteAnnouncement(id: string) {
        return request<ShopResult<AnnouncementsManage>>(
          `/api/mobile/tools/announcements/${encodeURIComponent(id)}`,
          { method: "DELETE", auth: true },
        );
      },
      /** The Updates on a profile or a place. */
      updates(owner: { accountId: string } | { placeId: string }) {
        const qs =
          "placeId" in owner
            ? `placeId=${encodeURIComponent(owner.placeId)}`
            : `accountId=${encodeURIComponent(owner.accountId)}`;
        return request<ShopResult<AnnouncementView[]>>(
          `/api/mobile/tools/updates?${qs}`,
          { method: "GET", auth: true },
        );
      },
      sponsored(query: ToolNearQuery = {}) {
        return request<ShopResult<SponsoredAnnouncement[]>>(
          `/api/mobile/tools/sponsored${nearQuery(query)}`,
          { method: "GET", auth: true },
        );
      },
      sponsoredClick(boostId: string) {
        return request<ShopResult<{ ok: true }>>(
          `/api/mobile/tools/sponsored/${encodeURIComponent(boostId)}/click`,
          { method: "POST", auth: true },
        );
      },
      waitlist(eventId: string) {
        return request<ShopResult<WaitlistStatus>>(
          `/api/mobile/tools/waitlist/${encodeURIComponent(eventId)}`,
          { method: "GET", auth: true },
        );
      },
      joinWaitlist(eventId: string) {
        return request<ShopResult<WaitlistStatus>>(
          `/api/mobile/tools/waitlist/${encodeURIComponent(eventId)}`,
          { method: "POST", auth: true },
        );
      },
      leaveWaitlist(eventId: string) {
        return request<ShopResult<WaitlistStatus>>(
          `/api/mobile/tools/waitlist/${encodeURIComponent(eventId)}`,
          { method: "DELETE", auth: true },
        );
      },
      /** The organizer's side: upcoming events and how many wait. */
      waitlists() {
        return request<ShopResult<WaitlistEventRow[]>>(
          "/api/mobile/tools/waitlists",
          { method: "GET", auth: true },
        );
      },
      waitlistEvent(eventId: string) {
        return request<ShopResult<WaitlistOrganizerView>>(
          `/api/mobile/tools/waitlists/${encodeURIComponent(eventId)}`,
          { method: "GET", auth: true },
        );
      },
      pageExtras(ownerKind: PageOwnerKind, ownerId: string) {
        return request<ShopResult<PageExtras>>(
          `/api/mobile/tools/page-extras?ownerKind=${ownerKind}&ownerId=${encodeURIComponent(ownerId)}`,
          { method: "GET", auth: true },
        );
      },
      pageExtrasManage(ownerKind: PageOwnerKind, ownerId: string) {
        return request<ShopResult<PageExtrasManage>>(
          `/api/mobile/tools/page-extras/manage?ownerKind=${ownerKind}&ownerId=${encodeURIComponent(ownerId)}`,
          { method: "GET", auth: true },
        );
      },
      savePageExtras(body: {
        ownerKind: PageOwnerKind;
        ownerId: string;
        links?: PageLink[];
        faqs?: PageFaq[];
      }) {
        return request<ShopResult<PageExtrasManage>>(
          "/api/mobile/tools/page-extras/manage",
          { method: "PUT", body, auth: true },
        );
      },
      purchases() {
        return request<ShopResult<ToolPurchaseView[]>>(
          "/api/mobile/tools/purchases",
          { method: "GET", auth: true },
        );
      },
      purchaseOptions(kind: ToolPurchaseKind, subjectId: string) {
        return request<ShopResult<ToolPurchaseOptions>>(
          `/api/mobile/tools/purchases/options?kind=${kind}&subjectId=${encodeURIComponent(subjectId)}`,
          { method: "GET", auth: true },
        );
      },
      /** Starts paying for a boost or a featured shop (not on iOS). */
      startPurchase(body: {
        kind: ToolPurchaseKind;
        subjectId: string;
        tierId: number;
        paymentMethodId?: string | null;
        method?: string | null;
      }) {
        return request<ShopResult<ToolPaymentStart>>(
          "/api/mobile/tools/purchases",
          { method: "POST", body, auth: true, timeoutMs: 25_000 },
        );
      },
      payPurchase(
        purchaseId: string,
        body: { paymentMethodId?: string | null; method?: string | null },
      ) {
        return request<ShopResult<ToolPaymentStart>>(
          `/api/mobile/tools/purchases/${encodeURIComponent(purchaseId)}/pay`,
          { method: "POST", body, auth: true, timeoutMs: 25_000 },
        );
      },
      featuredShops(query: ToolNearQuery = {}) {
        return request<ShopResult<FeaturedShop[]>>(
          `/api/mobile/tools/featured-shops${nearQuery(query)}`,
          { method: "GET", auth: true },
        );
      },
    },
    ticketTransfers: {
      /** Offers to the caller, the caller's open offers, and the switch. */
      list() {
        return request<TicketTransfersResult>("/api/mobile/ticket-transfers", {
          method: "GET",
          auth: true,
        });
      },
      /** Whether one of the caller's tickets can be sent, and its offer. */
      state(ticketId: string) {
        return request<TicketTransferStateResult>(
          `/api/mobile/ticket-transfers/ticket/${encodeURIComponent(ticketId)}`,
          { method: "GET", auth: true },
        );
      },
      /** Who a username or number points at, shown before sending. */
      recipient(target: SendTicketTarget) {
        return request<TicketTransferRecipientResult>(
          "/api/mobile/ticket-transfers/recipient",
          { method: "POST", body: { target }, auth: true },
        );
      },
      send(body: SendTicketBody) {
        return request<SendTicketResult>("/api/mobile/ticket-transfers", {
          method: "POST",
          body,
          auth: true,
        });
      },
      accept(transferId: string) {
        return request<AcceptTicketTransferResult>(
          `/api/mobile/ticket-transfers/${encodeURIComponent(transferId)}/accept`,
          { method: "POST", auth: true, timeoutMs: 25_000 },
        );
      },
      decline(transferId: string) {
        return request<TicketTransferAnswerResult>(
          `/api/mobile/ticket-transfers/${encodeURIComponent(transferId)}/decline`,
          { method: "POST", auth: true },
        );
      },
      /** The sender takes back an offer nobody has accepted yet. */
      cancel(transferId: string) {
        return request<TicketTransferAnswerResult>(
          `/api/mobile/ticket-transfers/${encodeURIComponent(transferId)}/cancel`,
          { method: "POST", auth: true },
        );
      },
    },
    /**
     * Team accounts (docs/architecture/team-accounts.md): an organizer or a
     * place run by members with roles. Ships switched off:
     * `overview().program.enabled` says whether the caller may make a team
     * or invite; teams that exist stay visible to their members either way.
     */
    teams: {
      /** The teams the caller may manage as ("Managing as"). */
      acting() {
        return request<ActingTeamsResult>("/api/mobile/teams/acting", {
          method: "GET",
          auth: true,
        });
      },
      /** The caller's teams, the invitations waiting for them, the switch. */
      overview() {
        return request<TeamsOverviewResult>("/api/mobile/teams", {
          method: "GET",
          auth: true,
        });
      },
      create(body: CreateTeamBody) {
        return request<CreateTeamResult>("/api/mobile/teams", {
          method: "POST",
          body,
          auth: true,
          timeoutMs: 25_000,
        });
      },
      /**
       * "Make this a team": the caller's events, places, followers and
       * organizer money move to a new team that takes their handle.
       */
      convert(body: ConvertAccountToTeamBody) {
        return request<ConvertAccountToTeamResult>(
          "/api/mobile/teams/convert",
          {
            method: "POST",
            body,
            auth: true,
            timeoutMs: 25_000,
          },
        );
      },
      get(teamId: string) {
        return request<TeamDetailResult>(
          `/api/mobile/teams/${encodeURIComponent(teamId)}`,
          { method: "GET", auth: true },
        );
      },
      rename(teamId: string, name: string) {
        return request<RenameTeamResult>(
          `/api/mobile/teams/${encodeURIComponent(teamId)}`,
          { method: "PATCH", body: { name }, auth: true },
        );
      },
      /** Who a username or number points at, shown before inviting. */
      invitee(teamId: string, target: InviteTarget) {
        return request<TeamInviteeResult>(
          `/api/mobile/teams/${encodeURIComponent(teamId)}/invitee`,
          { method: "POST", body: { target }, auth: true },
        );
      },
      invite(teamId: string, body: InviteTeamMemberBody) {
        return request<InviteTeamMemberResult>(
          `/api/mobile/teams/${encodeURIComponent(teamId)}/invites`,
          { method: "POST", body, auth: true },
        );
      },
      /**
       * The invited person joins or says no. Joining says they are 18 or
       * older (K7).
       */
      answerInvite(
        inviteId: string,
        action: "accept" | "decline",
        adult?: boolean,
      ) {
        return request<AnswerTeamInviteResult>(
          `/api/mobile/teams/invites/${encodeURIComponent(inviteId)}`,
          {
            method: "POST",
            body: action === "accept" ? { action, adult } : { action },
            auth: true,
          },
        );
      },
      /** An Owner withdraws an invitation still waiting. */
      cancelInvite(inviteId: string) {
        return request<TeamDoneResult>(
          `/api/mobile/teams/invites/${encodeURIComponent(inviteId)}`,
          { method: "DELETE", auth: true },
        );
      },
      setRole(teamId: string, userId: string, role: TeamRoleCode) {
        return request<TeamMemberRoleResult>(
          `/api/mobile/teams/${encodeURIComponent(teamId)}/members/${encodeURIComponent(userId)}`,
          { method: "PATCH", body: { role }, auth: true },
        );
      },
      /**
       * An Owner limits a Front desk or Door staff member to some of the
       * team's places; an empty list lifts the limit.
       */
      setMemberPlaces(teamId: string, userId: string, placeIds: string[]) {
        return request<TeamMemberPlacesResult>(
          `/api/mobile/teams/${encodeURIComponent(teamId)}/members/${encodeURIComponent(userId)}/places`,
          { method: "PUT", body: { placeIds }, auth: true },
        );
      },
      removeMember(teamId: string, userId: string) {
        return request<TeamDoneResult>(
          `/api/mobile/teams/${encodeURIComponent(teamId)}/members/${encodeURIComponent(userId)}`,
          { method: "DELETE", auth: true },
        );
      },
      leave(teamId: string) {
        return request<TeamDoneResult>(
          `/api/mobile/teams/${encodeURIComponent(teamId)}/leave`,
          { method: "POST", auth: true },
        );
      },
      /** An Owner accepts the published team terms for the team (N4). */
      acceptTerms(teamId: string, termsVersion: string) {
        return request<AcceptTeamTermsResult>(
          `/api/mobile/teams/${encodeURIComponent(teamId)}/terms`,
          { method: "POST", body: { termsVersion }, auth: true },
        );
      },
      /**
       * An Owner changes the team's username, bio, website or social links
       * (only the fields sent). A taken username is a 409.
       */
      updateProfile(teamId: string, body: UpdateTeamProfileBody) {
        return request<UpdateTeamProfileResult>(
          `/api/mobile/teams/${encodeURIComponent(teamId)}/profile`,
          { method: "PATCH", body, auth: true },
        );
      },
      /** A signature to upload the team's photo to its own folder (Owners). */
      photoSignature(teamId: string) {
        return request<ApiEnvelope<CloudinarySignatureData>>(
          `/api/mobile/teams/${encodeURIComponent(teamId)}/photo/signature`,
          { method: "POST", auth: true },
        );
      },
      /** Saves the photo uploaded with photoSignature(). */
      savePhoto(teamId: string, body: SaveTeamPhotoBody) {
        return request<SaveTeamPhotoResult>(
          `/api/mobile/teams/${encodeURIComponent(teamId)}/photo`,
          { method: "PUT", body, auth: true },
        );
      },
      /**
       * An Owner asks to delete the team, typing its name (a sign-in in the
       * last 15 minutes). With one Owner it is deleted now; otherwise every
       * other Owner is asked to approve.
       */
      requestDeletion(teamId: string, confirmName: string) {
        return request<TeamDeletionResult>(
          `/api/mobile/teams/${encodeURIComponent(teamId)}/deletion`,
          { method: "POST", body: { confirmName }, auth: true },
        );
      },
      /** Another Owner approves; the last approval deletes the team. */
      approveDeletion(teamId: string, requestId: string) {
        return request<TeamDeletionResult>(
          `/api/mobile/teams/${encodeURIComponent(teamId)}/deletion/${encodeURIComponent(requestId)}/approve`,
          { method: "POST", auth: true },
        );
      },
      /** Any Owner stops a request to delete the team. */
      cancelDeletion(teamId: string, requestId: string) {
        return request<TeamDeletionResult>(
          `/api/mobile/teams/${encodeURIComponent(teamId)}/deletion/${encodeURIComponent(requestId)}`,
          { method: "DELETE", auth: true },
        );
      },
    },
    /**
     * "Is this username free?" as the person types: their own profile, a
     * team's (Owners) or a team about to be made. Rate-limited per person.
     */
    usernames: {
      check(body: UsernameCheckBody) {
        return request<UsernameCheckResult>("/api/mobile/usernames/check", {
          method: "POST",
          body,
          auth: true,
        });
      },
    },
    /**
     * Trust & Verification (PROJECT.md §30). A place owner or an organizer
     * asks Abonten to review documents supporting their link to the
     * business; an admin decides. Ships switched off — `program` reports
     * both switches false until the programme is opened.
     */
    verification: {
      program() {
        return request<VerificationProgramResult>(
          "/api/mobile/verification/program",
          { method: "GET", auth: true },
        );
      },
      /** The whole verification screen for one place or organizer. */
      subject(body: VerificationSubjectBody) {
        const qs = new URLSearchParams({
          subjectType: body.subjectType,
          subjectId: body.subjectId,
        }).toString();
        return request<VerificationSubjectResult>(
          `/api/mobile/verification/subject?${qs}`,
          { method: "GET", auth: true },
        );
      },
      /** Opens a draft request. */
      start(body: StartVerificationBody) {
        return request<StartVerificationResult>(
          "/api/mobile/verification/cases",
          { method: "POST", body, auth: true },
        );
      },
      update(caseId: string, body: UpdateVerificationBody) {
        return request<VerificationActionResult>(
          `/api/mobile/verification/cases/${encodeURIComponent(caseId)}`,
          { method: "POST", body, auth: true },
        );
      },
      /**
       * A signed upload ticket for one document, then
       * storage.from(bucket).uploadToSignedUrl(path, token, bytes).
       */
      requestEvidenceUpload(caseId: string, body: VerificationEvidenceBody) {
        return request<VerificationEvidenceTicketResult>(
          `/api/mobile/verification/cases/${encodeURIComponent(caseId)}/evidence`,
          { method: "POST", body, auth: true },
        );
      },
      removeEvidence(caseId: string, evidenceId: string) {
        return request<VerificationActionResult>(
          `/api/mobile/verification/cases/${encodeURIComponent(caseId)}/evidence/${encodeURIComponent(evidenceId)}/delete`,
          { method: "POST", auth: true },
        );
      },
      submit(caseId: string) {
        return request<VerificationActionResult>(
          `/api/mobile/verification/cases/${encodeURIComponent(caseId)}/submit`,
          { method: "POST", auth: true },
        );
      },
      withdraw(caseId: string) {
        return request<VerificationActionResult>(
          `/api/mobile/verification/cases/${encodeURIComponent(caseId)}/withdraw`,
          { method: "POST", auth: true },
        );
      },
    },

    content: {
      /** What the caller may use of Spotlight + Stories. Ships off. */
      program() {
        return request<ContentProgramResult>("/api/mobile/content/program", {
          method: "GET",
          auth: true,
        });
      },
      feed(params: {
        surface: ContentFeedSurface;
        cursor?: string | null;
        lat?: number;
        lng?: number;
        radiusKm?: number;
        viewerKey?: string;
      }) {
        const qs = new URLSearchParams();
        for (const [key, value] of Object.entries(params)) {
          if (value === undefined || value === null || value === "") continue;
          qs.set(key, String(value));
        }
        return request<ContentFeedResult>(
          `/api/mobile/content/feed?${qs.toString()}`,
          { method: "GET", auth: true },
        );
      },
      search(q: string) {
        return request<ApiEnvelope<{ posts: ContentDocumentResult["data"][] }>>(
          `/api/mobile/content/search?q=${encodeURIComponent(q)}`,
          { method: "GET", auth: true },
        );
      },
      post(postId: string) {
        return request<ContentPostResult>(
          `/api/mobile/content/posts/${encodeURIComponent(postId)}`,
          { method: "GET", auth: true },
        );
      },
      /** Register a signed Cloudinary upload (uploads.signature("content")). */
      registerMedia(body: {
        kind: ContentKind;
        publicId: string;
        resourceType: "image" | "video";
        version: number;
        trimStartSeconds?: number | null;
        trimEndSeconds?: number | null;
      }) {
        return request<ContentMediaResult>("/api/mobile/content/media", {
          method: "POST",
          body,
          auth: true,
        });
      },
      deleteMedia(mediaId: string) {
        return request<ApiEnvelope<undefined>>(
          `/api/mobile/content/media/${encodeURIComponent(mediaId)}`,
          { method: "DELETE", auth: true },
        );
      },
      createPost(body: {
        kind: ContentKind;
        publisher: { kind: ContentPublisherKind; placeId?: string | null };
        mediaIds: string[];
        caption?: string | null;
        hashtags?: string[];
        eventId?: string | null;
        placeId?: string | null;
        category?: string | null;
        allowComments?: boolean;
        allowDownload?: boolean;
        rightsAcknowledged: true;
        publish?: boolean;
        clientRequestId?: string;
      }) {
        return request<ContentDocumentResult>("/api/mobile/content/posts", {
          method: "POST",
          body,
          auth: true,
        });
      },
      updatePost(
        postId: string,
        patch: {
          caption?: string | null;
          hashtags?: string[];
          eventId?: string | null;
          placeId?: string | null;
          allowComments?: boolean;
          allowDownload?: boolean;
        },
      ) {
        return request<ContentDocumentResult>(
          `/api/mobile/content/posts/${encodeURIComponent(postId)}`,
          { method: "PATCH", body: { patch }, auth: true },
        );
      },
      publishPost(postId: string) {
        return request<ContentDocumentResult>(
          `/api/mobile/content/posts/${encodeURIComponent(postId)}/publish`,
          { method: "POST", auth: true },
        );
      },
      deletePost(postId: string) {
        return request<ApiEnvelope<undefined>>(
          `/api/mobile/content/posts/${encodeURIComponent(postId)}`,
          { method: "DELETE", auth: true },
        );
      },
      mine(params: {
        kind?: ContentKind;
        status?: "published" | "draft";
        cursor?: string | null;
        /** The person's own posts even while managing as a team. */
        personal?: boolean;
      }) {
        const qs = new URLSearchParams();
        if (params.kind) qs.set("kind", params.kind);
        if (params.status) qs.set("status", params.status);
        if (params.cursor) qs.set("cursor", params.cursor);
        if (params.personal) qs.set("personal", "true");
        return request<ContentOwnPostsResult>(
          `/api/mobile/content/mine?${qs.toString()}`,
          { method: "GET", auth: true },
        );
      },
      saved(cursor?: string | null) {
        const qs = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
        return request<ContentPostsPageResult>(
          `/api/mobile/content/saved${qs}`,
          { method: "GET", auth: true },
        );
      },
      /** The Spotlights linked to one event (event page Videos row). */
      eventPosts(eventId: string) {
        return request<EventPostsResult>(
          `/api/mobile/content/event?eventId=${encodeURIComponent(eventId)}`,
          { method: "GET", auth: true },
        );
      },
      publisher(params: {
        publisherKind: "organizer" | "place";
        publisherId: string;
        kind?: ContentKind;
        cursor?: string | null;
      }) {
        const qs = new URLSearchParams();
        qs.set("publisherKind", params.publisherKind);
        qs.set("publisherId", params.publisherId);
        if (params.kind) qs.set("kind", params.kind);
        if (params.cursor) qs.set("cursor", params.cursor);
        return request<ContentPostsPageResult>(
          `/api/mobile/content/publisher?${qs.toString()}`,
          { method: "GET", auth: true },
        );
      },
      download(postId: string) {
        return request<ApiEnvelope<{ url: string }>>(
          `/api/mobile/content/posts/${encodeURIComponent(postId)}/download`,
          { method: "GET", auth: true },
        );
      },
      insights(postId: string, days = 30) {
        return request<ContentInsightsResult>(
          `/api/mobile/content/posts/${encodeURIComponent(postId)}/insights?days=${days}`,
          { method: "GET", auth: true },
        );
      },
      like(postId: string, liked: boolean) {
        return request<ContentCountsResult>("/api/mobile/content/like", {
          method: "POST",
          body: { postId, liked },
          auth: true,
        });
      },
      save(postId: string, saved: boolean) {
        return request<ContentCountsResult>("/api/mobile/content/save", {
          method: "POST",
          body: { postId, saved },
          auth: true,
        });
      },
      react(postId: string, emoji: ContentReactionEmoji | null) {
        return request<ContentCountsResult>("/api/mobile/content/react", {
          method: "POST",
          body: { postId, emoji },
          auth: true,
        });
      },
      share(postId: string, channel: ContentShareChannel = "native") {
        return request<ContentCountsResult>("/api/mobile/content/share", {
          method: "POST",
          body: { postId, channel },
          auth: true,
        });
      },
      notInterested(postId: string, notInterested = true) {
        return request<ApiEnvelope<{ notInterested: boolean }>>(
          "/api/mobile/content/not-interested",
          { method: "POST", body: { postId, notInterested }, auth: true },
        );
      },
      comments(
        postId: string,
        params: { parentId?: string | null; cursor?: string | null } = {},
      ) {
        const qs = new URLSearchParams();
        if (params.parentId) qs.set("parentId", params.parentId);
        if (params.cursor) qs.set("cursor", params.cursor);
        return request<ContentCommentsResult>(
          `/api/mobile/content/posts/${encodeURIComponent(postId)}/comments?${qs.toString()}`,
          { method: "GET", auth: true },
        );
      },
      comment(postId: string, body: string, parentId?: string | null) {
        return request<ContentCommentResult>(
          `/api/mobile/content/posts/${encodeURIComponent(postId)}/comments`,
          {
            method: "POST",
            body: { body, parentId: parentId ?? null },
            auth: true,
          },
        );
      },
      deleteComment(commentId: string) {
        return request<ApiEnvelope<undefined>>(
          `/api/mobile/content/comments/${encodeURIComponent(commentId)}`,
          { method: "DELETE", auth: true },
        );
      },
      likeComment(commentId: string, liked: boolean) {
        return request<ApiEnvelope<{ liked: boolean; likeCount: number }>>(
          `/api/mobile/content/comments/${encodeURIComponent(commentId)}`,
          { method: "POST", body: { liked }, auth: true },
        );
      },
      followStatus(targetKind: FollowTargetKind, targetId: string) {
        return request<FollowStatusResult>(
          `/api/mobile/content/follow?targetKind=${targetKind}&targetId=${encodeURIComponent(targetId)}`,
          { method: "GET", auth: true },
        );
      },
      setFollow(
        targetKind: FollowTargetKind,
        targetId: string,
        following: boolean,
        /** Followed from an "On Abonten" tile: counted against its entry. */
        opts: { showcaseEntryId?: string } = {},
      ) {
        return request<FollowStatusResult>("/api/mobile/content/follow", {
          method: "POST",
          body: {
            targetKind,
            targetId,
            following,
            ...(opts.showcaseEntryId
              ? { showcaseEntryId: opts.showcaseEntryId }
              : {}),
          },
          auth: true,
        });
      },
      following() {
        return request<
          ApiEnvelope<
            {
              targetKind: FollowTargetKind;
              targetId: string;
              name: string;
              username: string | null;
              slug: string | null;
              avatarPublicId: string | null;
              avatarVersion: string | null;
              createdAt: string;
            }[]
          >
        >("/api/mobile/content/following", { method: "GET", auth: true });
      },
      attachableEvents() {
        return request<
          ApiEnvelope<
            {
              id: string;
              title: string;
              eventCode: string;
              placeId: string | null;
              startsAt: string | null;
            }[]
          >
        >("/api/mobile/content/attachable-events", {
          method: "GET",
          auth: true,
        });
      },
      storyTray() {
        return request<StoryTrayResult>("/api/mobile/content/stories/tray", {
          method: "GET",
          auth: true,
        });
      },
      storySequence(publisherKind: ContentPublisherKind, publisherId: string) {
        return request<StorySequenceResult>(
          `/api/mobile/content/stories/sequence?publisherKind=${publisherKind}&publisherId=${encodeURIComponent(publisherId)}`,
          { method: "GET", auth: true },
        );
      },
      /** A private reply or reaction to a Story; it is sent to Messages. */
      replyToStory(body: {
        postId: string;
        kind: "text" | "reaction";
        content: string;
        clientGeneratedId?: string | null;
      }) {
        return request<StoryReplyResult>("/api/mobile/content/stories/reply", {
          method: "POST",
          body,
          auth: true,
        });
      },
      muteStories(
        publisherKind: ContentPublisherKind,
        publisherId: string,
        muted: boolean,
      ) {
        return request<ApiEnvelope<{ muted: boolean }>>(
          "/api/mobile/content/stories/mute",
          {
            method: "POST",
            body: { publisherKind, publisherId, muted },
            auth: true,
          },
        );
      },
      /** Batched view telemetry; the server validates every event. */
      views(viewerKey: string, events: ContentViewEventInput[]) {
        return request<ApiEnvelope<{ accepted: number; invalid: number }>>(
          "/api/mobile/content/views",
          { method: "POST", body: { viewerKey, events }, auth: true },
        );
      },
      click(body: {
        viewerKey: string;
        postId: string;
        kind: "profile" | "event" | "place" | "ticket" | "cta" | "hashtag";
        campaignId?: string | null;
      }) {
        return request<ApiEnvelope<{ accepted: boolean }>>(
          "/api/mobile/content/clicks",
          { method: "POST", body, auth: true },
        );
      },
      promotionOptions() {
        return request<ContentPromotionOptionsResult>(
          "/api/mobile/content/campaigns/options",
          { method: "GET", auth: true },
        );
      },
      estimatePromotion(body: {
        postId: string;
        budgetMinor: number;
        durationDays: number;
        targeting:
          | { area: "everywhere" }
          | { area: "near_post"; radiusKm: number };
      }) {
        return request<ContentPromotionEstimateResult>(
          "/api/mobile/content/campaigns/estimate",
          { method: "POST", body, auth: true },
        );
      },
      campaigns() {
        return request<ContentCampaignsResult>(
          "/api/mobile/content/campaigns",
          {
            method: "GET",
            auth: true,
          },
        );
      },
      createCampaign(body: {
        postId: string;
        budgetMinor: number;
        durationDays: number;
        objective: string;
        startsAt: string;
        targeting:
          | { area: "everywhere" }
          | { area: "near_post"; radiusKm: number };
      }) {
        return request<ContentCampaignCreateResult>(
          "/api/mobile/content/campaigns",
          { method: "POST", body, auth: true },
        );
      },
      campaign(campaignId: string) {
        return request<ContentCampaignDetailResult>(
          `/api/mobile/content/campaigns/${encodeURIComponent(campaignId)}`,
          { method: "GET", auth: true },
        );
      },
      campaignAction(
        campaignId: string,
        action: "pause" | "resume" | "cancel",
        reason?: string,
      ) {
        return request<ContentCampaignResult>(
          `/api/mobile/content/campaigns/${encodeURIComponent(campaignId)}`,
          { method: "POST", body: { action, reason }, auth: true },
        );
      },
      campaignCheckout(checkoutId: string) {
        return request<ContentCampaignCheckoutResult>(
          `/api/mobile/content/campaigns/checkout/${encodeURIComponent(checkoutId)}`,
          { method: "GET", auth: true },
        );
      },
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
