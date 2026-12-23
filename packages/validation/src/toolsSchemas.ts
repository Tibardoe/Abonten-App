import { z } from "zod";

// The business tools' inputs (docs/architecture/business-tools.md): the
// Tools hub, announcements and their boost, waiting lists, page links and
// questions, featured shops, and Admin › Tools. Shapes only: the services
// check every rule again (lengths, owners, limits) and word every refusal
// in the reader's language. Who is asking is never in a payload; the
// transport proves it.

const uuid = z.string().uuid();
const platform = z.enum(["web", "ios", "android"]).nullable().optional();

const photo = z.object({
  publicId: z.string().min(1).max(300),
  version: z.string().max(40).nullable().optional(),
});

// ── Page extras ─────────────────────────────────────────────────────

export const pageOwnerSchema = z.object({
  ownerKind: z.enum(["account", "place", "event"]),
  ownerId: uuid,
});
export type PageOwnerSchemaInput = z.infer<typeof pageOwnerSchema>;

export const pageExtrasSaveSchema = pageOwnerSchema.extend({
  links: z
    .array(z.object({ label: z.string().max(200), url: z.string().max(1000) }))
    .max(50)
    .optional(),
  faqs: z
    .array(
      z.object({
        question: z.string().max(1000),
        answer: z.string().max(4000),
      }),
    )
    .max(50)
    .optional(),
});
export type PageExtrasSaveSchemaInput = z.infer<typeof pageExtrasSaveSchema>;

// ── Announcements ───────────────────────────────────────────────────

export const announcementPostSchema = z.object({
  placeId: uuid.nullable().optional(),
  body: z.string().max(2000),
  photo: photo.nullable().optional(),
  link: z
    .object({ kind: z.enum(["event", "place", "product"]), id: uuid })
    .nullable()
    .optional(),
});
export type AnnouncementPostSchemaInput = z.infer<
  typeof announcementPostSchema
>;

export const announcementIdSchema = z.object({ id: uuid });

export const updatesListSchema = z
  .object({
    accountId: uuid.nullable().optional(),
    placeId: uuid.nullable().optional(),
  })
  .refine((v) => !!v.accountId || !!v.placeId);

export const sponsoredSchema = z.object({
  countryCode: z.string().length(2).optional(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  limit: z.number().int().min(1).max(10).optional(),
});

export const sponsoredClickSchema = z.object({ boostId: uuid });

// ── Waiting lists ───────────────────────────────────────────────────

export const waitlistEventSchema = z.object({ eventId: uuid });

// ── Paid tools ──────────────────────────────────────────────────────

const toolKind = z.enum(["announcement_boost", "shop_feature"]);

export const toolOptionsSchema = z.object({
  kind: toolKind,
  subjectId: uuid,
  platform,
});

export const toolPurchaseStartSchema = z.object({
  kind: toolKind,
  subjectId: uuid,
  tierId: z.number().int().min(1).max(32767),
  paymentMethodId: uuid.nullable().optional(),
  method: z.string().max(40).nullable().optional(),
  platform,
});
export type ToolPurchaseStartSchemaInput = z.infer<
  typeof toolPurchaseStartSchema
>;

export const toolPurchasePaySchema = z.object({
  purchaseId: uuid,
  paymentMethodId: uuid.nullable().optional(),
  method: z.string().max(40).nullable().optional(),
  platform,
});

// ── Admin › Tools ───────────────────────────────────────────────────

// A change to a tool's settings or a price names why (kept in the audit
// log) and the version it was made on, so two staff can't overwrite each
// other unseen.
const adminChangeReason = z.string().trim().min(5).max(500);

export const toolAdminSettingSchema = z.object({
  tool: z.enum(["announcements", "waitlist", "page_extras", "paid_tools"]),
  expectedUpdatedAt: z.string().min(1),
  reason: adminChangeReason,
  patch: z.object({
    enabled: z.boolean().optional(),
    audience: z.enum(["staff", "beta", "all"]).optional(),
    beta_user_ids: z.array(uuid).max(500).optional(),
    config: z.record(z.string().max(40), z.number().int()).optional(),
  }),
});
export type ToolAdminSettingSchemaInput = z.infer<
  typeof toolAdminSettingSchema
>;

export const toolAdminTierSchema = z.object({
  id: z.number().int().min(1),
  expectedUpdatedAt: z.string().min(1),
  reason: adminChangeReason,
  priceMinor: z.number().int().min(1).max(100_000_000).optional(),
  isActive: z.boolean().optional(),
});

export const toolAdminRefundSchema = z.object({
  purchaseId: uuid,
  reason: z.string().min(5).max(500),
});

export const toolAdminResolveRefundSchema = z.object({
  purchaseId: uuid,
  action: z.enum(["retry", "mark_refunded"]),
  note: z.string().min(5).max(500),
});
