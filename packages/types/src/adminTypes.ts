// Shared type vocabulary for the Abonten Admin Console (apps/admin) and the
// user-facing reporting flow (apps/web + apps/mobile). One definition per
// concept — never a Web*/Mobile*/Admin* fork of the same backend state.
//
// Keep the string unions in lock-step with:
//   - supabase/migrations/20260907090*  (CHECK constraints + seed data)
//   - packages/core/src/adminPermissions.ts  (the role->permission matrix)

import type {
  OrganizerType,
  VerificationStatus,
  VerificationSubjectType,
} from "./verificationType";

// ─────────────────────────────────────────────────────────────
// RBAC
// ─────────────────────────────────────────────────────────────

export type AdminRoleKey =
  | "super_admin"
  | "operations"
  | "moderator"
  | "finance_admin"
  | "support_admin"
  | "analyst"
  | "field_ops_manager";

export type AdminPermissionKey =
  | "dashboard.view"
  | "reports.view"
  | "reports.assign"
  | "reports.update_status"
  | "reports.request_info"
  | "reports.escalate"
  | "reports.note"
  | "reports.mark_false"
  | "reports.resolve"
  | "moderation.hide"
  | "moderation.remove"
  | "moderation.restore"
  | "moderation.restrict"
  | "users.view"
  | "users.view_pii"
  | "users.suspend"
  | "users.ban"
  | "users.restore"
  | "organizers.view"
  | "events.view"
  | "places.view"
  | "tickets.view"
  | "transactions.view"
  | "finance.view"
  | "finance.refund"
  | "finance.payout"
  | "finance.adjust"
  | "claims.view"
  | "claims.review"
  | "verification.view"
  | "verification.evidence"
  | "verification.review"
  | "verification.revoke"
  | "reviews.view"
  | "notifications.view"
  | "notifications.send"
  | "notifications.broadcast"
  | "monitoring.view"
  | "monitoring.manage"
  | "incidents.manage"
  | "analytics.view"
  | "audit.view"
  | "settings.view"
  | "settings.manage"
  | "markets.view"
  | "markets.manage"
  | "markets.activate"
  | "admins.manage"
  | "support.view"
  | "support.respond"
  | "rewards.view"
  | "rewards.review"
  | "rewards.freeze"
  | "rewards.goodwill"
  | "rewards.configure"
  | "rewards.withdrawals"
  | "fieldops.view"
  | "fieldops.manage"
  | "fieldops.rules"
  | "fieldops.verify"
  | "fieldops.commissions.approve"
  | "fieldops.commissions.pay"
  | "discovery.view"
  | "discovery.configure"
  | "weekly.view"
  | "weekly.edit"
  | "weekly.publish"
  | "weekly.configure"
  | "spotlight.view"
  | "spotlight.campaigns.review"
  | "spotlight.configure"
  | "safety.view"
  | "safety.configure"
  | "identity.view"
  | "identity.view_pii"
  | "identity.review"
  | "identity.revoke"
  | "identity.configure"
  | "plans.view"
  | "plans.manage"
  | "plans.configure"
  | "transfers.view"
  | "transfers.configure"
  | "teams.view"
  | "teams.configure"
  | "teams.manage"
  | "social.view"
  | "social.manage"
  | "showcase.view"
  | "showcase.edit"
  | "shop.view"
  | "shop.review"
  | "shop.manage"
  | "tools.view"
  | "tools.manage";

export type AdminUserStatus = "active" | "disabled";

/** Resolved once per request by resolveAdminContext(); the authorization boundary. */
export type AdminContext = {
  userId: string;
  email: string | null;
  roles: AdminRoleKey[];
  permissions: AdminPermissionKey[];
  /** epoch ms of the most recent step-up re-auth, if any */
  reauthenticatedAt: number | null;
};

// ─────────────────────────────────────────────────────────────
// Reports
// ─────────────────────────────────────────────────────────────

export type ReportTargetType =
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

export type ReportCategory =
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

export type ReportStatus =
  | "new"
  | "under_review"
  | "awaiting_info"
  | "escalated"
  | "resolved"
  | "dismissed"
  | "false_report";

export type ReportPriority = "low" | "normal" | "high" | "urgent";

export type ReportSource = "web" | "mobile";

export const REPORT_OPEN_STATUSES: ReportStatus[] = [
  "new",
  "under_review",
  "awaiting_info",
  "escalated",
];

export const REPORT_TERMINAL_STATUSES: ReportStatus[] = [
  "resolved",
  "dismissed",
  "false_report",
];

/** Categories that should seed a higher default priority. */
export const HIGH_PRIORITY_CATEGORIES: ReportCategory[] = [
  "fraud_scam",
  "safety",
  "harassment",
  "impersonation",
];

