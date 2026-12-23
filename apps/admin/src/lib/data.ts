import { requireAdmin } from "@/lib/adminGuard";
import { getServiceClient } from "@/lib/serviceClient";
import {
  type ResolvedAdminRange,
  parseAdminRangeParams,
} from "@abonten/core/admin/adminDateRange";
import type {
  SocialChannel,
  SocialPostStatus,
} from "@abonten/core/social/socialChannels";
import { getPlatformAnalyticsCore } from "@abonten/services/admin/analytics/analyticsAdminCore";
import { listAuditLogCore } from "@abonten/services/admin/audit/listAuditLogCore";
import {
  type ListEventsFilters,
  type ListOrganizersFilters,
  type ListPlacesFilters,
  getEventDetailCore,
  getOrganizerDetailCore,
  getPlaceDetailCore,
  listEventsCore,
  listOrganizersCore,
  listPlacesCore,
} from "@abonten/services/admin/catalog/catalogAdminCore";
import {
  type ListClaimsFilters,
  getClaimDetailCore,
  listClaimsCore,
} from "@abonten/services/admin/claims/claimsAdminCore";
import {
  type ListContentFilters,
  contentModerationCountsCore,
  listModeratableContentCore,
} from "@abonten/services/admin/content/contentBrowseCore";
import {
  getCampaignAdminCore,
  listCampaignsAdminCore,
} from "@abonten/services/admin/content/contentCampaignAdminCore";
import {
  getContentOverviewCore,
  getContentPostAdminCore,
  getContentSettingsCore,
  listContentCommentsAdminCore,
  listContentPostsAdminCore,
} from "@abonten/services/admin/content/contentPlatformAdminCore";
import { getPromotionPricingAdminCore } from "@abonten/services/admin/content/contentPromotionPricingAdminCore";
import { getDashboardCore } from "@abonten/services/admin/dashboard/getDashboardCore";
import { getDiscoveryOverviewCore } from "@abonten/services/admin/discovery/discoveryAdminCore";
import { getSearchVocabularyCore } from "@abonten/services/admin/discovery/searchVocabularyAdminCore";
import { getCampaignAnalyticsCore } from "@abonten/services/admin/fieldOps/analyticsAdminCore";
import {
  type ListCampaignsFilters,
  getCampaignDetailCore,
  listCampaignsCore,
} from "@abonten/services/admin/fieldOps/campaignsAdminCore";
import {
  type ListCommissionFilters,
  getCommissionAdminDetailCore,
  listCommissionsAdminCore,
} from "@abonten/services/admin/fieldOps/commissionsAdminCore";
import { listContentAdminCore } from "@abonten/services/admin/fieldOps/contentAdminCore";
import {
  type ListOnboardingsFilters,
  getOnboardingAdminDetailCore,
  listOnboardingsAdminCore,
} from "@abonten/services/admin/fieldOps/onboardingsAdminCore";
import { getFieldOpsOverviewCore } from "@abonten/services/admin/fieldOps/overviewAdminCore";
import {
  getPayoutBatchCore,
  listPayoutBatchesCore,
  previewPayoutBatchCore,
} from "@abonten/services/admin/fieldOps/payoutsAdminCore";
import {
  getRegionDetailCore,
  listRegionsCore,
} from "@abonten/services/admin/fieldOps/regionsAdminCore";
import { listFlagQueueAdminCore } from "@abonten/services/admin/fieldOps/reviewQueueAdminCore";
import { listCommissionRulesCore } from "@abonten/services/admin/fieldOps/rulesAdminCore";
import { getFieldOpsSettingsCore } from "@abonten/services/admin/fieldOps/settingsAdminCore";
import { listTeamMembersCore } from "@abonten/services/admin/fieldOps/teamAdminCore";
import {
  type ListTransactionsFilters,
  getFinanceOverviewCore,
  getOrganizerFinanceCore,
  getTransactionDetailCore,
  listOrphanCapturesCore,
  listPayoutsCore,
  listRefundPartsCore,
  listRefundsCore,
  listTransactionsCore,
} from "@abonten/services/admin/finance/financeAdminCore";
import {
  type ListPaymentAttemptsFilters,
  listPaymentAttemptsCore,
} from "@abonten/services/admin/finance/paymentAttemptsAdminCore";
import {
  getIdentitySettingsCore,
  getIdentityVerificationCore,
  identitySummariesCore,
  listIdentityVerificationsCore,
} from "@abonten/services/admin/identity/identityAdminCore";
import {
  type ListBlocksFilters,
  listConversationBlocksCore,
} from "@abonten/services/admin/moderation/blocksAdminCore";
import {
  type ListNotificationsFilters,
  getNotificationAdminCore,
  listNotificationsAdminCore,
} from "@abonten/services/admin/notifications/notificationsAdminCore";
import {
  getErrorGroupCore,
  getHealthSnapshotCore,
  getMetricsOverviewCore,
  listErrorGroupsCore,
  listIncidentsCore,
} from "@abonten/services/admin/observability/observabilityCore";
import {
  type ListReportsFilters,
  getReportDetailCore,
  listReportGroupsCore,
  listReportsCore,
} from "@abonten/services/admin/reports/reportsAdminCore";
import { getNotificationDeliveryStatsCore } from "@abonten/services/admin/rewards/notificationDeliveryAdminCore";
import { getPromoterLoyaltySummaryCore } from "@abonten/services/admin/rewards/promoterLoyaltyAdminCore";
import { getRebateSummaryCore } from "@abonten/services/admin/rewards/rebateAdminCore";
import {
  getReferralSummaryCore,
  listRewardEventsCore,
  listRewardRulesCore,
} from "@abonten/services/admin/rewards/referralAdminCore";
import {
  getCreditAccountDetailCore,
  getRewardsOverviewCore,
  listCreditAccountsCore,
  listPendingCreditAdjustmentsCore,
} from "@abonten/services/admin/rewards/rewardsAdminCore";
import {
  getSafetyAdminOverviewCore,
  getSafetySessionAdminCore,
  getSafetySettingsCore,
  listSafetySessionsCore,
} from "@abonten/services/admin/safety/safetyAdminCore";
import { globalSearchCore } from "@abonten/services/admin/search/globalSearchCore";
import {
  getRoleMatrixCore,
  listAdminStaffCore,
} from "@abonten/services/admin/settings/adminSettingsCore";
import {
  type ShopAdminOrderView,
  getAdminShopCore,
  getAdminShopOrderCore,
  getShopOverviewCore,
  getShopSettingsCore,
  listAdminShopOrdersCore,
  listAdminShopsCore,
  listShopReviewQueueCore,
} from "@abonten/services/admin/shop/shopAdminCore";
import {
  getShowcaseAdminViewCore,
  getShowcaseSettingsCore,
} from "@abonten/services/admin/showcase/showcaseAdminCore";
import {
  getSocialQueueSettingsCore,
  listSocialQueueCore,
} from "@abonten/services/admin/social/socialQueueAdminCore";
import {
  type ListSupportFilters,
  getSupportConversationDetailCore,
  listSupportConversationsCore,
} from "@abonten/services/admin/support/supportAdminCore";
import {
  getTeamAdminCore,
  getTeamSettingsCore,
  listTeamsAdminCore,
} from "@abonten/services/admin/teams/teamsAdminCore";
import {
  getTicketPlanAdminCore,
  getTicketPlanSettingsCore,
  listTicketPlansAdminCore,
} from "@abonten/services/admin/ticketPlans/ticketPlansAdminCore";
import {
  getTicketTransferSettingsCore,
  listTicketTransfersAdminCore,
} from "@abonten/services/admin/ticketTransfers/ticketTransfersAdminCore";
import {
  getToolSettingsAdminCore,
  getToolsAdminOverviewCore,
  listAnnouncementsAdminCore,
  listToolPurchasesAdminCore,
  listToolTiersAdminCore,
} from "@abonten/services/admin/tools/toolsAdminCore";
import {
  type ListUsersFilters,
  getUserDetailCore,
  listUsersCore,
} from "@abonten/services/admin/users/usersAdminCore";
import {
  type ListVerificationFilters,
  getVerificationCaseDetailCore,
  listVerificationCasesCore,
  verificationOverviewCore,
} from "@abonten/services/admin/verification/verificationAdminCore";
import {
  getWeeklyEditionAdminCore,
  listWeeklyEditionsCore,
} from "@abonten/services/admin/weekly/weeklyAdminCore";
import {
  getWeeklySettingsCore,
  listWeeklyScopesCore,
} from "@abonten/services/admin/weekly/weeklySettingsAdminCore";
import { getMarketOrDefault } from "@abonten/services/markets/marketConfig";
import type { DashboardRange } from "@abonten/types/adminTypes";