/** Which categories make sense for which target — the reporting UI reads this. */
export const REPORTABLE_CATEGORIES: Record<ReportTargetType, ReportCategory[]> =
  {
    event: [
      "fraud_scam",
      "fake_listing",
      "misleading",
      "inappropriate",
      "safety",
      "spam",
      "copyright",
      "other",
    ],
    place: [
      "fake_listing",
      "misleading",
      "inappropriate",
      "safety",
      "spam",
      "copyright",
      "other",
    ],
    event_review: [
      "spam",
      "harassment",
      "inappropriate",
      "misleading",
      "other",
    ],
    place_review: [
      "spam",
      "harassment",
      "inappropriate",
      "misleading",
      "other",
    ],
    user_review: ["spam", "harassment", "inappropriate", "misleading", "other"],
    user: [
      "harassment",
      "impersonation",
      "spam",
      "inappropriate",
      "fraud_scam",
      "other",
    ],
    organizer: [
      "fraud_scam",
      "impersonation",
      "misleading",
      "inappropriate",
      "spam",
      "other",
    ],
    spotlight: [
      "spam",
      "fraud_scam",
      "misleading",
      "inappropriate",
      "harassment",
      "safety",
      "copyright",
      "impersonation",
      "fake_listing",
      "other",
    ],
    story: [
      "spam",
      "fraud_scam",
      "misleading",
      "inappropriate",
      "harassment",
      "safety",
      "copyright",
      "impersonation",
      "fake_listing",
      "other",
    ],
    content_comment: [
      "spam",
      "harassment",
      "inappropriate",
      "misleading",
      "other",
    ],
    shop: [
      "fraud_scam",
      "fake_listing",
      "misleading",
      "inappropriate",
      "impersonation",
      "spam",
      "other",
    ],
    shop_product: [
      "fraud_scam",
      "fake_listing",
      "misleading",
      "inappropriate",
      "safety",
      "copyright",
      "spam",
      "other",
    ],
    announcement: [
      "spam",
      "misleading",
      "fraud_scam",
      "inappropriate",
      "harassment",
      "other",
    ],
    highlight: [
      "inappropriate",
      "harassment",
      "spam",
      "copyright",
      "safety",
      "other",
    ],
    message: [
      "harassment",
      "spam",
      "fraud_scam",
      "inappropriate",
      "safety",
      "other",
    ],
    conversation: [
      "harassment",
      "spam",
      "fraud_scam",
      "inappropriate",
      "safety",
      "other",
    ],
  };

export const REPORT_CATEGORY_LABEL: Record<ReportCategory, string> = {
  spam: "Spam",
  fraud_scam: "Fraud or scam",
  misleading: "Misleading information",
  harassment: "Harassment",
  inappropriate: "Inappropriate content",
  fake_listing: "Fake event / place",
  safety: "Safety concern",
  copyright: "Copyright issue",
  impersonation: "Impersonation",
  other: "Other",
};

export const REPORT_TARGET_LABEL: Record<ReportTargetType, string> = {
  event: "event",
  place: "place",
  event_review: "review",
  place_review: "review",
  user_review: "review",
  user: "profile",
  organizer: "organizer",
  highlight: "highlight",
  message: "message",
  conversation: "conversation",
  spotlight: "Spotlight",
  story: "Story",
  content_comment: "comment",
  shop: "shop",
  shop_product: "shop item",
  announcement: "update",
};

export type ReportAttachmentInput = {
  storagePath: string;
  fileName: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
};

export type ReportListItem = {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  category: ReportCategory;
  status: ReportStatus;
  priority: ReportPriority;
  source: ReportSource;
  assignedTo: string | null;
  assignedToName: string | null;
  createdAt: string;
  updatedAt: string;
  /** total reports sharing this target (for the grouped queue view) */
  targetReportCount: number;
};

export type ReportGroupItem = {
  dedupeKey: string;
  targetType: ReportTargetType;
  targetId: string;
  reportCount: number;
  openCount: number;
  highestPriority: ReportPriority;
  latestCreatedAt: string;
  categories: ReportCategory[];
};

export type ReportTimelineEntry = {
  id: string;
  kind:
    | "created"
    | "assigned"
    | "status_changed"
    | "note_added"
    | "info_requested"
    | "escalated"
    | "action_taken"
    | "resolved"
    | "reopened";
  actorId: string | null;
  actorName: string | null;
  data: Record<string, unknown> | null;
  createdAt: string;
};

export type AdminNoteEntry = {
  id: string;
  authorId: string | null;
  authorName: string | null;
  body: string;
  createdAt: string;
};

export type ReportAttachmentView = {
  id: string;
  fileName: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  /** short-lived signed URL, minted server-side for staff only */
  url: string | null;
};

export type ReportReporterView = {
  id: string | null;
  username: string | null;
  fullName: string | null;
  /** only populated for callers holding users.view_pii */
  email: string | null;
  priorReportsByReporter: number;
};

export type ReportDetail = {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  category: ReportCategory;
  details: string | null;
  status: ReportStatus;
  priority: ReportPriority;
  source: ReportSource;
  assignedTo: string | null;
  assignedToName: string | null;
  resolution: string | null;
  resolutionAction: string | null;
  resolvedBy: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  reporter: ReportReporterView;
  targetSnapshot: Record<string, unknown> | null;
  priorReportsOnTarget: number;
  timeline: ReportTimelineEntry[];
  notes: AdminNoteEntry[];
  attachments: ReportAttachmentView[];
};

// ─────────────────────────────────────────────────────────────
// Moderation
// ─────────────────────────────────────────────────────────────

export type ModerationState = "visible" | "restricted" | "hidden" | "removed";

export type ModerationActionKind =
  | "hide"
  | "unhide"
  | "remove"
  | "restore"
  | "restrict"
  | "unrestrict";

/** target types apply_moderation_action can actually flip (excludes user/organizer). */
export type ModeratableTargetType =
  | "event"
  | "place"
  | "event_review"
  | "place_review"
  | "user_review"
  | "highlight"
  | "spotlight"
  | "story"
  | "content_comment";

/**
 * Also moderatable, but only from a report (never browsed in the Content
 * module — a moderator doesn't page through every private conversation).
 * apply_moderation_action flips message.moderation_state /
 * conversation.moderation_state; the messaging read paths drop hidden /
 * removed rows from participants.
 */