const REPORT_ATTACH_TTL = 300;

async function signReportAttachment(path: string): Promise<string | null> {
  const { data } = await getServiceClient()
    .storage.from("report-attachments")
    .createSignedUrl(path, REPORT_ATTACH_TTL);
  return data?.signedUrl ?? null;
}

async function signClaimDocument(path: string): Promise<string | null> {
  const { data } = await getServiceClient()
    .storage.from("place-claim-documents")
    .createSignedUrl(path, REPORT_ATTACH_TTL);
  return data?.signedUrl ?? null;
}

// Verification evidence is business paperwork. The link is minted only for
// a reviewer the service already checked holds verification.evidence, and it
// expires in five minutes.
async function signVerificationEvidence(path: string): Promise<string | null> {
  const { data } = await getServiceClient()
    .storage.from("verification-evidence")
    .createSignedUrl(path, REPORT_ATTACH_TTL);
  return data?.signedUrl ?? null;
}

/** `?currency=NGN` on a money report: an ISO code, else the default. */
function reportCurrencyParam(
  searchParams: Record<string, string | string[] | undefined>,
): string | null {
  const v = searchParams.currency;
  return typeof v === "string" && /^[A-Za-z]{3}$/.test(v)
    ? v.toUpperCase()
    : null;
}

// Pages hand their raw search params straight in: the range is parsed and
// validated in one place (@abonten/core/admin/adminDateRange), so a bad link
// shows a sensible 30-day view instead of an error.
export async function loadDashboard(
  searchParams: Record<string, string | string[] | undefined>,
) {
  const ctx = await requireAdmin();
  return getDashboardCore(
    getServiceClient(),
    ctx,
    parseAdminRangeParams(searchParams),
    reportCurrencyParam(searchParams),
  );
}

export async function loadReports(filters: ListReportsFilters) {
  const ctx = await requireAdmin();
  return listReportsCore(getServiceClient(), ctx, filters);
}

export async function loadReportGroups() {
  const ctx = await requireAdmin();
  return listReportGroupsCore(getServiceClient(), ctx, {
    onlyOpen: true,
    limit: 50,
  });
}

export async function loadReportDetail(id: string) {
  const ctx = await requireAdmin();
  return getReportDetailCore(getServiceClient(), ctx, id, {
    signAttachment: signReportAttachment,
  });
}

export async function loadUsers(filters: ListUsersFilters) {
  const ctx = await requireAdmin();
  return listUsersCore(getServiceClient(), ctx, filters);
}

export async function loadUserDetail(id: string) {
  const ctx = await requireAdmin();
  return getUserDetailCore(getServiceClient(), ctx, id);
}

export async function loadAudit(
  filters: Parameters<typeof listAuditLogCore>[2],
) {
  const ctx = await requireAdmin();
  return listAuditLogCore(getServiceClient(), ctx, filters);
}

export async function loadMonitoring() {
  const ctx = await requireAdmin();
  const svc = getServiceClient();
  const [health, errors, metrics, incidents] = await Promise.all([
    getHealthSnapshotCore(svc, ctx),
    listErrorGroupsCore(svc, ctx, { status: "all" }),
    getMetricsOverviewCore(svc, ctx, { sinceHours: 24 }),
    listIncidentsCore(svc, ctx),
  ]);
  return { ctx, health, errors, metrics, incidents };
}

export async function loadSettings() {
  const ctx = await requireAdmin();
  const svc = getServiceClient();
  const [staff, matrix] = await Promise.all([
    listAdminStaffCore(svc, ctx),
    getRoleMatrixCore(svc, ctx),
  ]);
  return { ctx, staff, matrix };
}

// ── Notification operations ─────────────────────────────────

export async function loadNotifications(filters: ListNotificationsFilters) {
  const ctx = await requireAdmin();
  const list = await listNotificationsAdminCore(
    getServiceClient(),
    ctx,
    filters,
  );
  return { ctx, list };
}

export async function loadNotificationDetail(id: string) {
  const ctx = await requireAdmin();
  const detail = await getNotificationAdminCore(getServiceClient(), ctx, id);
  return { ctx, detail };
}

// ── Phase 2: Claims ─────────────────────────────────────────

export async function loadClaims(filters: ListClaimsFilters) {
  const ctx = await requireAdmin();
  return listClaimsCore(getServiceClient(), ctx, filters);
}

export async function loadClaimDetail(id: string) {
  const ctx = await requireAdmin();
  return getClaimDetailCore(getServiceClient(), ctx, id, {
    signDoc: signClaimDocument,
  });
}

// ── Phase 2: Content moderation browse ──────────────────────

export async function loadContent(filters: ListContentFilters) {
  const ctx = await requireAdmin();
  const svc = getServiceClient();
  const [list, counts] = await Promise.all([
    listModeratableContentCore(svc, ctx, filters),
    contentModerationCountsCore(svc, ctx, filters.targetType),
  ]);
  return { list, counts };
}

// ── Phase 2: Catalog (events / places / organizers) ─────────

export async function loadEvents(filters: ListEventsFilters) {
  const ctx = await requireAdmin();
  return listEventsCore(getServiceClient(), ctx, filters);
}
export async function loadEventDetail(id: string) {
  const ctx = await requireAdmin();
  return getEventDetailCore(getServiceClient(), ctx, id);
}
export async function loadPlaces(filters: ListPlacesFilters) {
  const ctx = await requireAdmin();
  return listPlacesCore(getServiceClient(), ctx, filters);
}
export async function loadPlaceDetail(id: string) {
  const ctx = await requireAdmin();
  return getPlaceDetailCore(getServiceClient(), ctx, id);
}
export async function loadOrganizers(filters: ListOrganizersFilters) {
  const ctx = await requireAdmin();
  return listOrganizersCore(getServiceClient(), ctx, filters);
}
export async function loadOrganizerDetail(id: string) {
  const ctx = await requireAdmin();
  return getOrganizerDetailCore(getServiceClient(), ctx, id);
}

// ── Phase 3: Finance (read-only) ───────────────────────────

export async function loadFinanceOverview(
  searchParams: Record<string, string | string[] | undefined>,
) {
  const ctx = await requireAdmin();
  return getFinanceOverviewCore(
    getServiceClient(),
    ctx,
    parseAdminRangeParams(searchParams),
    reportCurrencyParam(searchParams),
  );
}
export async function loadTransactions(filters: ListTransactionsFilters) {
  const ctx = await requireAdmin();
  return listTransactionsCore(getServiceClient(), ctx, filters);
}
export async function loadPaymentAttempts(filters: ListPaymentAttemptsFilters) {
  const ctx = await requireAdmin();
  return listPaymentAttemptsCore(getServiceClient(), ctx, filters);
}
export async function loadTransactionDetail(id: string) {
  const ctx = await requireAdmin();
  return getTransactionDetailCore(getServiceClient(), ctx, id);
}
export async function loadRefunds(
  filters: Parameters<typeof listRefundsCore>[2],
) {
  const ctx = await requireAdmin();
  return listRefundsCore(getServiceClient(), ctx, filters);
}
export async function loadRefundParts(
  filters: Parameters<typeof listRefundPartsCore>[2],
) {
  const ctx = await requireAdmin();
  return listRefundPartsCore(getServiceClient(), ctx, filters);
}
export async function loadOrphanCaptures() {
  const ctx = await requireAdmin();
  return listOrphanCapturesCore(getServiceClient(), ctx);
}
export async function loadPayouts(
  filters: Parameters<typeof listPayoutsCore>[2],
) {
  const ctx = await requireAdmin();
  return listPayoutsCore(getServiceClient(), ctx, filters);
}
export async function loadOrganizerFinance(id: string) {
  const ctx = await requireAdmin();
  return getOrganizerFinanceCore(getServiceClient(), ctx, id);
}

// ── Phase 4: error-group detail + analytics ────────────────

export async function loadErrorGroup(fingerprint: string) {
  const ctx = await requireAdmin();
  return getErrorGroupCore(getServiceClient(), ctx, fingerprint);
}

export async function loadAnalytics(
  searchParams: Record<string, string | string[] | undefined>,
) {
  const ctx = await requireAdmin();
  return getPlatformAnalyticsCore(
    getServiceClient(),
    ctx,
    parseAdminRangeParams(searchParams),
    reportCurrencyParam(searchParams),
  );
}