export type ReportModeratableTargetType =
  | ModeratableTargetType
  | "message"
  | "conversation"
  | "shop"
  | "shop_product"
  | "announcement";

// ─────────────────────────────────────────────────────────────
// Users
// ─────────────────────────────────────────────────────────────

// "Deleted" is the anonymised shell left behind by account deletion
// (status_id 4); it cannot sign in and admin status actions do not apply.
export type UserAccountStatus = "Active" | "Suspended" | "Banned" | "Deleted";

export type AdminUserListItem = {
  id: string;
  username: string | null;
  fullName: string | null;
  email: string | null; // null unless users.view_pii
  status: UserAccountStatus;
  isAdmin: boolean;
  createdAt: string | null;
  eventCount: number;
  reportsAgainstCount: number;
};

export type AdminUserDetail = {
  id: string;
  username: string | null;
  fullName: string | null;
  bio: string | null;
  website: string | null;
  avatarPublicId: string | null;
  status: UserAccountStatus;
  isAdmin: boolean;
  email: string | null; // null unless users.view_pii
  phone: string | null; // null unless users.view_pii
  createdAt: string | null;
  lastSignInAt: string | null;
  stats: {
    eventsOrganized: number;
    ticketsPurchased: number;
    reviewsWritten: number;
    reportsFiled: number;
    reportsAgainst: number;
    claimsFiled: number;
  };
  recentReportsAgainst: ReportListItem[];
};

// ─────────────────────────────────────────────────────────────
// Audit log
// ─────────────────────────────────────────────────────────────

export type AuditLogEntry = {
  id: string;
  actorId: string | null;
  actorName: string | null;
  actorRoles: string[];
  action: string;
  targetType: string | null;
  targetId: string | null;
  summary: string | null;
  reason: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  requestMeta: Record<string, unknown> | null;
  createdAt: string;
};

// ─────────────────────────────────────────────────────────────
// Monitoring / observability
// ─────────────────────────────────────────────────────────────

export type ObservedPlatform = "web" | "mobile" | "api";

export type ErrorGroupStatus = "open" | "acknowledged" | "resolved" | "ignored";

export type ErrorGroup = {
  fingerprint: string;
  title: string;
  errorType: string | null;
  sampleMessage: string | null;
  firstSeen: string;
  lastSeen: string;
  eventCount: number;
  platforms: ObservedPlatform[];
  lastRoute: string | null;
  lastAppVersion: string | null;
  status: ErrorGroupStatus;
  assignedTo: string | null;
};

export type ErrorEventSample = {
  id: string;
  message: string | null;
  stack: string | null;
  platform: ObservedPlatform;
  route: string | null;
  appVersion: string | null;
  severity: "info" | "warning" | "error" | "fatal";
  context: Record<string, unknown> | null;
  occurredAt: string;
};

// Every health check this project runs. Exported as a value, not only a
// union, because the Monitoring snapshot reads the latest result for each
// key by name — one indexed lookup per key instead of sorting the whole
// health_check_result table (see getHealthSnapshotCore).
export const HEALTH_CHECK_KEYS = [
  "db",
  "auth",
  "storage",
  // Payment providers: one key per adapter, covering every market account.
  "paystack",
  "stripe",
  "resend",
  "hubtel",
  // Text-message codes actually going out: down when every send attempted
  // in the last 30 minutes was refused by the provider (e.g. an unpaid
  // Hubtel account, which the reachability probe above cannot see).
  "otp",
  "push",
  "cloudinary",
  // Abonten Rewards engine: outbox lag, settlement backlog, dead letters.
  "rewards",
  // Field Ops: eligibility-sweep lag and failures, overdue holding periods,
  // successful onboardings with no commission behind them.
  "fieldops",
  // Abonten Weekly: scheduled editions running late, or no Ghana-wide
  // edition published by Monday 09:00 Accra while the programme is on.
  "weekly",
  // pg_cron: a scheduled job whose latest run failed, or a run stuck in
  // "running" for over 30 minutes (cron_health()).
  "cron",
  // synthetic: written by the pg_cron job itself from the HTTP status it
  // gets back calling /api/observability/health, so a rejected/unreachable
  // endpoint is visible instead of the dashboard just looking empty.
  "self",
] as const;

export type HealthCheckKey = (typeof HEALTH_CHECK_KEYS)[number];

export type HealthCheckSnapshot = {
  key: HealthCheckKey;
  ok: boolean;
  latencyMs: number | null;
  detail: Record<string, unknown> | null;
  checkedAt: string | null;
};

export type MetricsOverviewPoint = {
  bucket: string;
  platform: ObservedPlatform;
  total: number;
  okCount: number;
  errCount: number;
  p50Ms: number | null;
  p95Ms: number | null;
};

export type IncidentStatus =
  | "investigating"
  | "identified"
  | "monitoring"
  | "resolved";

export type Incident = {
  id: string;
  title: string;
  status: IncidentStatus;
  severity: "low" | "medium" | "high" | "critical";
  component: string | null;
  summary: string | null;
  startedAt: string;
  resolvedAt: string | null;
  createdBy: string | null;
  updatedAt: string;
};

import type { AdminOrganizerBalance } from "./adminMetrics";

// ─────────────────────────────────────────────────────────────
// Dashboard
// ─────────────────────────────────────────────────────────────

export type DashboardRange =
  | "today"
  | "yesterday"
  | "7d"
  | "30d"
  | "90d"
  | "custom";