// ── Phase 5: global search ─────────────────────────────────

export async function loadSearch(q: string) {
  const ctx = await requireAdmin();
  return globalSearchCore(getServiceClient(), ctx, { q });
}

// ── In-app support queue + blocked-users browser ────────────

export async function loadSupportQueue(filters: ListSupportFilters) {
  const ctx = await requireAdmin();
  return listSupportConversationsCore(getServiceClient(), ctx, filters);
}

export async function loadSupportConversation(id: string) {
  const ctx = await requireAdmin();
  return getSupportConversationDetailCore(getServiceClient(), ctx, id);
}

export async function loadBlocks(filters: ListBlocksFilters) {
  const ctx = await requireAdmin();
  return listConversationBlocksCore(getServiceClient(), ctx, filters);
}

// ── Rewards (Abonten Credit) ────────────────────────────────

export async function loadRewardsOverview(range: {
  from: string;
  to: string;
  currency?: string | null;
}) {
  const ctx = await requireAdmin();
  const svc = getServiceClient();
  const [overview, pending] = await Promise.all([
    getRewardsOverviewCore(svc, ctx, range),
    listPendingCreditAdjustmentsCore(svc, ctx),
  ]);
  return { ctx, overview, pending };
}

export async function loadNotificationDelivery(sinceDays = 7) {
  const ctx = await requireAdmin();
  return getNotificationDeliveryStatsCore(getServiceClient(), ctx, sinceDays);
}

export async function loadCreditAccounts(
  filters: Parameters<typeof listCreditAccountsCore>[2],
) {
  const ctx = await requireAdmin();
  return listCreditAccountsCore(getServiceClient(), ctx, filters);
}

export async function loadReferrals(
  filters: Parameters<typeof listRewardEventsCore>[2],
  range: ResolvedAdminRange,
) {
  const ctx = await requireAdmin();
  const svc = getServiceClient();
  const [summary, events] = await Promise.all([
    getReferralSummaryCore(svc, ctx, range),
    listRewardEventsCore(svc, ctx, {
      ...filters,
      ruleKeys: [
        "event_referral",
        "friend_referral_referrer",
        "friend_referral_referee",
      ],
    }),
  ]);
  return { ctx, summary, events };
}

export async function loadRebates(
  filters: Parameters<typeof listRewardEventsCore>[2],
  range: ResolvedAdminRange,
) {
  const ctx = await requireAdmin();
  const svc = getServiceClient();
  const [summary, events] = await Promise.all([
    getRebateSummaryCore(svc, ctx, range),
    listRewardEventsCore(svc, ctx, {
      ...filters,
      ruleKeys: [
        "organizer_rebate",
        "venue_rebate",
        "organizer_milestone",
        "place_visits",
      ],
    }),
  ]);
  return { ctx, summary, events };
}

export async function loadPromoters(
  filters: Parameters<typeof listRewardEventsCore>[2],
  range: ResolvedAdminRange,
) {
  const ctx = await requireAdmin();
  const svc = getServiceClient();
  const [summary, events] = await Promise.all([
    getPromoterLoyaltySummaryCore(svc, ctx, range),
    listRewardEventsCore(svc, ctx, {
      ...filters,
      ruleKeys: ["promoter_commission", "loyalty_fee_rebate"],
    }),
  ]);
  return { ctx, summary, events };
}

export async function loadRewardQueue(cursor?: string | null) {
  const ctx = await requireAdmin();
  const events = await listRewardEventsCore(getServiceClient(), ctx, {
    status: "held",
    cursor,
  });
  return { ctx, events };
}

export async function loadRewardRules() {
  const ctx = await requireAdmin();
  const rules = await listRewardRulesCore(getServiceClient(), ctx);
  return { ctx, rules };
}

// ── Field Ops (regional promotion programme) ────────────────

export async function loadFieldOpsOverview() {
  const ctx = await requireAdmin();
  const overview = await getFieldOpsOverviewCore(getServiceClient(), ctx);
  return { ctx, overview };
}

export async function loadFieldOpsCampaigns(filters: ListCampaignsFilters) {
  const ctx = await requireAdmin();
  const svc = getServiceClient();
  const [campaigns, regions] = await Promise.all([
    listCampaignsCore(svc, ctx, filters),
    listRegionsCore(svc, ctx),
  ]);
  return { ctx, campaigns, regions };
}

export async function loadFieldOpsCampaign(campaignId: string) {
  const ctx = await requireAdmin();
  const svc = getServiceClient();
  const [detail, members, rules] = await Promise.all([
    getCampaignDetailCore(svc, ctx, campaignId),
    listTeamMembersCore(svc, ctx, campaignId),
    listCommissionRulesCore(svc, ctx, campaignId),
  ]);
  return { ctx, detail, members, rules };
}

export async function loadFieldOpsRegions() {
  const ctx = await requireAdmin();
  const regions = await listRegionsCore(getServiceClient(), ctx);
  return { ctx, regions };
}

export async function loadFieldOpsRegion(regionId: string) {
  const ctx = await requireAdmin();
  const detail = await getRegionDetailCore(getServiceClient(), ctx, regionId);
  return { ctx, detail };
}

export async function loadFieldOpsRules() {
  const ctx = await requireAdmin();
  const rules = await listCommissionRulesCore(getServiceClient(), ctx, null);
  return { ctx, rules };
}

export async function loadFieldOpsOnboardings(filters: ListOnboardingsFilters) {
  const ctx = await requireAdmin();
  const svc = getServiceClient();
  const [onboardings, campaigns] = await Promise.all([
    listOnboardingsAdminCore(svc, ctx, filters),
    listCampaignsCore(svc, ctx, { status: "all" }),
  ]);
  return { ctx, onboardings, campaigns };
}

export async function loadFieldOpsOnboarding(onboardingId: string) {
  const ctx = await requireAdmin();
  const detail = await getOnboardingAdminDetailCore(
    getServiceClient(),
    ctx,
    onboardingId,
  );
  return { ctx, detail };
}

export async function loadFieldOpsCommissions(filters: ListCommissionFilters) {
  const ctx = await requireAdmin();
  const svc = getServiceClient();
  const [commissions, campaigns] = await Promise.all([
    listCommissionsAdminCore(svc, ctx, filters),
    listCampaignsCore(svc, ctx, { status: "all" }),
  ]);
  return { ctx, commissions, campaigns };
}

export async function loadFieldOpsCommission(commissionId: string) {
  const ctx = await requireAdmin();
  const detail = await getCommissionAdminDetailCore(
    getServiceClient(),
    ctx,
    commissionId,
  );
  return { ctx, detail };
}

export async function loadFieldOpsFlagQueue(filters: {
  campaignId?: string;
  cursor?: string;
}) {
  const ctx = await requireAdmin();
  const svc = getServiceClient();
  const [queue, campaigns] = await Promise.all([
    listFlagQueueAdminCore(svc, ctx, filters),
    listCampaignsCore(svc, ctx, { status: "all" }),
  ]);
  return { ctx, queue, campaigns };
}

export async function loadFieldOpsPayouts(filters: {
  campaignId?: string;
  status?: string;
}) {
  const ctx = await requireAdmin();
  const svc = getServiceClient();
  const [batches, campaigns] = await Promise.all([
    listPayoutBatchesCore(svc, ctx, filters),
    listCampaignsCore(svc, ctx, { status: "all" }),
  ]);
  // The preview only makes sense for one campaign at a time.
  const preview = filters.campaignId
    ? await previewPayoutBatchCore(svc, ctx, filters.campaignId)
    : null;
  return { ctx, batches, campaigns, preview };
}

export async function loadFieldOpsPayoutBatch(batchId: string) {
  const ctx = await requireAdmin();
  const detail = await getPayoutBatchCore(getServiceClient(), ctx, batchId);
  return { ctx, detail };
}

export async function loadFieldOpsContent(filters: {
  campaignId?: string;
  status?: string;
}) {
  const ctx = await requireAdmin();
  const svc = getServiceClient();
  const [content, campaigns] = await Promise.all([
    listContentAdminCore(svc, ctx, filters),
    listCampaignsCore(svc, ctx, { status: "all" }),
  ]);
  return { ctx, content, campaigns };
}

export async function loadFieldOpsCampaignAnalytics(campaignId: string) {
  const ctx = await requireAdmin();
  const analytics = await getCampaignAnalyticsCore(
    getServiceClient(),
    ctx,
    campaignId,
  );
  return { ctx, analytics };
}

export async function loadFieldOpsSettings() {
  const ctx = await requireAdmin();
  const settings = await getFieldOpsSettingsCore(getServiceClient(), ctx);
  return { ctx, settings };
}

export async function loadCreditAccountDetail(userId: string) {
  const ctx = await requireAdmin();
  const detail = await getCreditAccountDetailCore(
    getServiceClient(),
    ctx,
    userId,
  );
  return { ctx, detail };
}

// ── Trust & Verification ────────────────────────────────────

export async function loadVerificationCases(filters: ListVerificationFilters) {
  const ctx = await requireAdmin();
  return listVerificationCasesCore(getServiceClient(), ctx, filters);
}

export async function loadVerificationCaseDetail(id: string) {
  const ctx = await requireAdmin();
  return getVerificationCaseDetailCore(getServiceClient(), ctx, id, {
    signDoc: signVerificationEvidence,
  });
}

export async function loadVerificationOverview() {
  const ctx = await requireAdmin();
  return verificationOverviewCore(getServiceClient(), ctx);
}

// ── Discovery (search + recommendations) ────────────────────

export async function loadDiscoveryOverview(days = 14) {
  const ctx = await requireAdmin();
  const overview = await getDiscoveryOverviewCore(getServiceClient(), ctx, {
    days,
  });
  return { ctx, overview };
}

export async function loadSearchVocabulary(days = 30) {
  const ctx = await requireAdmin();
  const vocabulary = await getSearchVocabularyCore(getServiceClient(), ctx, {
    days,
  });
  return { ctx, vocabulary };
}

// ── Abonten Weekly ──────────────────────────────────────────

export async function loadWeeklyEditions(
  filters: {
    status?: "draft" | "scheduled" | "published" | "archived";
    scopeId?: string;
  } = {},
) {
  const ctx = await requireAdmin();
  const svc = getServiceClient();
  const [editions, scopes, settings] = await Promise.all([
    listWeeklyEditionsCore(svc, ctx, { ...filters, limit: 100 }),
    listWeeklyScopesCore(svc, ctx),
    getWeeklySettingsCore(svc, ctx),
  ]);
  return { ctx, editions, scopes, settings };
}

export async function loadWeeklyEdition(editionId: string) {
  const ctx = await requireAdmin();
  const svc = getServiceClient();
  const [edition, settings] = await Promise.all([
    getWeeklyEditionAdminCore(svc, ctx, editionId),
    getWeeklySettingsCore(svc, ctx),
  ]);
  // An edition is scheduled on its area's own clock: the market's zone.
  let timeZone = "UTC";
  const scopeId = edition.data?.edition.scopeId;
  if (scopeId) {
    const { data: scope } = await svc
      .from("weekly_scope")
      .select("country_code")
      .eq("id", scopeId)
      .maybeSingle();
    timeZone = (await getMarketOrDefault(scope?.country_code ?? null))
      .defaultTimeZone;
  }
  return { ctx, edition, settings, timeZone };
}