/**
 * The console's period control. Replaces DashboardRange as surfaces move to
 * `@abonten/core/admin/adminDateRange`, which resolves each key to a
 * calendar-aligned window plus the equivalent previous one.
 */
export type AdminRangeKey = "today" | "7d" | "30d" | "90d" | "ytd" | "custom";

/** How a time series is bucketed for a given range. */
export type AdminBucket = "hour" | "day" | "week";

export type DashboardKpis = {
  /** Accounts with status Active (excludes suspended, banned, deleted). */
  totalUsers: number;
  /** Every user_info row regardless of status. */
  allAccounts: number;
  /** Accounts created in the range, any status. */
  newUsers: number;
  /** Distinct organizers of at least one non-draft event. */
  organizers: number;
  /** Every event row (all statuses). */
  events: number;
  /** Events with status published. */
  eventsPublished: number;
  places: number;
  /** Paid tickets issued in the range, excluding cancelled ones. */
  ticketsSold: number;
  /** Free registrations issued in the range, excluding cancelled ones. */
  freeRegistrations: number;
  /** Σ ticket_revenue of `fee` entries in the range — before refunds. */
  grossTicketSales: number;
  /** Σ service_fee of `fee` entries in the range (retained on refund). */
  platformFeeRevenue: number;
  /** Cash sent back in the range: −Σ ticket_revenue of refund adjustments. */
  refunds: number;
  /** Number of refund adjustments written in the range. */
  refundsCount: number;
  currency: string;
};

export type NeedsAttention = {
  openReports: number;
  urgentReports: number;
  reportsUnassigned: number;
  pendingClaims: number;
  pendingVerifications: number;
  openErrorGroups: number;
  failingHealthChecks: number;
  stuckPayments: number;
  pendingRefunds: number;
  pendingPayouts: number;
};

export type DashboardSnapshot = {
  range: DashboardRange;
  from: string;
  to: string;
  kpis: DashboardKpis;
  health: HealthCheckSnapshot[];
  needsAttention: NeedsAttention;
};

// ─────────────────────────────────────────────────────────────
// Phase 2 — Claims, Content moderation browse, Catalog (events /
// places / organizers) read modules
// ─────────────────────────────────────────────────────────────

export type ClaimStatus = "pending" | "approved" | "rejected";

/**
 * Where a waiting claim stands, worked out when it is read
 * (public.place_claim_situation): the claimant already runs the place
 * (owner / team_member), nobody is behind it (owner_deleted /
 * listed_by_abonten), or someone else runs it (dispute). Null for a
 * decided claim.
 */
export type ClaimSituation =
  | "owner"
  | "team_member"
  | "owner_deleted"
  | "listed_by_abonten"
  | "dispute";

export type ClaimListItem = {
  id: string;
  status: ClaimStatus;
  situation: ClaimSituation | null;
  /**
   * Approving it takes the place from an account that runs it: someone
   * else's (dispute), or the team the claimant is in (team_member).
   */
  isDispute: boolean;
  placeId: string;
  placeName: string | null;
  placeSlug: string | null;
  claimantId: string;
  claimantName: string | null;
  documentCount: number;
  contactEmail: string | null; // only for users.view_pii
  contactPhone: string | null; // only for users.view_pii
  createdAt: string;
  reviewedAt: string | null;
};

export type ClaimCurrentOwner = {
  id: string;
  name: string | null;
  username: string | null;
  kind: "person" | "team";
  /** user_status id: 1 active, 2 suspended, 3 banned, 4 deleted. */
  statusId: number | null;
  /** A team's state ("active", "frozen", "closed"); null for a person. */
  teamStatus: string | null;
  /** A team's active Owners. */
  teamOwners: { id: string; name: string | null; username: string | null }[];
  /** When this account got the place, as far as the records show. */
  since: string | null;
  /**
   * How it got it: an approved claim, the team being made from the
   * person who held it, or listing it.
   */
  sinceBasis: "claim_approved" | "team_created" | "listed";
};

export type ClaimDocumentView = {
  id: string;
  fileName: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  /** short-lived signed URL, minted server-side */
  url: string | null;
};

export type ClaimDetail = {
  id: string;
  status: ClaimStatus;
  note: string | null;
  contactEmail: string | null; // only for users.view_pii
  contactPhone: string | null; // only for users.view_pii
  createdAt: string;
  reviewedBy: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  place: {
    id: string;
    name: string | null;
    slug: string | null;
    status: string | null;
    currentOwnerId: string | null;
    claimed: boolean;
    verified: boolean;
  };
  situation: ClaimSituation | null;
  isDispute: boolean;
  /**
   * Who runs the place now, for a waiting claim: the account, its team's
   * Owners when it is a team, and since when it has had the place.
   */
  currentOwner: ClaimCurrentOwner | null;
  claimant: {
    id: string;
    username: string | null;
    fullName: string | null;
    email: string | null; // only for users.view_pii
  };
  documents: ClaimDocumentView[];
  notes: AdminNoteEntry[];
};

// ─────────────────────────────────────────────────────────────
// Trust & Verification (PROJECT.md §30)
// ─────────────────────────────────────────────────────────────

export type VerificationListItem = {
  id: string;
  subjectType: VerificationSubjectType;
  subjectId: string;
  subjectName: string | null;
  /** Place slug, so the list can deep-link to the public page. */
  subjectSlug: string | null;
  status: VerificationStatus;
  organizerType: OrganizerType | null;
  requesterId: string;
  requesterName: string | null;
  evidenceCount: number;
  source: string;
  createdAt: string;
  submittedAt: string | null;
  reviewedAt: string | null;
};