export async function loadWeeklyScopes() {
  const ctx = await requireAdmin();
  const scopes = await listWeeklyScopesCore(getServiceClient(), ctx);
  return { ctx, scopes };
}

export async function loadWeeklySettings() {
  const ctx = await requireAdmin();
  const settings = await getWeeklySettingsCore(getServiceClient(), ctx);
  return { ctx, settings };
}

// ── Spotlight + Stories ─────────────────────────────────────

export async function loadContentOverview(
  searchParams: Record<string, string | string[] | undefined>,
) {
  const ctx = await requireAdmin();
  const range = parseAdminRangeParams(searchParams);
  const currencyParam = searchParams.currency;
  const overview = await getContentOverviewCore(getServiceClient(), ctx, {
    from: range.from,
    to: range.to,
    currency: typeof currencyParam === "string" ? currencyParam : null,
  });
  return { ctx, range, overview };
}

export async function loadContentSettings() {
  const ctx = await requireAdmin();
  const [settings, pricing] = await Promise.all([
    getContentSettingsCore(getServiceClient(), ctx),
    getPromotionPricingAdminCore(getServiceClient(), ctx),
  ]);
  return { ctx, settings, pricing };
}

export async function loadContentPosts(
  filters: Parameters<typeof listContentPostsAdminCore>[2],
) {
  const ctx = await requireAdmin();
  const list = await listContentPostsAdminCore(
    getServiceClient(),
    ctx,
    filters,
  );
  return { ctx, list };
}

export async function loadContentPost(postId: string) {
  const ctx = await requireAdmin();
  const detail = await getContentPostAdminCore(getServiceClient(), ctx, postId);
  return { ctx, detail };
}

export async function loadContentComments(
  filters: Parameters<typeof listContentCommentsAdminCore>[2],
) {
  const ctx = await requireAdmin();
  const list = await listContentCommentsAdminCore(
    getServiceClient(),
    ctx,
    filters,
  );
  return { ctx, list };
}

export async function loadContentCampaigns(
  filters: Parameters<typeof listCampaignsAdminCore>[2],
) {
  const ctx = await requireAdmin();
  const list = await listCampaignsAdminCore(getServiceClient(), ctx, filters);
  return { ctx, list };
}

export async function loadContentCampaign(campaignId: string) {
  const ctx = await requireAdmin();
  const detail = await getCampaignAdminCore(
    getServiceClient(),
    ctx,
    campaignId,
  );
  return { ctx, detail };
}

// ── Abonten Safety ──────────────────────────────────────────

export async function loadSafetySettings() {
  const ctx = await requireAdmin();
  const settings = await getSafetySettingsCore(getServiceClient(), ctx);
  return { ctx, settings };
}

export async function loadSafetyOverview(
  searchParams: Record<string, string | string[] | undefined>,
) {
  const ctx = await requireAdmin();
  const one = (k: string) => {
    const v = searchParams[k];
    return typeof v === "string" && v ? v : undefined;
  };
  const kind = one("kind");
  const status = one("status");
  const [overview, sessions] = await Promise.all([
    getSafetyAdminOverviewCore(getServiceClient(), ctx, 30),
    listSafetySessionsCore(getServiceClient(), ctx, {
      kind:
        kind === "sos" || kind === "check_in" || kind === "share"
          ? kind
          : undefined,
      status:
        status === "active" ||
        status === "alerting" ||
        status === "resolved" ||
        status === "expired"
          ? status
          : undefined,
      before: one("before"),
      limit: 50,
    }),
  ]);
  return { ctx, overview, sessions };
}

export async function loadSafetySession(id: string) {
  const ctx = await requireAdmin();
  const session = await getSafetySessionAdminCore(getServiceClient(), ctx, id);
  return { ctx, session };
}

// ── Identity verification ───────────────────────────────────

const IDENTITY_STATUSES = new Set([
  "created",
  "submitted",
  "processing",
  "approved",
  "needs_review",
  "rejected",
  "failed",
  "expired",
  "cancelled",
  "revoked",
]);

export async function loadIdentityList(
  searchParams: Record<string, string | string[] | undefined>,
) {
  const ctx = await requireAdmin();
  const one = (k: string) => {
    const v = searchParams[k];
    return typeof v === "string" && v ? v : undefined;
  };
  const status = one("status");
  const userId = one("user");
  const before = one("before");
  const list = await listIdentityVerificationsCore(getServiceClient(), ctx, {
    status:
      status && IDENTITY_STATUSES.has(status)
        ? (status as Parameters<
            typeof listIdentityVerificationsCore
          >[2]["status"])
        : undefined,
    userId: userId && /^[0-9a-f-]{36}$/i.test(userId) ? userId : undefined,
    before: before && !Number.isNaN(Date.parse(before)) ? before : undefined,
    limit: 50,
  });
  return { ctx, list };
}

export async function loadIdentityDetail(id: string) {
  const ctx = await requireAdmin();
  const detail = await getIdentityVerificationCore(getServiceClient(), ctx, id);
  return { ctx, detail };
}

export async function loadIdentitySettings() {
  const ctx = await requireAdmin();
  const settings = await getIdentitySettingsCore(getServiceClient(), ctx);
  return { ctx, settings };
}

/** Identity status (no details) for people shown on another screen. */
export async function loadIdentitySummaries(userIds: string[]) {
  const ctx = await requireAdmin();
  return identitySummariesCore(getServiceClient(), ctx, userIds).catch(
    () => new Map(),
  );
}