/** One evidence row as a reviewer sees it. `url` is null without verification.evidence. */
export type VerificationEvidenceView = {
  id: string;
  evidenceType: string;
  evidenceTypeLabel: string | null;
  fileName: string | null;
  mimeType: string;
  sizeBytes: number;
  status: string;
  createdAt: string;
  /** Short-lived signed URL, minted server-side. */
  url: string | null;
};

export type VerificationTimelineEntry = {
  id: number;
  eventType: string;
  actorKind: string;
  actorId: string | null;
  actorName: string | null;
  fromStatus: string | null;
  toStatus: string | null;
  reason: string | null;
  meta: Record<string, unknown> | null;
  createdAt: string;
};

export type VerificationCaseDetail = {
  id: string;
  subjectType: VerificationSubjectType;
  status: VerificationStatus;
  organizerType: OrganizerType | null;
  legalName: string | null;
  applicantNote: string | null;
  contactEmail: string | null; // only for users.view_pii
  contactPhone: string | null; // only for users.view_pii
  decisionReason: string | null;
  source: string;
  claimRequestId: string | null;
  createdAt: string;
  submittedAt: string | null;
  reviewedBy: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  revokedByName: string | null;
  revokedAt: string | null;
  subject: {
    id: string;
    name: string | null;
    slug: string | null;
    /** place.status, or the organizer's account status. */
    status: string | null;
    moderationState: string | null;
    /** Current place owner; for an organizer case, the organizer. */
    currentOwnerId: string | null;
    verified: boolean;
    /** True when the subject changed hands since the request was filed. */
    ownerChangedSinceSubmission: boolean;
    /** Open reports filed against this subject — reviewer context. */
    openReportCount: number;
  };
  requester: {
    id: string;
    username: string | null;
    fullName: string | null;
    email: string | null; // only for users.view_pii
    accountStatus: string | null;
    /** The applicant is a team account (the business check, stage 5). */
    isTeam: boolean;
  };
  /**
   * For a team's request: the member who asked (an Owner when they did).
   * The email is theirs, only for users.view_pii (a team has none).
   */
  requestedBy: {
    id: string;
    username: string | null;
    fullName: string | null;
    email: string | null;
  } | null;
  evidence: VerificationEvidenceView[];
  /** Whether this reviewer may open the documents. */
  canOpenEvidence: boolean;
  timeline: VerificationTimelineEntry[];
  notes: AdminNoteEntry[];
  /** Earlier cases for the same subject, newest first. */
  priorCases: VerificationListItem[];
};

export type VerificationOverviewCounts = {
  pendingPlaces: number;
  pendingOrganizers: number;
  needsInfo: number;
  approvedPlaces: number;
  approvedOrganizers: number;
};

export type ModeratableContentItem = {
  targetType: ModeratableTargetType;
  id: string;
  /** best-effort human label (title / name / comment snippet) */
  label: string;
  ownerId: string | null;
  ownerName: string | null;
  moderationState: ModerationState | null;
  moderatedAt: string | null;
  status: string | null;
  reportCount: number;
  createdAt: string;
};

export type EventAdminListItem = {
  id: string;
  title: string;
  eventCode: string | null;
  status: string;
  moderationState: ModerationState | null;
  organizerId: string;
  organizerName: string | null;
  startsAt: string | null;
  featured: boolean;
  reportCount: number;
  createdAt: string;
};

/** Times a listing's page was opened (website and app); null when the
 *  count could not be read. The listing owner's own views are not recorded. */
export type ListingPageViews = {
  total: number;
  /** Of which in the app (iPhone or Android). */
  app: number;
  last7Days: number;
} | null;

export type EventAdminDetail = EventAdminListItem & {
  description: string | null;
  category: string | null;
  address: Record<string, unknown> | string | null;
  capacity: number | null;
  placeId: string | null;
  ticketsSold: number;
  grossSales: number;
  currency: string;
  /** The listing's market, fixed at creation. */
  countryCode: string | null;
  /** IANA zone the event's times are read in. */
  timezone: string | null;
  avgRating: number;
  reviewCount: number;
  pageViews: ListingPageViews;
  moderationReason: string | null;
  recentReports: ReportListItem[];
  notes: AdminNoteEntry[];
  /** Photos besides the flyer, whatever their state (docs/architecture/event-photos.md). */
  photos: EventPhotoAdminItem[];
};

/** One event photo as staff see it in Admin › Events. */
export type EventPhotoAdminItem = {
  id: string;
  publicId: string;
  version: string;
  /** "event" | "past_edition". */
  kind: string;
  position: number;
  moderationState: "visible" | "hidden" | "removed";
  moderationReason: string | null;
  addedBy: string | null;
  createdAt: string;
};

export type PlaceAdminListItem = {
  id: string;
  name: string;
  slug: string | null;
  status: string;
  moderationState: ModerationState | null;
  ownerId: string | null;
  ownerName: string | null;
  claimed: boolean;
  verified: boolean;
  reportCount: number;
  createdAt: string;
};

export type PlaceAdminDetail = PlaceAdminListItem & {
  description: string | null;
  address: Record<string, unknown> | string | null;
  categoryId: number | null;
  avgRating: number;
  reviewCount: number;
  upcomingEventCount: number;
  pageViews: ListingPageViews;
  moderationReason: string | null;
  pendingClaimCount: number;
  recentReports: ReportListItem[];
  notes: AdminNoteEntry[];
};

export type OrganizerListItem = {
  id: string;
  username: string | null;
  fullName: string | null;
  accountStatus: UserAccountStatus;
  eventCount: number;
  placeCount: number;
  ticketsSold: number;
  reportsAgainst: number;
  createdAt: string | null;
};

export type OrganizerDetail = {
  id: string;
  username: string | null;
  fullName: string | null;
  bio: string | null;
  accountStatus: UserAccountStatus;
  isAdmin: boolean;
  email: string | null; // only for users.view_pii
  createdAt: string | null;
  stats: {
    events: number;
    places: number;
    ticketsSold: number;
    /** Sales in `currency`, the organizer's busiest currency. */
    grossSales: number;
    currency: string;
    /** Sales in any other currency, never added into grossSales. */
    otherSales: { currency: string; grossSales: number }[];
    avgOrganizerRating: number;
    organizerRatingCount: number;
    reportsAgainst: number;
    hiddenOrRemovedContent: number;
  };
  recentEvents: EventAdminListItem[];
  places: PlaceAdminListItem[];
  recentReportsAgainst: ReportListItem[];
  notes: AdminNoteEntry[];
};

// ─────────────────────────────────────────────────────────────
// Phase 3 — Finance ops centre (READ-ONLY). Admin-initiated
// refunds / payouts are a later phase; these views only report.
// ─────────────────────────────────────────────────────────────

export type TransactionStatus = string; // successful | refund_pending | refunded | …

export type FinanceOverview = {
  range: DashboardRange;
  from: string;
  to: string;
  currency: string;
  activeFeeRate: number | null;
  // customer side
  // customer side — `fee` entries only, in range (before refunds)
  totalCustomerPayments: number;
  ticketRevenue: number;
  serviceFeeRevenue: number;
  processingCost: number;
  netPlatformRevenue: number;
  /** `fee` entries in range; net/processing sums cover only the known-cost ones. */
  feeEntries: number;
  feeEntriesWithKnownCost: number;
  transactionsSuccessful: number;
  // refunds — pending is "right now", completed is in range
  refundsPending: number;
  /** Ticket revenue still refundable on the pending requests. */
  refundsPendingAmount: number;
  refundsCompleted: number;
  /** Cash actually sent back (ticket revenue only; the fee is retained). */
  refundsCompletedAmount: number;
  // organizer side — all time, right now
  /** Ticket sales before refunds (earning + promoter commission entries). */
  organizerEarningsBooked: number;
  /**
   * Refunds taken off the organizer. The deduction is the `refund_hold` row
   * written when a refund is requested; it is reversed only if the refund
   * FAILS (`refund_release`), so a confirmed refund stays deducted here.
   */
  organizerEarningsHeld: number;
  organizerEarningsPaidOut: number;
  /** booked − held − paid out. Can be negative after post-payout refunds. */
  organizerEarningsOutstanding: number;
  payoutsPending: number;
  payoutsPendingAmount: number;
};

export type TransactionListItem = {
  id: string;
  status: TransactionStatus;
  amount: number;
  currency: string;
  reason: string | null;
  payerName: string | null;
  payerEmail: string | null; // null unless users.view_pii
  providerReference: string | null;
  paymentMethod: string | null;
  createdAt: string;
  refundRequestedAt: string | null;
};

/** Admin › Finance › Payment attempts filter tabs. */
export type PaymentAttemptStatusGroup =
  | "open"
  | "failed"
  | "cancelled"
  | "finishing"
  | "succeeded";

/** One try at paying, including those that never became a transaction. */
export type PaymentAttemptListItem = {
  id: string;
  status: string;
  provider: string | null;
  providerReference: string | null;
  amount: number;
  currency: string;
  /** The provider's or Abonten's reason, for a failed attempt. */
  failureReason: string | null;
  /** "card" | "mobile_money" | … when recorded. */
  method: string | null;
  /** "direct" | "popup" | "redirect" when recorded. */
  mode: string | null;
  purpose:
    | "tickets"
    | "ticket_plan"
    | "event_promotion"
    | "place_promotion"
    | "spotlight_promotion"
    | "shop_order"
    | "tool_purchase"
    | "other";
  /** The event's title, for tickets; the order code and shop, for a shop order. */
  orderTitle: string | null;
  /** Where the console shows what was bought (a shop order, a tool purchase). */
  orderHref: string | null;
  ticketCount: number | null;
  buyerId: string;
  buyerUsername: string | null;
  buyerName: string | null;
  /** Set once it became a payment (Transactions has the full trace). */
  transactionId: string | null;
  /** A failed / cancelled try whose order was paid by another try. */
  paidOnAnotherTry: boolean;
  /**
   * Money the provider took for this try after it closed, refunded in full
   * (payment_orphan_capture.status: detected / refund_requested / refunded
   * / refund_failed / resolved). Null when none.
   */
  lateCaptureStatus: string | null;
  createdAt: string;
  updatedAt: string | null;
};

export type PaymentAttemptView = {
  id: string;
  status: string;
  provider: string | null;
  providerReference: string | null;
  amount: number;
  currency: string;
  failureReason: string | null;
  paidAt: string | null;
  verifiedAt: string | null;
  createdAt: string;
};

export type LedgerEntryView = {
  id: string;
  entryType: string;
  amount: number;
  grossAmount: number | null;
  feeAmount: number | null;
  currency: string;
  organizerId: string | null;
  organizerName: string | null;
  eventId: string | null;
  payoutId: string | null;
  createdAt: string;
};