// ── Pay small small ─────────────────────────────────────────

const PLAN_STATUSES = new Set([
  "awaiting_payment",
  "active",
  "settling",
  "completed",
  "expired",
  "lapsed",
  "cancelled",
]);

export async function loadTicketPlanList(
  searchParams: Record<string, string | string[] | undefined>,
) {
  const ctx = await requireAdmin();
  const one = (k: string) => {
    const v = searchParams[k];
    return typeof v === "string" && v ? v : undefined;
  };
  const status = one("status");
  const refund = one("refund");
  const userId = one("user");
  const eventId = one("event");
  const before = one("before");
  const isId = (v: string | undefined) =>
    v && /^[0-9a-f-]{36}$/i.test(v) ? v : undefined;
  const list = await listTicketPlansAdminCore(getServiceClient(), ctx, {
    status:
      status && PLAN_STATUSES.has(status)
        ? (status as Parameters<typeof listTicketPlansAdminCore>[2]["status"])
        : undefined,
    refund: refund === "pending" || refund === "failed" ? refund : undefined,
    userId: isId(userId),
    eventId: isId(eventId),
    before: before && !Number.isNaN(Date.parse(before)) ? before : undefined,
    limit: 50,
  });
  return { ctx, list };
}

export async function loadTicketPlanDetail(id: string) {
  const ctx = await requireAdmin();
  const detail = await getTicketPlanAdminCore(getServiceClient(), ctx, id);
  return { ctx, detail };
}

export async function loadTicketPlanSettings() {
  const ctx = await requireAdmin();
  const settings = await getTicketPlanSettingsCore(getServiceClient(), ctx);
  return { ctx, settings };
}

/** Admin › Ticket transfers: the programme settings. */
export async function loadTicketTransferSettings() {
  const ctx = await requireAdmin();
  const settings = await getTicketTransferSettingsCore(getServiceClient(), ctx);
  return { ctx, settings };
}

/** Admin › Ticket transfers: offers, newest first, or one ticket's or person's. */
export async function loadTicketTransfers(filter: {
  userId?: string | null;
  ticket?: string | null;
}) {
  const ctx = await requireAdmin();
  const list = await listTicketTransfersAdminCore(
    getServiceClient(),
    ctx,
    filter,
  );
  return { ctx, list };
}

/** Admin › Social: one tab of the posting queue, and its settings. */
export async function loadSocialQueue(filter: {
  status: SocialPostStatus;
  channel: SocialChannel | null;
}) {
  const ctx = await requireAdmin();
  const svc = getServiceClient();
  const [queue, settings] = await Promise.all([
    listSocialQueueCore(svc, ctx, filter),
    getSocialQueueSettingsCore(svc, ctx),
  ]);
  return { ctx, queue, settings };
}

/** Admin › Showcase: one market's wall (entries, cities) and the settings. */
export async function loadShowcase(filter: { market?: string | null }) {
  const ctx = await requireAdmin();
  const svc = getServiceClient();
  const [view, settings] = await Promise.all([
    getShowcaseAdminViewCore(svc, ctx, { countryCode: filter.market ?? null }),
    getShowcaseSettingsCore(svc, ctx),
  ]);
  return { ctx, view, settings };
}

/** Admin › Teams: the programme switches and limits. */
export async function loadTeamSettings() {
  const ctx = await requireAdmin();
  const settings = await getTeamSettingsCore(getServiceClient(), ctx);
  return { ctx, settings };
}

/** Admin › Teams: teams, newest first, or the ones matching a search. */
export async function loadTeams(filter: { q?: string | null }) {
  const ctx = await requireAdmin();
  const list = await listTeamsAdminCore(getServiceClient(), ctx, filter);
  return { ctx, list };
}

/** Admin › Teams › one team: members and activity. */
export async function loadTeam(teamId: string) {
  const ctx = await requireAdmin();
  const team = await getTeamAdminCore(getServiceClient(), ctx, teamId);
  return { ctx, team };
}

// ── Admin › Shop ────────────────────────────────────────────

const SHOP_ORDER_VIEWS = new Set<ShopAdminOrderView>([
  "all",
  "open",
  "problems",
  "refunds",
]);
const SHOP_STATUSES = new Set(["open", "paused", "closed"]);
const isUuid = (v: string | undefined) =>
  v && /^[0-9a-f-]{36}$/i.test(v) ? v : undefined;

/** Admin › Shop: the counts and the last 30 days' sales per currency. */
export async function loadShopOverview() {
  const ctx = await requireAdmin();
  const overview = await getShopOverviewCore(getServiceClient(), ctx);
  return { ctx, overview };
}

/** Admin › Shop › Settings: the programme switches and limits. */
export async function loadShopSettings() {
  const ctx = await requireAdmin();
  const settings = await getShopSettingsCore(getServiceClient(), ctx);
  return { ctx, settings };
}

/** Admin › Shop › First checks: products waiting, oldest first. */
export async function loadShopReviewQueue() {
  const ctx = await requireAdmin();
  const queue = await listShopReviewQueueCore(getServiceClient(), ctx);
  return { ctx, queue };
}

/** Admin › Shop › Shops: newest first, or a search / status. */
export async function loadShops(
  searchParams: Record<string, string | string[] | undefined>,
) {
  const ctx = await requireAdmin();
  const q = typeof searchParams.q === "string" ? searchParams.q : "";
  const status =
    typeof searchParams.status === "string" &&
    SHOP_STATUSES.has(searchParams.status)
      ? (searchParams.status as "open" | "paused" | "closed")
      : null;
  const list = await listAdminShopsCore(getServiceClient(), ctx, {
    search: q.slice(0, 80) || null,
    status,
  });
  return { ctx, list, q, status };
}