export type FeeEntryView = {
  id: string;
  entryType: string;
  ticketRevenue: number | null;
  serviceFee: number | null;
  totalCustomerPayment: number | null;
  processingCost: number | null;
  netRevenue: number | null;
  feeRate: number | null;
  currency: string;
  createdAt: string;
};

export type TransactionDetail = {
  id: string;
  status: TransactionStatus;
  /** Cash collected (Paystack). */
  amount: number;
  /** Abonten Credit that paid for part or all of the order. */
  creditAmount: number;
  /** Credit given back as credit by a refund. */
  creditRefundedAmount: number;
  currency: string;
  reason: string | null;
  payerName: string | null;
  payerEmail: string | null; // null unless users.view_pii
  payerPhone: string | null; // null unless users.view_pii
  userId: string | null;
  providerReference: string | null;
  paymentMethod: string | null;
  gatewayResponse: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  refundRequestedAt: string | null;
  refundableAmount: number;
  attempts: PaymentAttemptView[];
  ledgerEntries: LedgerEntryView[];
  feeEntries: FeeEntryView[];
  ticketsIssued: number;
  /** Refunds of part or all of a cash payment, one per request
   *  (transaction_refund); empty for a payment refunded as a whole. */
  refundParts: {
    id: string;
    amount: number;
    currency: string;
    status: string;
    /** The last tickets of the payment: it moved to refund_pending. */
    completesPayment: boolean;
    providerRefundId: string | null;
    failureDetail: string | null;
    ticketCount: number;
    createdAt: string;
    processedAt: string | null;
    failedAt: string | null;
  }[];
  checkouts: {
    id: string;
    kind: "ticket" | "other";
    eventId: string | null;
    quantity: number | null;
    totalPrice: number | null;
    discount: number | null;
    promoCode: string | null;
    status: string | null;
    createdAt: string;
  }[];
  /** A Shop order or a boost / featured shop is refunded from its own
   *  page (shop_order_admin_refund, the tool purchase refund), never by the
   *  ticket refund on this page: where to go instead, or null. */
  ownRefund:
    | { kind: "shop_order"; id: string; code: string }
    | { kind: "tool_purchase"; id: string }
    | null;
};

export type RefundListItem = {
  transactionId: string;
  status: TransactionStatus;
  amount: number;
  currency: string;
  payerName: string | null;
  providerReference: string | null;
  refundRequestedAt: string | null;
  refundableAmount: number;
  createdAt: string;
};

/** One refund of part or all of a cash payment (transaction_refund). */
export type RefundPartListItem = {
  id: string;
  transactionId: string;
  amount: number;
  currency: string;
  /** preparing | requested | processed | failed */
  status: string;
  completesPayment: boolean;
  ticketCount: number;
  payerName: string | null;
  providerReference: string | null;
  failureDetail: string | null;
  createdAt: string;
};

export type PayoutStatus = string;

export type PayoutListItem = {
  id: string;
  organizerId: string;
  organizerName: string | null;
  amount: number;
  currency: string;
  status: PayoutStatus;
  reference: string | null;
  failureReason: string | null;
  accountLabel: string | null;
  requestedAt: string | null;
  processedAt: string | null;
  createdAt: string;
  /**
   * 'required': held because a large share of an event's sales was paid
   * with Abonten Credit; it can't be completed until someone clears it.
   */
  reviewStatus: "none" | "required" | "cleared";
  reviewEvents: PayoutReviewEvent[];
};

/**
 * The full destination of one payout, for the admin sending it by hand.
 * Only ever returned by revealPayoutDestinationCore (finance.payout +
 * users.view_pii + step-up + a reason, audited); never listed or cached.
 */
export type PayoutDestination = {
  payoutId: string;
  reference: string | null;
  amount: number;
  currency: string;
  status: string;
  accountType: string | null;
  provider: string | null;
  holderName: string | null;
  /** As stored: a mobile money number in international form, or a bank account number. */
  accountNumber: string;
  /** A mobile money number the way it is dialled at home ("024 123 4567"). */
  localNumber: string | null;
};

export type PayoutReviewEvent = {
  eventId: string;
  title: string;
  revenue: number;
  creditRevenue: number;
  shareBps: number;
};

export type OrganizerFinanceSummary = {
  organizerId: string;
  organizerName: string | null;
  /** The organizer's primary currency; anything else is in otherCurrencies. */
  currency: string;
  /** Ticket sales before refunds, plus promoter commission. */
  earned: number;
  /** Refunds taken back, from the moment each was requested. */
  held: number;
  /** Paid out, plus anything reserved for a payout in flight. */
  paidOut: number;
  /** earned - refunds - paid out. Negative after a post-payout refund. */
  outstanding: number;
  /** Earned but not payable yet: an event settles 48 hours after it ends. */
  pendingSettlement: number;
  /** Payable right now — what a payout is checked against. */
  available: number;
  payoutsInFlight: number;
  payoutsInFlightAmount: number;
  /** Money in any currency other than the primary one, never summed with it. */
  otherCurrencies: AdminOrganizerBalance[];
  payoutAccounts: {
    id: string;
    accountType: string | null;
    provider: string | null;
    accountHolderName: string | null;
    maskedNumber: string | null;
    isDefault: boolean;
    status: string | null;
  }[];
  recentLedger: LedgerEntryView[];
  recentPayouts: PayoutListItem[];
};

// ─────────────────────────────────────────────────────────────
// Phase 4 — Platform Analytics (read-only aggregates)
// ─────────────────────────────────────────────────────────────

export type AnalyticsSeriesPoint = {
  /** ISO date (UTC day) */
  date: string;
  newUsers: number;
  newEvents: number;
  newPlaces: number;
  ticketsIssued: number;
  /** Σ ticket_revenue of `fee` entries that day — before refunds. */
  grossTicketSales: number;
};

export type AnalyticsTopEvent = {
  id: string;
  title: string;
  organizerName: string | null;
  ticketsIssued: number;
};

export type AnalyticsTopOrganizer = {
  id: string;
  name: string | null;
  grossTicketSales: number;
  currency: string;
};

export type PlatformAnalytics = {
  range: DashboardRange;
  from: string;
  to: string;
  currency: string;
  totals: {
    /** Active accounts only. */
    users: number;
    /** Distinct organizers of at least one non-draft event. */
    organizers: number;
    eventsPublished: number;
    eventsTotal: number;
    places: number;
    /** Tickets issued (paid + free), excluding cancelled ones. */
    ticketsIssuedAllTime: number;
    /** Σ ticket_revenue of `fee` entries — before refunds. */
    grossTicketSalesAllTime: number;
    /** Σ net_revenue of `fee` entries with a known processing cost. */
    netPlatformRevenueAllTime: number;
  };
  inRange: {
    newUsers: number;
    newEvents: number;
    newPlaces: number;
    /** Tickets issued (paid + free) in range, excluding cancelled ones. */
    ticketsIssued: number;
    /** Σ ticket_revenue of `fee` entries in range — before refunds. */
    grossTicketSales: number;
    netPlatformRevenue: number;
    /** Distinct organizers who created an event in the range. */
    organizersWithNewEvents: number;
  };
  series: AnalyticsSeriesPoint[];
  topEvents: AnalyticsTopEvent[];
  topOrganizers: AnalyticsTopOrganizer[];
};

// ─────────────────────────────────────────────────────────────
// Phase 5 — Global search + bulk report-group resolution
// ─────────────────────────────────────────────────────────────

export type GlobalSearchHit = {
  id: string;
  label: string;
  sublabel: string | null;
  href: string;
};

export type GlobalSearchResults = {
  query: string;
  users: GlobalSearchHit[];
  events: GlobalSearchHit[];
  places: GlobalSearchHit[];
  transactions: GlobalSearchHit[];
  reports: GlobalSearchHit[];
};

// ─────────────────────────────────────────────────────────────
// Notification operations (Admin › Notifications)
// ─────────────────────────────────────────────────────────────

export type NotificationAdminListItem = {
  id: string;
  userId: string;
  recipientName: string | null;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  hasImage: boolean;
  readAt: string | null;
  createdAt: string;
};

export type NotificationAdminDetail = NotificationAdminListItem & {
  data: Record<string, unknown>;
  recipientEmail: string | null;
  imagePublicId: string | null;
  imageVersion: string | null;
};

export type NotificationBroadcastResult = {
  recipients: number;
  segmentLabel: string;
};

// ─────────────────────────────────────────────────────────────
// Runtime-editable role → permission matrix (Admin › Settings)
// ─────────────────────────────────────────────────────────────

export type RoleMatrixEntry = {
  key: string;
  label: string;
  description: string | null;
};

export type RoleMatrix = {
  roles: RoleMatrixEntry[];
  permissions: RoleMatrixEntry[];
  /** role key → the permission keys it currently grants (from the DB). */
  grants: Record<string, string[]>;
  /** roles whose grant set is immutable (super_admin). */
  lockedRoles: string[];
};

// ─────────────────────────────────────────────────────────────
// In-app support queue (Admin Console — support.view / support.respond).
// A support conversation is a public.conversation with type='support'.
// The claiming agent is tracked on conversation.assigned_to and is
// deliberately NOT a conversation_participant, so their identity never
// reaches the requester.
// ─────────────────────────────────────────────────────────────

export type SupportQueueScope =
  | "unassigned"
  | "mine"
  | "open"
  | "closed"
  | "all";

export type SupportConversationListItem = {
  id: string;
  status: "open" | "closed";
  requesterId: string;
  requesterName: string | null;
  assignedToId: string | null;
  assignedToName: string | null;
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
  /** true when the most recent message was sent by the requester (awaiting a reply). */
  awaitingReply: boolean;
  messageCount: number;
  createdAt: string;
};

export type SupportMessageEntry = {
  id: string;
  /** 'requester' | 'support' | 'system' — never the agent's real name. */
  author: "requester" | "support" | "system";
  senderId: string | null;
  body: string | null;
  systemEvent: string | null;
  createdAt: string;
  editedAt: string | null;
  deletedAt: string | null;
};

export type SupportConversationDetail = {
  id: string;
  status: "open" | "closed";
  createdAt: string;
  requester: {
    id: string;
    username: string | null;
    fullName: string | null;
    email: string | null; // only for users.view_pii
  };
  assignedToId: string | null;
  assignedToName: string | null;
  assignedAt: string | null;
  messages: SupportMessageEntry[];
  notes: AdminNoteEntry[];
};

// ─────────────────────────────────────────────────────────────
// Blocked-users browser (Admin Console — read-only, users.view).
// Rows come straight from public.conversation_block.
// ─────────────────────────────────────────────────────────────

export type ConversationBlockListItem = {
  id: string;
  blockerId: string;
  blockerName: string | null;
  blockedId: string;
  blockedName: string | null;
  /** null => a global block; otherwise scoped to this conversation. */
  conversationId: string | null;
  conversationType: string | null;
  createdAt: string;
};