/** Admin › Shop › one shop: settings, products and its latest orders. */
export async function loadShop(shopId: string) {
  const ctx = await requireAdmin();
  const svc = getServiceClient();
  const id = isUuid(shopId);
  if (!id) {
    return {
      ctx,
      shop: { status: 404, message: "That shop is gone." } as Awaited<
        ReturnType<typeof getAdminShopCore>
      >,
      orders: null,
    };
  }
  const [shop, orders] = await Promise.all([
    getAdminShopCore(svc, ctx, id),
    listAdminShopOrdersCore(svc, ctx, { shopId: id, limit: 20 }),
  ]);
  return { ctx, shop, orders };
}

/** Admin › Shop › Orders: a view, a code search, pages of 50. */
export async function loadShopOrders(
  searchParams: Record<string, string | string[] | undefined>,
) {
  const ctx = await requireAdmin();
  const one = (k: string) => {
    const v = searchParams[k];
    return typeof v === "string" && v ? v : undefined;
  };
  const viewParam = one("view") as ShopAdminOrderView | undefined;
  const view = viewParam && SHOP_ORDER_VIEWS.has(viewParam) ? viewParam : "all";
  const q = (one("q") ?? "").slice(0, 40);
  const before = one("before");
  const list = await listAdminShopOrdersCore(getServiceClient(), ctx, {
    view,
    search: q || null,
    shopId: isUuid(one("shop")) ?? null,
    before: before && !Number.isNaN(Date.parse(before)) ? before : null,
    limit: 50,
  });
  return { ctx, list, view, q };
}

/** Admin › Shop › one order: lines, money, record and staff actions. */
export async function loadShopOrder(orderId: string) {
  const ctx = await requireAdmin();
  const id = isUuid(orderId);
  const order = id
    ? await getAdminShopOrderCore(getServiceClient(), ctx, id)
    : ({ status: 404, message: "That order is gone." } as Awaited<
        ReturnType<typeof getAdminShopOrderCore>
      >);
  return { ctx, order };
}

// ── Admin › Tools ───────────────────────────────────────────

export type ToolAnnouncementView = "all" | "boosted" | "moderated";
export type ToolPurchaseListView = "all" | "paid" | "running" | "refunds";

const TOOL_ANNOUNCEMENT_VIEWS = new Set<ToolAnnouncementView>([
  "all",
  "boosted",
  "moderated",
]);
const TOOL_PURCHASE_VIEWS = new Set<ToolPurchaseListView>([
  "all",
  "paid",
  "running",
  "refunds",
]);
const TOOL_PURCHASE_KINDS = new Set(["announcement_boost", "shop_feature"]);
const isoOrNull = (v: string | undefined) =>
  v && !Number.isNaN(Date.parse(v)) ? v : null;
const oneParam =
  (searchParams: Record<string, string | string[] | undefined>) =>
  (k: string) => {
    const v = searchParams[k];
    return typeof v === "string" && v ? v : undefined;
  };

/** Admin › Tools: the counts and the last 30 days' purchases per currency. */
export async function loadToolsOverview() {
  const ctx = await requireAdmin();
  const overview = await getToolsAdminOverviewCore(getServiceClient(), ctx);
  return { ctx, overview };
}

/** Admin › Tools › Settings: the four programmes and their kill switches. */
export async function loadToolSettings() {
  const ctx = await requireAdmin();
  const settings = await getToolSettingsAdminCore(getServiceClient(), ctx);
  return { ctx, settings };
}

/** Admin › Tools › Prices: every tier, per market, kind and length. */
export async function loadToolTiers() {
  const ctx = await requireAdmin();
  const tiers = await listToolTiersAdminCore(getServiceClient(), ctx);
  return { ctx, tiers };
}

/** Admin › Tools › Updates: a view, newest first, pages of 50. */
export async function loadToolAnnouncements(
  searchParams: Record<string, string | string[] | undefined>,
) {
  const ctx = await requireAdmin();
  const one = oneParam(searchParams);
  const viewParam = one("view") as ToolAnnouncementView | undefined;
  const view =
    viewParam && TOOL_ANNOUNCEMENT_VIEWS.has(viewParam) ? viewParam : "all";
  const list = await listAnnouncementsAdminCore(getServiceClient(), ctx, {
    view,
    before: isoOrNull(one("before")),
    limit: 50,
  });
  return { ctx, list, view };
}

/**
 * Admin › Tools › Purchases: a view, newest first, pages of 50; or one
 * purchase with ?id= (the link Finance › Payment attempts gives).
 */
export async function loadToolPurchases(
  searchParams: Record<string, string | string[] | undefined>,
) {
  const ctx = await requireAdmin();
  const one = oneParam(searchParams);
  const rawId = one("id");
  const id = isUuid(rawId) ?? null;
  const viewParam = one("view") as ToolPurchaseListView | undefined;
  const view =
    viewParam && TOOL_PURCHASE_VIEWS.has(viewParam) ? viewParam : "all";
  const kindParam = one("kind");
  const kind =
    kindParam && TOOL_PURCHASE_KINDS.has(kindParam)
      ? (kindParam as "announcement_boost" | "shop_feature")
      : null;
  if (rawId && !id) {
    return {
      ctx,
      id: rawId,
      view,
      kind,
      list: { status: 404, message: "That purchase is gone." } as Awaited<
        ReturnType<typeof listToolPurchasesAdminCore>
      >,
    };
  }
  const list = await listToolPurchasesAdminCore(
    getServiceClient(),
    ctx,
    id
      ? { id, limit: 1 }
      : { view, kind, before: isoOrNull(one("before")), limit: 50 },
  );
  return { ctx, id, view, kind, list };
}
