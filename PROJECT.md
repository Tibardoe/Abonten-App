# Abonten Hub — Project Documentation

This document describes the current, verified state of the codebase for future development and AI-assisted coding. Everything under "Confirmed" was directly observed in the repository (code, config, or git history) at the time of writing. Items that could not be verified are explicitly marked "Needs Investigation" rather than assumed.

> **Revision note (2026-08-10):** Section 7 (Database / Supabase Structure) was rewritten from the actual pulled schema at [supabase/migrations/20260810084821_remote_schema.sql](supabase/migrations/20260810084821_remote_schema.sql), replacing the earlier version's table/column/relationship guesses that were inferred only from application query strings. Several confirmed discrepancies between the app code and the real schema were found in the process — see §7.6 — and related notes in §9, §16, and §17 were updated to match.

> **Revision note (2026-08-20):** Added §18 (Places Feature) documenting the new Places Discovery feature — a second first-class content type alongside Event, built incrementally across nine milestones and finished with this polish pass. Covers the new routes, the `place`/`place_category`/`place_photo`/`place_opening_hours`/`place_service`/`place_review`/`place_report`/`favorite_place`/`place_analytics_event` tables (plus the additive `event.place_id`), the new RPCs, and the Server Actions added under `src/actions/`. Verified against [supabase/migrations/20260820090000_add_places_feature.sql](supabase/migrations/20260820090000_add_places_feature.sql) and [supabase/migrations/20260821090000_add_place_id_to_create_event.sql](supabase/migrations/20260821090000_add_place_id_to_create_event.sql), the same way §7 was verified against its own migration file rather than assumed from application code.

> **Revision note (2026-08-21):** Applied §18's two Phase 1 migrations to the live database (previously undeployed — see §18's resolved note for how the pre-existing, unrelated migration-history drift was worked around) and fixed an unrelated, pre-existing bug found in the process: `get_organizer_finance_overview()`'s `RETURNS TABLE(currency text, ...)` created an implicit `currency` OUT-parameter colliding with real `currency` columns referenced unqualified in its CTEs, making `/finances` error on every load — fixed in a new migration qualifying every reference. Added §20 documenting Places Phase 2 (Milestones 2–5: Claim/Verification, Map/List view, Bookings, Featured Places paid promotion) — all migrations applied and verified live the same way as §18.

> **Revision note (2026-08-25):** An authentication/session-management audit found that every "no RLS policies exist" statement in this document (§7.1, §7.2's `notification` row, §7.6 items 6a/6c, §8's Needs Investigation, §17, §19) was stale — RLS was enabled on most tables via seven `enable_rls_*`/`security_cleanup_*` migrations dated 2026-08-25, after this document's previous revision. All affected passages were corrected in place rather than left standing; §7.1 and §8 carry the fullest explanation. Also fixed and documented: the middleware's duplicate `/auth` allowlist entry and its unintended `/user-account` public-route exposure (§7.6 item 7, §8). §8's description of phone/OTP as "incomplete" and of a `src/context/authContext.tsx` provider is also now out of date (phone/OTP is complete; there is no `authContext.tsx`) — flagged inline in §8 but not rewritten in full, as that was out of scope for this pass.

> **Revision note (2026-08-26):** The generic Membership/Plans product (a `/plans` page selling `subscription_plan` rows — "Daily/Weekly/Monthly/Unlimited" — via `/settings/membership`) was removed from the application layer. It is superseded by two already-existing, resource-specific promotion systems documented in §18/§20 and a newer one not previously written up here: **Event Promotion** (`event_promotion`/`event_promotion_checkout`/`event_promotion_tier`, migration `20260829090000_add_event_promotions.sql`, mirroring Featured Places exactly), purchased from `Manage → Events → [event] → Promotion`, same pattern as Featured Places' `Manage → Places → [place] → Promotion`. Neither promotion system ever shared code with Membership/Plans beyond generic payment plumbing (`payment_attempt`, `PaymentMethodSelector`, `finalizePaystackPayment.ts`, `/checkout/[checkoutId]`), so removal was a clean extraction, not an untangling. **What changed:** `/plans` and `/settings/membership` now redirect to `/settings/overview` instead of rendering the old UI (kept as thin redirect routes so old bookmarks/links don't 404); the `/settings` and `/settings/overview` pages' old "Plan Details" block was replaced by a new `PromotionDetails` organism (`src/settings/organisms/PromotionDetails.tsx`) backed by a new action, `getUserActivePromotions.ts`, which aggregates the signed-in user's currently-active `event_promotion`/`place_promotion` rows across every Event/Place they own; the Membership sidebar nav link, its `nav.membership` translation key (all 6 locales), `SubscriptionPlans.tsx`/`PlanContainer.tsx`/`src/data/plans.ts`, and the subscription-purchase actions (`getUserSubscription.ts`, `activateSubscription.ts`, `insertSubscriptionCheckout.ts`, `getSubscriptionCheckout.ts`) and type (`subscriptionType.ts`) were deleted; the `"subscription"` checkout kind was removed from `PaymentMethodSelector.tsx`, `/checkout/[checkoutId]/page.tsx`, `createPaymentAttempt.ts`, `paymentAttempt.ts`'s match-column unions, `paymentStatusCopy.ts`, `OrderSummary.tsx`, and `finalizePaystackPayment.ts`'s fulfillment branch (see trade-off below). **What was deliberately preserved (no DB migration was made — see §7.6 discrepancy #2's `Plan_Purchase`/`Promotion_Purchase` reason values, still both valid on `transaction`):** the `subscription`/`subscription_plan`/`subscription_checkout` tables, their RLS policies, and their RPCs (`compute_subscription_end_date`, `expire_stale_subscription_checkouts`) were left completely untouched at the database level — this was an application-layer-only removal (Phase 12 Option A). `/transactions`, `/transactions/[kind]/[id]`, `TransactionsHistoryList.tsx`, `TransactionsSummaryCards.tsx`, and their backing actions still read historical `subscription_checkout` rows via the existing `get_user_transaction_history`/`get_user_transaction_summary` RPCs — a past Membership purchase remains fully visible in a user's transaction history, unchanged. **Known, deliberate trade-off:** `finalizePaystackPayment.ts` no longer has a branch to activate a subscription upon Paystack verification — if any `payment_attempt` row from before this change is still sitting in `initiated`/`pending`/`fulfillment_failed` with a populated `subscription_checkout_id` and a delayed webhook delivery arrives for it, that payment will no longer be completable via the normal flow (it was judged low-probability given Paystack has only ever run in test mode, and is documented here rather than silently accepted).

> **Revision note (2026-08-27):** UX/UI polish pass across checkout, wallet, tickets, event/place discovery cards, popups, and the landing/explore page (no schema changes). Of lasting documentation relevance: (1) **every hand-rolled modal overlay in the app was migrated onto one shared primitive**, `src/components/atoms/ModalShell.tsx` (built on the already-installed `@radix-ui/react-dialog`, not a new dependency) — real focus-trap, Escape-to-close, and a single consistent `bg-overlay/50` backdrop now come from one place instead of ~20 independently hand-copied `fixed ... bg-overlay/NN z-NN` divs; `ConfirmDeleteModal`/`SaveDraftConfirmDialog` sit on a matching new `src/components/ui/alert-dialog.tsx`. `AuthModal` was deliberately left alone — despite its name, it's `/auth/signin`'s actual page content, not a dismissible popup. (2) Corrected several now-stale claims elsewhere in this document that all trace back to one root cause — they were written before Paystack's payment/refund pipeline was finished and never revisited: `payment_attempt` reaching `succeeded`/`failed` (§7.2, §16 items 5/18), `payment_method` no longer being partition-less (§7.5/§16 item 6b — it was fixed 2026-08-16 but this document's summary lists weren't updated to match its own §7.2 entry), `issueRefund` no longer being a stub (§5's Transactions entry), and bank cards being tokenized via a real Paystack charge rather than "no tokenization provider integrated" (§5's Wallet entry). Also removed `RefundButton` from §9's component inventory (deleted by §21, but the inventory list was never updated). See the corrected passages themselves for what's now accurate — not repeated here.

> **Revision note (2026-09-03):** Advanced mobile UX refinement pass (branch `feat/mobile-ux-refinement-advanced`). Two changes of lasting documentation relevance: **(1) First Supabase Storage bucket in the project.** Every other upload in the app goes to Cloudinary as a *public* delivery URL; place-claim supporting documents (proof of ownership / authorization — §12) are sensitive, so migration `20260903190000_add_place_claim_documents.sql` adds a **private** bucket `place-claim-documents` (`public=false`, 10 MB, image/* + pdf), `storage.objects` RLS scoped to it (`(storage.foldername(name))[1] = auth.uid()::text` for the claimant, plus `public.is_admin()` for reviewers), a `place_claim_document` metadata table (FK → `place_claim_request` ON DELETE CASCADE; claimant insert/select/delete + admin select RLS), and a service-role-only `purge_reviewed_claim_documents(interval)` retention function. Object key layout: `<claimant_id>/<claim_request_id>/<uuid>.<ext>`. Mobile `ClaimPlaceSheet` uploads via `supabase.storage` (RLS-gated, no `/api/mobile` route); web admin `AdminPlaceClaimsList` views them via short-lived signed URLs (`getPlaceClaimDocuments.ts`, admin-gated). New mobile dep: `expo-document-picker`. Applied live via MCP + verified with `get_advisors` (one follow-up needed: Supabase auto-grants EXECUTE on new public funcs to `anon`/`authenticated`, so the purge fn's grants were explicitly revoked — folded into the migration file). **(2) Shared checkout guard.** `@abonten/services/checkout/validateCheckoutCore` (the paid path) gained the sales-window guards the free path (`registerForFreeEventCore`) already had — event must be `published`, whole-event-ended → 409, selected past occurrence → 409 — so an ended/canceled event or a past date can no longer open a paid checkout even from a stale/tampered client (web UI already blocked this; behaviour is unchanged for normal users). Also: a shared status design system in `@abonten/ui-native` (`resolveStatus`/`StatusPill`) now backs Finances / Transactions / Payouts / Tickets / organizer dashboards so a given status reads identically everywhere. **(3) Mobile network layer.** `@react-native-community/netinfo` (new dep) is wired into TanStack Query's `onlineManager` (`src/lib/network.ts`); `queryClient` now uses `networkMode: "offlineFirst"` for queries (attempt once offline → screen's own error/retry state, not an infinite spinner) and `networkMode: "online"` + `retry: 0` for mutations (never silently re-fire a payment/cancel/claim). A root `OfflineBanner` shows when offline; `queryClient`'s `QueryCache.onError` + `SessionProvider` force a sign-out + full cache clear on a JWT-expired/401/`PGRST301` error so an expired or revoked-elsewhere session can't leave stale data or a broken screen. New mobile deps this pass: `@react-native-community/netinfo`, `expo-document-picker` — both need a dev-client/EAS rebuild. New cron job `purge-reviewed-claim-documents` (migration `20260903200000`, daily 03:00).

> **Revision note (2026-08-26, later same day):** Added §21 (Event Cancellation → Refund Flow) — organizer event cancellation now atomically cancels affected tickets/attendance/checkouts, notifies every affected attendee in-app (and by email for paid attendees), and drives the existing Paystack refund pipeline, none of which `cancelEvent.ts` did before this change (it only flipped `event.status`). Also removed the dead, unwired `RefundButton.tsx` stub that appeared on every event card's menu for every user. See §21 for full detail. In auditing this, found **10 migrations applied to the live database between `20260829090000_add_event_promotions.sql` (this document's prior latest-documented migration) and this change's own migration, none previously written up here**: `20260829090100_add_event_promotion_checkout_expiry`, `20260829090200_add_compute_event_promotion_end_date`, `20260830090000_add_event_explore_columns_to_get_filtered_events`, `20260901090000_add_event_review_lifecycle`, `20260902090000_add_search_suggestions`, `20260902100000_durable_phone_otp_state`, `20260902110000_fix_promotion_fulfillment`, `20260902120000_add_public_attendance_count_rpcs`, `20260902130000_multi_type_event_filter`, `20260902140000_fix_event_type_serialization` — none touch `ticket`/`transaction`/`ticket_checkout`/`payment_attempt`/`attendance` directly (closest is `20260902110000`'s `payment_attempt` status-check widening, already reflected in §7.3), so nothing in §7 needed correcting because of them, but a future documentation pass should give them a proper write-up rather than this placeholder list. Also confirmed live (via the Supabase advisors tool) that this repo's known migration-history drift (§18's resolved note) is still present: several migrations are applied to the live database under a different recorded version/timestamp than their local filename suggests (e.g. the local `20260902140000_fix_event_type_serialization.sql` is recorded remotely as version `20260826100454`) — pre-existing, not caused by this change, not fixed here (out of scope).

> **Revision note (2026-09-07):** In-app messaging system — **Phases 1–10 + a support-ops follow-up, merged to `main`.** A production messaging layer for user ↔ event-organizer, user ↔ place, and user ↔ support conversations across mobile + web, with admin moderation. Replaces the "share the organizer's phone number" gap: the conversation represents the **organization / event / place**, not a private employee (`conversation_participant.role` + a nullable-target schema keep multi-member business inboxes possible later).
>
> **Schema (migrations `20260907090000`–`20260907094100` + `20260907095000_messaging_support_ops`, all applied live via MCP, `get_advisors` clean, replay cleanly from scratch).** Six tables: `conversation` (`type` event/place/support/direct, nullable `event_id`/`place_id` FKs `ON DELETE SET NULL`, denormalised `last_message_*`, `moderation_state` visible/hidden/removed/restricted + `moderated_at`/`_by`/`_reason`), `conversation_participant` (`role` member/organizer/place_owner/staff/admin, per-user `last_read_at`/`muted`/`archived`/`left_at`), `message` (`message_type` text/image/file/system, `content` ≤4000, `reply_to_message_id`, `client_generated_id` for optimistic dedupe, soft `deleted_at`, `edited_at`, same `moderation_state` set + audit cols), `message_attachment` (metadata for the **private** `message-attachments` Storage bucket — `place-claim-documents` pattern, path `<conversationId>/<uuid>.jpg`), `message_reaction` (schema only, no V1 UI), `conversation_block` (server-enforced, bidirectional). Partial unique indexes on `(event_id, created_by)` / `(place_id, created_by)` / open support make `open_conversation` a race-safe get-or-create. `report.target_type` CHECK widened with `message` / `conversation`.
>
> **Security model** — identical to the `issue_free_ticket` / `create_ticket_checkout` hardening: `conversation` / `conversation_participant` / `message` have **no client INSERT/UPDATE/DELETE grants**. Every mutation is a `SECURITY DEFINER` RPC keyed on `auth.uid()`: `open_conversation`, `send_message` (participant + block + closed + rate-limit [30/min, 500/hr] + attachment-prefix checks; idempotent on `client_generated_id`), `edit_message` (own, 15-min window), `delete_message` (own, soft), `mark_conversation_read`, `set_conversation_state`, `block_participant`; read RPCs `list_conversations` (keyset, per-conversation unread, `p_role_scope` all/member/business, moderated threads excluded) + `get_unread_conversation_count`. RLS SELECT on every table is "are you a participant" via `public.is_conversation_participant(conversation_id, user_id default auth.uid())` (`SECURITY DEFINER`, bypasses RLS internally to avoid recursion); staff also read via `is_staff()`. `open_conversation`/anti-spam caps 20 new conversations/hr.
>
> **Backend transports (`packages/services/src/messaging/**`)** — `openConversationCore`, `sendMessageCore` (+ best-effort notification/Expo-push fan-out to other non-muted, non-left participants across all their devices; message content only ever appears in the notification payload, never in a log/analytics/Sentry call), `editMessageCore` / `deleteMessageCore`, `markConversationReadCore` / `setConversationStateCore` / `blockParticipantCore`, and direct-RLS reads `fetchConversationsPage` / `getConversationContext` (404s a non-visible thread) / `getUnreadMessageCount` / `fetchMessagesPage` (keyset, `moderation_state = 'visible'` only, embeds attachments + reply previews, redacts soft-deleted). `messagingError.ts` maps RPC SQLSTATE → `{status,message}`. Two thin transports: **11 web Server Actions** (`apps/web/src/actions/*Conversation*`, `*Message*`) and **11 mobile routes** (`apps/web/src/app/api/mobile/messages/**`), typed by a `messaging` namespace on `@abonten/api-client` (parity guard green). Shared types `@abonten/types/messagingType`, validation `@abonten/validation/messageSchema`, realtime contract `@abonten/core/messagingRealtime`, thread-assembly `@abonten/core/messagingThread`.
>
> **Realtime** (`20260907091000`, redesigned `20260918120100` — §35.8). **One transport: Broadcast on private channels.** `conversation:<uuid>` (participant-only via two `realtime.messages` policies) carries the client-sent "typing" broadcast and presence, plus the durable change events database triggers send when a write commits (`message_insert`, `message_update`, `reaction`, `participant_update` — ids only, never message bodies). `inbox:<uid>` (readable only by that user, policy `messaging_realtime_inbox_read`) carries `conversation_update` (last-message fields), `conversation_added` / `_removed` / `_state`. Each private topic has exactly one owner per app (`openPrivateChannel` in `@abonten/core/messagingRealtime` removes any stale copy before joining — supabase-js hands back an existing channel for a repeated topic). Postgres is the source of truth: an event triggers a React Query refetch through RLS or a patch of a cached inbox row; the socket auto-reconnects and each fresh `SUBSCRIBED` reconciles. Until 2026-09-18 the durable half rode `postgres_changes` on a non-private `msgchanges:<uuid>` channel; the four tables stay in the `supabase_realtime` publication only until every client has updated (§35.8). Typing + presence are **ephemeral, never persisted**.
>
> **Mobile** (`apps/mobile`) — bottom nav **Wallets → Messages** (`chatbubble-ellipses-outline`, `tabBarBadge` = unread count; wallet screen unchanged, moved to `/(app)/wallet` reachable from Account › Wallets; `/messages` added to the protected-route allowlist; `navigation.messages` in all 6 locales). `src/features/messaging/**` React-Query hooks + optimistic-send outbox (retry, server reconciliation) + `useConversationRealtime` / `useInboxRealtime` + `attachments.ts` (expo-image-manipulator downscale → private bucket, on-demand signed URLs). Screens: `(tabs)/messages.tsx` (inbox — Active/Archived, plus All/As-customer/As-organizer for organizers/place-owners), `messages/[conversationId].tsx` (inverted `FlatList`, date separators, sender grouping, reply, edit sheet, delete, long-press menu, mute/archive/block/report, typing indicator, full-screen image viewer), composer (multiline + up to 4 photos, optimistic clear), read receipts via `last_read_at`. "Message organizer" on `event/[id]`, "Message this place" on `place/[id]`. Foreground push suppressed for the thread on screen. `/messages/<id>` deep link in `notificationLink.ts` + `+native-intent.ts`.
>
> **Web** (`apps/web/src/messaging/**`) — responsive `MessagingWorkspace` (desktop two-pane list+thread, mobile single-pane driven by the route). `/messages` + `/messages/[conversationId]` pages (auth-gated). Same hook set over the Server Actions, `useConversationRealtime` / `useInboxRealtime` on the `@supabase/ssr` browser client, canvas-downscale attachment upload. `ChatThread` (`flex-col-reverse` scroll, per-message + per-conversation menus, edit dialog, report via the shared `ReportDialog`). `MessagesNavLink` (unread badge) in the desktop header + mobile header cluster; `MobileNavBar` swaps Wallets → Messages (wallet stays in Settings). "Message" buttons on the event + place detail pages (`MessageSubjectButton`, hidden for owner / signed-out).
>
> **Moderation** (`20260907094000`/`094100`) — a reported `message` / `conversation` is actionable from the admin Reports workspace exactly like an event/place/review: `apply_moderation_action` flips `moderation_state` + stamps the audit columns + appends a `report_event`; `ReportModeratableTargetType` (`= ModeratableTargetType | "message" | "conversation"`, kept separate so the Content-browse module isn't forced to list conversations), `moderationActionSchema`, `MODERATABLE_SET`, `applyModerationActionCore`, and the report `ActionPanel` all accept the two types; the report detail's generic target snapshot renders the reported content. Hidden/removed/restricted conversations drop out of `list_conversations`, `get_unread_conversation_count`, `fetchMessagesPage`, and `getConversationContext`. Block + report UI ship on both platforms.
>
> **Support queue + blocked-users browser (`20260907095000_messaging_support_ops`, applied live via MCP, advisor-clean).** Two new admin permission keys `support.view` / `support.respond` (seeded to `support_admin` + `operations`; `super_admin` auto-grants via `ADMIN_PERMISSION_KEYS`). **Admin › Support** (`/support`, `apps/admin/.../support`) — a claim-and-route queue over `conversation.type = 'support'`: tabs Unassigned / Assigned to me / Open / Closed / All, and a thread view with a full transcript, claim / reassign / unassign, **reply as "Abonten Support"**, close / reopen, and internal notes (`admin_note.target_type = 'support_conversation'`). `conversation` gains `assigned_to` / `assigned_at` / `assigned_by` — an **admin-side ownership marker only**: the agent is deliberately *not* added as a `conversation_participant`, so their real name / avatar never reaches the requester (chat bubbles carry no sender identity; `getConversationContext` builds its participant list from `conversation_participant` rows). `supportAdminCore` follows the `claimsAdminCore` "guarded direct service-role write" pattern — no new RPC; the reply insert re-does `send_message`'s `last_message_*` denormalisation by hand, reopens a closed thread, claims an unassigned one, and fires a `createNotificationCore({ type: "message", title: "Abonten Support" })` to the requester (never the agent's name; no message body in the audit row). A "Contact Abonten Support" entry point is wired on both clients (mobile Account › Help & support; web `/messages` empty state), both calling `open_conversation({ type: "support" })`. **Admin › Blocked users** (`/blocks`, `users.view`) — a read-only browser over `conversation_block` (blocker / blocked / global-vs-per-conversation / when, filterable by user); blocks stay the user's own to make and undo, so there is no admin "lift block".
>
> **Not implemented by design (extensible without a rebuild):** voice/video calls, voice messages, emoji reactions (table only), AI features.
>
> **Verification:** `npm run typecheck` 11/11, `npm run build` (web + admin) green, `check-mobile-api-parity.mjs` green (100 routes), Biome clean. All 9 migrations (`20260907090000`–`094100` + `095000_messaging_support_ops`) applied live to `sderrexhawjbmsugndcq`, advisor security clean (the messaging RPCs' "SECURITY DEFINER executable by authenticated" notices are this repo's accepted pattern; `095000` adds only columns + indexes + RBAC rows, no new functions), and `execute_sql`-confirmed. **Integration suite green — 60 tests / 12 files** against a local stack rebuilt for every messaging migration: the pre-existing messaging suites, `messaging-moderation.integration.test.ts` (role-scope inbox split; hidden conversation leaves both inboxes; hidden/removed message leaves the thread), and `support-admin.integration.test.ts` (queue lists a fresh thread as unassigned + awaiting reply and drops it once claimed; transcript labels the requester line and never leaks the agent as a participant; an agent reply lands an RLS-visible message + claims the thread + notifies as "Abonten Support"; close blocks the requester's `send_message` and moves the thread between scopes; assign / unassign round-trips). *Note: `test:db:down` did not wipe the local Docker volume — pending messaging migrations had to be applied to the running DB with `supabase migration up --db-url` / `docker exec psql` before the suite passed.* **Web** was exercised locally by the owner (opened a support conversation from the `/messages` empty state and sent a message — round-trip OK). **Mobile device pass (Android emulator, against the prod deployment):** inbox loads; send + receive; cross-platform (a web-sent message shows on mobile); conversation menu Mute (persists) / Archive / Report, with Block correctly hidden for `support` type; soft-delete with confirm → "This message was deleted"; Edit correctly hidden past the 15-min window; realtime — a server-side INSERT appended to the open chat in ~6 s untouched, and the inbox preview + unread badges updated live. **Image attach — end-to-end on the owner's physical phone (Expo Go):** pick → client downscale (the stored object is 1200×1600, longest edge = the 1600px target) → upload to `message-attachments/<conversationId>/<uuid>.jpg` → `message_attachment` row + `message` type `image` → renders. Not yet exercised: typing indicator between two real clients, push delivery, "Message organizer / place" from the detail pages. (The earlier "Couldn't load messages" was `EXPO_PUBLIC_API_BASE_URL` pointing at a web deployment that predated the `/api/mobile/messages/**` routes — a 404, not a client bug; the merge deploys those routes.)
>
> **Three pre-existing mobile bugs found + fixed during the device pass** (`main`, follow-up commit) — all latent, surfaced because messaging is the first feature to render a react-navigation `<Badge>` (the Messages-tab unread count) and to reliably hit the root error boundary: **(1)** `color@4.2.3` (via expo-router / react-navigation) needs `color-string@1.9.x`, but `metro.config.js`'s `disableHierarchicalLookup` made Metro resolve the hoisted `color-string@2.1.4` (ESM, pulled in by `@react-pdf` on web only). React Navigation's `Badge` calls `Color(backgroundColor)` → `colorString.get` is undefined → "undefined is not a function" red-screen on **every tab-bar screen the moment unread > 0** (would ship in an EAS build too). Fixed with a Metro `resolveRequest` shim pinning `color-string` → the v1 copy for the mobile bundle. **(2)** `(tabs)/_layout.tsx` passed `tabBarBadgeStyle.backgroundColor: c.primary` — a space-separated `hsl(171 65% 45%)` token the `color` lib can't parse — now a plain hex `#0F9D8F`. **(3)** `RootErrorBoundary` rendered themed `@abonten/ui-native` `<AppText>`/`<Button>`, but expo-router mounts it *outside* `ThemeProvider`, so any render error triggered a second `useTheme must be used within <ThemeProvider>` crash that masked the first; rewritten with bare RN primitives + hardcoded colours so the error screen can't itself crash.

> **Revision note (2026-09-08):** Mobile chat polish pass — composer/keyboard/safe-area, "new messages" affordance, stuck-loading fix, attachment menu + preview, **voice notes**, and a full bottom-edge audit (branch not yet merged). **(1) New shared primitive `@abonten/ui-native` `BottomBar`** (+ a `useKeyboardHeight`/`useKeyboardVisible` hook extracted from `Sheet.tsx`) — a sticky-footer wrapper that pads its bottom by the device safe-area inset when the keyboard is closed and collapses to a hairline when it's open (no double safe-area pad). Rewired: the chat `Composer`, `buy/[eventId]` "Proceed to checkout", `MapPickerSheet` "Use this location"; `checkout/[sessionId]` scroll content now pads by `insets.bottom`. `Sheet` was already correct — only its keyboard listener moved to the shared hook. **(2) Composer + keyboard** — `[conversationId].tsx` gained a `useChatScroll` hook (inverted-list `atBottom` tracking + `scrollToBottom` + an unseen counter): the user's own send always follows to the latest; an incoming message follows only if already at the bottom, otherwise it raises a new floating **`NewMessagesPill`** ("↓ N new messages"); the keyboard opening holds the bottom if you were there. **(3) Stuck-loading on re-entry fixed at the root** — `packages/api-client` `request()` now aborts after a `timeoutMs` (default 20 s) so a hung mobile `fetch` rejects into the query's retry/error path instead of a permanent spinner; `useConversationMessages`/`useConversationDetail` get a 30-min `gcTime`; the thread screen only shows a full-screen spinner when there is genuinely no cached page (`messagesQ.data === undefined && !isError`), otherwise it renders cached rows and reconciles silently; a `RefreshControl` is a recovery affordance, never required. **(4) Realtime hardening** — `useConversationRealtime` builds/refs both channels synchronously (the async-IIFE `changesChannel` could leak on a fast back/forward → duplicate `msgchanges:<id>` subscriptions), removes any stale same-topic channel first, and re-pushes the token + reconciles on `AppState → active`. **(5) `+` attachment menu** — new `AttachmentSheet` (Photos & Videos · Take Photo · Choose File) replaces the direct gallery jump; `attachments.ts` gained `pickChatMedia` (multi, images+videos), `captureChatPhoto` (`expo-image-picker` camera), `pickChatDocument` (`expo-document-picker`, blocks executables, 10 MB cap) and a generic `uploadChatAttachment`. A single picked item goes through a new `AttachmentPreview` sheet (preview + optional caption); a multi-select gallery pick keeps the fast composer thumbnail strip. Non-image attachments render as a tappable `FileAttachmentCard` (signed URL → `expo-web-browser`). Videos are sent as a `file` for now (no inline player — deferred). **(6) Voice notes** — **one migration `20260908090000_messaging_voice_messages.sql` (applied live via MCP, advisor-clean, replays from scratch)**: widens `message.message_type` + `message_content_presence` CHECKs with `'audio'`, adds the audio MIME types to the private `message-attachments` bucket, and recreates `send_message` to accept `p_message_type = 'audio'` / auto-classify an audio-first attachment / **persist `message_attachment.duration_seconds`** (a column present since the schema but never written) / write a `'[Voice message]'` inbox preview. Shared: `MessageType += 'audio'`, `SendMessageAttachmentInput.durationSeconds`, `sendMessageAttachmentSchema.durationSeconds` (≤ 600), `conversationPreviewFor` + `messagePreview` "🎤 Voice message". **New dependency `expo-audio ~57.0.4`** (SDK-versioned; the `expo-av` replacement) — config plugin + `microphonePermission` added to `app.json`; **needs a dev-client / EAS rebuild** to activate. Because `apps/mobile` is a prebuild project, `expo-audio`'s `requireNativeModule('ExpoAudio')` throws at import until relinked — so **every `expo-audio` import is isolated behind `React.lazy` + a `VOICE_SUPPORTED` runtime check** (`requireOptionalNativeModule("ExpoAudio")` in `features/messaging/voiceSupport.ts`). Without a rebuild the chat screen renders normally: no mic button, and incoming voice notes show an "update the app to play" chip. `VoiceComposer.tsx` (lazy) holds the recorder UI; `VoiceMessageBubble` is a lazy default export. Mobile: `useVoiceRecorder` (hold-to-record, metering waveform, 5-min cap, mic-permission → Settings deep link), `VoiceRecorderBar` (composer-row recording UI: pulse, timer, waveform, slide-to-cancel, drag-to-lock), `uploadVoiceNote` → the same private bucket + the shared outbox/reconcile/retry path (message type `audio`); playback via `useVoiceBubblePlayer` (a module-level "one voice note at a time" pub/sub + `expo-audio` player, pauses on background/blur) rendered by `VoiceMessageBubble` (play/pause, seek-scrub waveform, elapsed/total). Web gets playback only — a minimal `<audio controls>` branch in `apps/web/src/messaging/components/MessageBubble.tsx` (no web recorder). The composer shows a **mic** button when the field is empty, a **send arrow** otherwise. **Verification:** `turbo run typecheck` 11/11, `turbo run build` (web + admin) exit 0, Biome clean on all touched files, **integration suite 78/78** (+1: `send_message` with an audio attachment persists `duration_seconds` + a `[Voice message]` preview, and a non-participant still can't attach) against a local stack rebuilt from scratch with the new migration. **Not yet device-verified** — the whole pass (safe-area on real iPhone/Android nav bars, keyboard behaviour, the hold-to-record gesture, voice record/playback, attachment pickers) needs a dev-client rebuild for `expo-audio` and an on-device run; iOS unverified as usual.

> **Revision note (2026-09-08, later same day):** **Premium chat interaction overhaul (mobile) + message reactions (mobile + web + reaction-aware backend).** The message and inbox-row long-press menus were **generic bottom sheets** (`Sheet`/`SheetOption`, `ConversationActionSheet`); they are replaced by a single shared **contextual-action overlay** that lifts the pressed item into its own layer. **(1) `apps/mobile/src/components/messaging/contextMenu/`** — `ContextualActionOverlay` (a transparent `Modal`: Reanimated scrim fades in, a `measureInWindow`-anchored clone of the pressed item springs up ~1.03× with a soft shadow, a compact rounded action card animates in beside it), `menuPlacement.ts` (pure `computePlacement` — picks above/below from the room left after `safe-area` insets, clamps the preview so nothing runs under the status bar / home indicator / off-screen; `computeMenuLeft` hugs the bubble's own edge), `useAnchorMeasure` (ref + promise-wrapped `measureInWindow`), `ReactionBar` (the 6-emoji strip floating above the menu), `MessagePreviewCard` (gesture-free, playback-free bubble clone). The overlay `Keyboard.dismiss()`es on open so it never fights the composer for space. **(2) `MessageBubble` rewritten with `react-native-gesture-handler` `Gesture.Race(pan, longPress)`** — long-press (260 ms, `hapticMedium`, `measureInWindow` → overlay) now works on **incoming** messages too (Reply / Copy / React), not just your own; **swipe-to-reply** (`Gesture.Pan().activeOffsetX([±14]).failOffsetY([±12])` so vertical scroll always wins) drags the bubble toward centre with resistance, reveals a reply glyph, fires one `hapticLight` at the 52 px threshold, and on release past threshold calls `onReply` then springs back; a brief `interpolateColor` wash highlights a bubble jumped-to from a reply quote. Reactions render as tappable pills under the bubble (`MessageReactions`, memoised). **(3) Message actions** (`MessageActionOverlay`): Reply (any non-deleted), **Copy** (text only — new dep **`expo-clipboard ~57.0.1`**, needs a dev-client/EAS rebuild, works in Expo Go, isolated behind `expo-clipboard`'s own module), Edit (own, ≤15 min), Delete (own, still `Alert.alert` confirm) + the reaction bar. `ChatToast` is a small fade pill for "Copied" etc. — not a sheet. **(4) Composer reply preview** redesigned (accent bar, "Replying to {name}" resolved from `context.participants[].profile`, type-aware line incl. `🎤 Voice message · 0:18` and a photo thumbnail via `useAttachmentUrl`, `FadeInDown`/`FadeOutDown`). Tapping a reply quote scrolls to + highlights the original (`scrollToIndex` with an `onScrollToIndexFailed` fallback; pages older messages in, capped, if not loaded). **(5) Inbox rows** (`ConversationRow` long-press → `measureInWindow` → `ConversationContextOverlay`) get the same overlay: a cached-data preview card + state-aware Mark read/unread · Mute/Unmute · Archive/Unarchive (all already optimistic in `useMessagingActions` with snapshot rollback). The existing `Swipeable` left/right swipe actions are unchanged; `ConversationActionSheet.tsx` deleted. Applied on `(tabs)/messages.tsx` **and** `messages/archived.tsx`. **(6) Reactions backend — migration `20260908133841_message_reactions.sql` (applied live via MCP, advisor-clean vs. baseline, replays from scratch).** The `message_reaction` table (schema-only since Phase 1) is turned on: a denormalized `conversation_id` (NOT NULL, backfilled, indexed) so realtime can filter it like `message`; **`toggle_message_reaction(p_message_id, p_emoji)` `SECURITY DEFINER`** — the single write path, self-authorizes on `auth.uid()`, re-checks `is_conversation_participant`, constrains the emoji to the fixed palette (`👍 ❤️ 😂 😮 😢 🙏`), toggles the caller's row, returns `{ added }`; `message_reaction` added to the `supabase_realtime` publication (`replica identity full`). `fetchMessagesPage` now loads a per-emoji rollup (`{ emoji, count, reacted_by_me }[]` on `MessageRow.reactions`, caller-id via `auth.getUser()`), and `loadReplyPreviews` joins `duration_seconds` for an `audio` reply target (`MessageReplyPreview.duration_seconds`). **`@abonten/services/messaging/reactionMutationsCore`** `toggleReactionCore`; web action `toggleMessageReaction` + `POST /api/mobile/messages/react` (`api.messaging.react`, parity guard green — 104 routes); shared `MESSAGE_REACTION_EMOJIS` / `MessageReactionSummary` / `toggleMessageReactionSchema`; both `useConversationRealtime` hooks subscribe to `message_reaction` changes; optimistic `useToggleReaction` (mobile + web) patches the messages cache with snapshot rollback + server-`added` reconciliation. **(7) Web (§28 — pointer, not gesture):** `MessageBubble` dropdown is now controlled and also opens on **right-click** (`onContextMenu`); adds a **Copy** item (`navigator.clipboard`) + the 6-emoji reaction row + reaction pills + a clickable reply quote (`scrollIntoView` + ring flash); `ConversationListRow` opens its actions dropdown on right-click. No web recorder / no web gestures. **Reactions / Forward decision:** reactions **built** (this note); **Forward is still not implemented** anywhere (no backend support) — listed as a follow-up. **Verification:** `turbo run typecheck` 11/11, `npm run web:build` compiled clean, `check-mobile-api-parity.mjs` green (104 routes), Biome clean on all touched files, **integration suite 82/82** (+4: `messaging-reactions.integration.test.ts` — add-then-toggle-off is idempotent and returns `{added}`; the rollup counts both sides and flags only the caller's own; a non-participant is refused 403 with nothing written; an off-palette emoji is refused 409) against a local stack replayed from scratch with the new migration. **Not device-verified** — the whole interaction pass (long-press lift + placement on real notches / home indicators, swipe-to-reply vs. scroll, haptics, `expo-clipboard` Copy) needs a dev-client rebuild (`expo-clipboard` native module) and an on-device run; iOS unverified as usual.

> **Revision note (2026-09-08, refinement pass):** Second high-fidelity pass on the mobile chat contextual interaction + a real reaction data-flow fix. **(1) The reaction tap did nothing visible** — `ReactionBar` fired the toggle but the overlay stayed open and its bubble clone doesn't show pills, so the added pill was hidden behind the dim. Fixed: `ContextualActionOverlay`'s `accessory` prop became `renderAccessory(dismiss)` and `MessageActionOverlay` now calls `dismiss(() => onReact(id, emoji))` — the overlay animates out (120 ms) *then* the mutation runs, so the pill lands on the real bubble the instant the menu clears (spec §21). A failure now shows a `ChatToast` ("Couldn't add reaction") and the optimistic pill reverts (§16). **(2) One reaction per user per message** — new migration **`20260908142212_message_reaction_single_per_user.sql`** (applied live via MCP, advisor-clean, replays from scratch): PK swapped `(message_id, user_id, emoji)` → `(message_id, user_id)`; `toggle_message_reaction` now upsert-replaces (`on conflict (message_id, user_id) do update set emoji = excluded.emoji`) so picking another emoji swaps it and tapping the active one removes it. `applyReactionToCache` (mobile + web) re-derives the rollup with the same replace rule — strips the caller's vote from the old emoji when adding a new one. **(3) Scrim + lift** — scrim is now translucent (`opacity → 0.45` of the theme overlay, no blur) so the conversation stays legible under it (§2); the lifted preview scales `1.045`, rises 3 px, and carries a real shadow while staying anchored to where it was pressed (§3–4). **(4) Cluster layout** — reaction bar + action menu now share one width (`CLUSTER_WIDTH 252`) and the reaction bar is always the affordance **closest to the bubble** in *both* orientations (`menuPlacement` "above" reordered to menu → reaction bar → message; §5–6). Menu compacted: 44 px rows, hairline border, no separators, `radius 14`, `AppText`-rendered labels in the brand font at 15 px, 18 px icons (§7). **(5) Reply previews** — `ReplyQuote` extracted to a shared `apps/mobile/src/components/messaging/ReplyQuote.tsx` used by the bubble, the preview clone, and (mirrored) web: image → rounded thumbnail + "Photo", video (`file` + `video/*` mime) → film glyph + "🎬 Video · m:ss", voice → mic glyph + "Voice message · m:ss", other file → doc glyph. `MessageReplyPreview` gains `attachment_path` / `attachment_mime`; `loadReplyPreviews` now fetches the first attachment's path/mime/duration for every non-text reply target (was audio-duration only). Composer reply preview handles video the same way. **(6) Typography / bubble sizing** — message bubble `max-w 78%`, `py-[7px]`; grouped-message gap `mt-[3px]` vs. `mt-2.5` on sender change; reply-quote line bumped `caption` → `meta` (13 px). **(7) Haptics** — reaction pick now fires `hapticSelection`; swipe-to-reply threshold dropped 52 → 44 px; long-press press-in scale softened. **Verification:** `turbo run typecheck` 11/11, `npm run web:build` compiled clean, Biome clean on all touched files, **integration suite 83/83** (+1: `messaging-reactions` "replaces the caller's previous emoji when they pick another" — only the new emoji remains, `message_reaction` holds one row for that user). Both reaction migrations replay cleanly from scratch; advisors unchanged vs. baseline. **Still not device-verified** — the lift/placement on real notches + home indicators, the swipe-vs-scroll gesture arbitration, haptics, and `expo-clipboard` Copy all need a dev-client rebuild (`expo-clipboard` native module) and an on-device pass on Android *and* iOS. **The mobile reaction POST also needs this branch deployed** — `/api/mobile/messages/react` only exists here, so on-device against the current prod API it 404s and the optimistic pill reverts until merge + Vercel deploy.

> **Revision note (2026-09-08, chat interaction pass 6 — owner-requested refinements):** Six interaction changes, plus the three open items from pass 5 closed. **(1) The lifted long-press clone now keeps its delivery tick** — `MessagePreviewCard` omitted it, so the clone was a few px narrower than the bubble it replaced and the message visibly re-flowed on press and again on dismiss. It now draws the same footer (edited marker, time, tick) and takes `seen` from the screen. **(2) Media lifts out as the same object:** the clone rendered a bespoke 200px `ImagePreview` while the bubble used `ChatImage`'s `fittedSize`, so a photo changed size mid-transition. The clone now renders `ChatImage`/`FileAttachmentCard` themselves — identical geometry, and it hits the already-warm signed-URL cache, so nothing reloads or flashes. **(3) The inbox peek is a real mini chat** (`PeekThread`), not the last line: it renders the tail of the actual thread as bubbles via `useConversationMessages`, so an already-opened thread paints instantly from cache; media/voice collapse to a labelled chip so a peek never starts signing URLs. Tapping it still opens the full screen. **(4) The chat's "..." menu is an anchored drop-down** (`AnchoredMenu`), not a bottom sheet — positioned from the button's own `measureInWindow` frame, clamped to the safe area, over a light scrim that leaves the thread legible. **(5) The reaction bar gained a "+"** that opens the **system emoji keyboard** (`EmojiPickerSheet`) rather than a bundled emoji catalogue, so every emoji the device knows is available with search and skin tones for free; the first emoji typed is taken and confirmed immediately. **(6) Picked emoji are remembered** (`recentReactions`, SecureStore, per-user) and prepended to the bar most-recent-first, capped so the defaults are never fully displaced. **Schema:** the six-emoji allowlist could no longer hold, so `20260908215500` + `20260908222031` replace it with a SHAPE rule enforced identically in three places — the `message_reaction_emoji_shape` CHECK, the `toggle_message_reaction` RPC, and `isValidReactionEmoji` in `@abonten/core` (moved there from `@abonten/validation` so it is unit-testable and reusable by the picker): 1–16 chars, no ASCII letter, no whitespace, and at least one code point above U+00FF. That accepts every real emoji including ZWJ sequences, skin tones, flags and keycaps, while still making readable text unstorable — which matters because the table has an own-row RLS INSERT policy. **Also fixed:** the emoji cluster regex wrote the skin-tone modifier as a bare range inside an alternation instead of a character class, so `👍🏾` matched as `👍` — which both stored the untoned base from the picker and stopped a skin-toned emoji-only message from rendering large. **Verified on-device (Android 15 emulator):** the anchored menu, the mini-chat peek and tap-through, the tick on the lifted clone, the "+" opening the real OS emoji panel, picking 🤣 from it, and that emoji then appearing first in the reaction bar and persisting to the database as a reaction. **Counts:** typecheck 11/11, mobile lint 305 files clean, unit 141 (core, +19) + 12 (services), integration **93/93** (+6) on a from-scratch database carrying all five new migrations, web + admin builds clean.

> **Revision note (2026-09-08, production hardening pass 5 — first real device QA of the chat overhaul):** Ran the messaging branch on an Android 15 emulator against a local API, and did a genuine from-scratch migration replay + object-level diff vs production. **Four real defects found on device and fixed, none of which any automated check had caught.** **(1) Reply quotes collapsed.** `ReplyQuote`'s panel had `minHeight` but no `minWidth`, and a bubble sizes to its widest child — so a short reply ("T", "Slick") squeezed the quote until its label truncated to "P…" / "Voice me…". It now claims a screen-relative minimum so the bubble opens up to fit the quote. **(2) A reply-to-photo quote stretched to the full height of the photo.** The 46px thumbnail used `alignSelf: "stretch"` with a `height: "100%"` child; inside that auto-height row the percentage resolves against an undefined height, so expo-image fell back to the image's intrinsic size and blew the bubble out to fill the screen. It only ever reproduced once a signed thumbnail URL actually resolved, which is why it survived review — now a definite `QUOTE_H` square. **(3) The lifted long-press clone re-wrapped its text.** `ContextualActionOverlay` pinned the preview to the measured `anchor.width` and then re-applied the bubble's own horizontal padding — an exact fit that sub-pixel rounding tipped into an extra line, so a one-line message visibly became two as it lifted and stopped reading as the same object. The clone is now anchored to the same screen edge the bubble hugs and sizes to content under the same max-width rule a real bubble uses. **(4) `message_type='file'` for plain text** — see §7.6 item 11; pre-existing on `main`, silently disabling emoji-only rendering and Copy. **Verified on-device (Android 15 emulator, dev client, live prod Supabase):** inbox layout; conversation long-press lift-out (no duplicate row, no drift, list recedes, action card pixel-centred on the peek); swipe-down return; message long-press (genuine lift, no ghost, reaction bar adjacent, icon+label one line, contextually-correct actions); swipe-to-reply; and the **full reaction lifecycle add → change → remove**, each confirmed by `POST /api/mobile/messages/react 200` and by reading `public.message_reaction` back (one row per user enforced, trigger-derived `conversation_id` correct, 0 rows left behind). **Also:** `reactionRealtimePatches` extracted from both realtime hooks into `@abonten/core/messagingReactions` so the realtime reducer is unit-tested rather than buried in a subscription callback (17 new tests covering INSERT/DELETE/UPDATE, emoji switch, own-echo suppression and 9 malformed-payload shapes); 2 new integration tests prove a participant cannot forge a reaction under another user's id nor tamper with theirs. **Counts:** typecheck 11/11, mobile lint 301 files clean, unit 122 (core) + 12 (services), integration **87/87 on a from-scratch database**, web + admin builds clean, Android bundle exports clean.

> **Revision note (2026-09-08, hardening pass 4):** Correctness / performance / security pass over the reaction data flow, plus a schema-drift finding. **(1) Reaction rollup logic moved to `@abonten/core/messagingReactions`** (`rollReaction`, 13 unit tests) — it was duplicated verbatim in `apps/mobile/src/features/messaging/cache.ts` and `apps/web/src/messaging/hooks/cache.ts`, and neither copy could express "somebody *else* reacted": adding an emoji always claimed it as the caller's and stripped the caller's vote off its previous emoji. `applyReactionToCache` now takes a `mine` flag. Sorting is a stable count-only sort (was `localeCompare` on emoji — locale-dependent, and it reshuffled pills as counts moved). **(2) The realtime `message_reaction` handler no longer invalidates the thread.** Both apps responded to every reaction event by invalidating `messagingKeys.messages(id)`, refetching *every loaded page* — including the echo of the device's own optimistic toggle, so a single reaction tap on a 5-page thread fired 5 refetches. It now patches the affected message in place from the payload (the table is `REPLICA IDENTITY FULL`), ignores its own `user_id`, and maps INSERT/DELETE/UPDATE to add / remove / remove-then-add (an emoji switch arrives as an UPDATE carrying both). **(3) `fetchMessagesPage` no longer calls `supabase.auth.getUser()`**, an auth-server round trip added on the hottest messaging read path — per page, for both transports — purely to flag "my" reactions. It takes an optional `callerId`; `getConversationMessages` and `GET /api/mobile/messages/:id/messages` both already had the user resolved and now pass it (the lookup remains as a fallback for tests). **(4) Long-press no longer hides a message's reaction pills.** `hiddenForMenu` set `opacity: 0` on the whole row, contradicting `MessagePreviewCard`'s design (its clone deliberately omits pills so its height matches the measured anchor); it now applies to the bubble only. **(5) Accessibility:** the bubble is a `GestureDetector` child with no accessible affordance, and long press is the only route to Reply / React / Copy / Delete — it now carries `accessibilityRole`, a composed label (naming the attachment kind for text-less messages) and a standard `longpress` accessibility action, deliberately *not* `activate`, which must stay free to open an image viewer. **(6) DB hardening — `20260908170944_message_reaction_table_hardening.sql`** (applied live, advisor-clean). `message_reaction` carries an own-row RLS INSERT policy from the Phase-1 schema, so a participant can write to the table straight from the client SDK, bypassing `toggle_message_reaction`. Two things were only enforced inside the RPC: the **emoji palette** (the column's only constraint was `char_length between 1 and 16`, so any short arbitrary string could be stored and would render verbatim in the other participant's thread) — now a CHECK pinned to the same six emoji; and **`conversation_id` integrity** — denormalized only so realtime can filter, but untied to the parent message, so a forged value would broadcast on the wrong conversation's channel and the real participants would never see it — now derived by a `BEFORE INSERT OR UPDATE` trigger that ignores the client value entirely. Both proven live against the production DB (off-palette insert rejected with `23514`; a forged `conversation_id` silently rewritten to the message's own) and covered by two new integration tests. **(7) Migration filename drift:** the two reaction migrations were committed as `20260908140000` / `20260908150000` but applied as `20260908133841` / `20260908142212`; renamed to their true production versions (filename only, zero SQL change), per the 2026-09-05 convention. **This is a recurrence of a wider, still-open discrepancy — see §7.6.**

> **Revision note (2026-09-08, contextual-UX pass 3):** Third mobile chat polish pass — interaction quality + a purpose-built inbox long-press. **(1) The inbox long-press was reusing the message overlay** (`ConversationContextOverlay` → the bubble-oriented `ContextualActionOverlay`), which positioned a full-width row clone at `left: anchor.x` but clamped its width to `screen*0.92` — a duplicate-looking row pulled left with dead space on the right, under a weak scrim. Replaced by a dedicated **`ConversationPeekOverlay`** (`apps/mobile/src/components/messaging/ConversationPeekOverlay.tsx`; `ConversationContextOverlay.tsx` deleted, used on `(tabs)/messages.tsx` + `messages/archived.tsx`): a translucent-scrim `Modal` (wrapped in `GestureHandlerRootView` for Android gestures-in-Modal) with a **perfectly-centred** chat-peek card (`width = screen − 32`, `left: 16`, never offset) — grabber handle, avatar, name, event/place context, 2-line last-message preview, timestamp, muted/"N new" chips — built from the cached list row (no refetch). Reanimated + a `Gesture.Exclusive(pan, tap)`: **swipe down** → card follows the finger and, on release past threshold/velocity, drops back to its exact original list position (`anchorOffset` interpolation as `progress → 0`) then dismisses; **swipe up** → card follows + shrinks (`dragScale` to 0.86) toward the top, past threshold hands off into the chat; **tap** → opens the chat after a 170 ms exit (connected transition, no loading screen); scrim opacity recedes with drag distance. Compact action card below (clamped above the home indicator): `[icon] label` rows, 46 px, read/unread · mute · archive only (no fake Delete — none exists). Hardware-back + scrim-tap dismiss; `accessibilityViewIsModal` + labels + a swipe hint. **(2) Emoji-only messages** — new `features/messaging/emojiOnly.ts` (`classifyEmojiOnly` via a runtime-built `\p{Extended_Pictographic}` cluster regex with a coarse-range fallback; rejects anything with a letter/digit): `MessageBubble` + `MessagePreviewCard` render a bare-text bubble (no chrome) at 46/38/28/22 px for 1 / ≤3 / ≤6 / more clusters. **(3) Reply previews enlarged** (`ReplyQuote` rewritten) — a tinted rounded container (44 px min height) with a 3 px accent rail: 46 px real thumbnail for photo/video (video gets a play badge), a mic tile + 7-bar mini-waveform for voice, both with `· m:ss` duration; text shows two comfortable lines at 13.5 px. **(4) Typography / sizing** — message body 15 → 16 px; bubble padding `px-3 py-[7px]` → `px-3.5 py-2`, `max-w` 78 → 80 %; reaction pills 22 → 27 px tall, emoji 12 → 14, `hitSlop`; conversation rows `py-3 gap-3` → `py-3.5 gap-3.5`, name → 16 px, preview → 14 px; action-menu rows 44 → 46 px, icons 18 → 19; reaction-bar buttons 38 → 40 px. **(5) Message lift-out** — the clone now keeps the bubble's exact width + x (safety clamp only, `screen*0.94`); scale `1.045 → 1.055`, rise `3 → 6 px`. No backend / schema / query / realtime / navigation changes — reactions data-flow from pass 2 is untouched. **Verification:** `turbo run typecheck` 11/11, Biome clean on every touched file. **Not run this pass:** `web:build` and the services integration suite (changes are 100 % `apps/mobile` presentational + one pure helper — neither path is exercised). **Not device-verified** — the peek gesture arbitration (down-return / up-handoff / tap), `Modal` + `GestureHandlerRootView` gestures on Android, the emoji-cluster regex on Hermes, safe-area clamping on real notches/home indicators, and all typography at true phone DPI need a dev-client rebuild and an on-device pass on Android *and* iOS.

> **Revision note (2026-09-08, contextual-UX pass 4 — iMessage/WhatsApp polish):** Visual-standard pass on the same surfaces. **(1) Action menu** — rows were `[icon] label` (icon leading, label trailing, one line). Reworked to the iOS-menu convention: **label leading (16 px, `flex: 1`), icon trailing (20 px), hairline separators between rows, edge-to-edge 44 px rows, no border, `radius 13`, stronger shadow**. Same in `ContextualActionOverlay` (message) and `ConversationPeekOverlay` (inbox). **(2) Long-press lift-out** — entrance is now `withSpring` (damping 19 / stiffness 230 / mass 0.8) for an iMessage-style "pop" with slight overshoot; scrim `0.45 → 0.5`; preview rise `6 → 7 px`, scale `1.055 → 1.045` (spring gives the extra); cluster translate-in `±6 → ±10 px`, scale-in from `0.94`. **(3) Reaction bar** — a rounded-full pill (was rounded-26 w/ border), 38 px buttons, 23 px emoji, tighter shadow, no border. **(4) Bubbles** — `min-w-[56px]` + `max-w-[86%]` + `px-4 py-2.5` (from pass 3's 80 % / `px-3.5 py-2`); radius `rounded-2xl → rounded-[20px]`, tail corner `6 → 7 px`; a whisper of elevation (`shadowOpacity 0.06`, `elevation 1`) so bubbles sit above the thread; sender-change gap `mt-2.5 → mt-3`, within-run `mt-[3px] → mt-[2px]`; meta row `mt-1 → mt-0.5`. **(5) Reply quote** (`ReplyQuote`) — WhatsApp model: 4 px coloured rail, bright accent title (kind + `· m:ss`), quoted text (2 lines) or a 7-bar mini-waveform for voice, and a **real thumbnail on the trailing edge** (full-height, 46 px) for photo/video with a play badge; non-media types get a small inline leading glyph. Composer's own reply strip restyled to match (rail + accent title + trailing thumb/glyph tile + `×`). **(6) Conversation list** (`ConversationRow`) — divider now **inset to the text start** (`left-[82px]`, hairline) instead of full-width; name `16 → 16.5 px`; timestamp `12.5 → 13 px` (semibold when unread); unread pill `18 → 20 px`. **(7) Attachment UI** — `AttachmentSheet` is now a **row of three tinted icon tiles** (Gallery · Camera · File — 64 px `rounded-[22px]` `accent` squares, `primary` glyphs) instead of a stacked `SheetOption` list; `AttachmentPreview` gets a **WhatsApp-style caption bar** (rounded-22 field + inline circular send button) in place of the generic footer `Button`, a taller `rounded-18` image, and an `accent`-tile icon for non-image files. **(8) Composer** — input `rounded-2xl → rounded-[22px]`, `py-2 → py-2.5`, text `15 → 16 px`; `+` glyph `add-circle-outline → add`; send / mic button `36 → 40 px`; staged-attachment thumbs `56 → 62 px`, `rounded-lg → rounded-xl`, remove badge given a card-coloured ring. No backend / schema / data-flow / navigation changes. **Verification:** `turbo run typecheck` 11/11, Biome clean on all touched files. **Still not device-verified** — same caveats as pass 3 (Modal gestures on Android, spring feel, safe-area on real hardware, typography at true DPI); needs a dev-client rebuild and an on-device pass on Android *and* iOS.

> **Revision note (2026-09-08, contextual-UX pass 5 — kill the ghost + iMessage bubbles):** **(1) Long-press "ghost" fixed** — the lifted clone showed with the *real* item still visible behind it under the (translucent) scrim → a doubled look. Now the source is hidden while its clone is up: `MessageBubble` takes `hiddenForMenu` and `ConversationRow` takes `hidden` (→ `opacity: 0`, layout kept so the list doesn't jump), wired from `[conversationId].tsx` (`menuTarget?.message.id`) and `(tabs)/messages.tsx` + `messages/archived.tsx` (`menuFor?.item.conversation_id`). The `close()` animations already fire `onDismiss` only *after* the exit tween, so the real item reappears exactly as the clone finishes settling back — a clean hand-off. Scrim also deepened `0.5 → 0.62` (no `expo-blur` in the build; a darker veil is the closest approximation to iMessage's blurred backdrop). **(2) Action-menu rows rebuilt** — each row is now a dedicated inline `flexDirection: "row"` `<View>` (label `flexGrow/flexShrink` + `numberOfLines={1}` + `marginRight` gap, trailing `Icon`) instead of relying on `flex: 1` + `justifyContent: "space-between"` on the `Pressable` itself — label and icon can no longer wrap onto separate lines. iOS metrics kept: label leading / icon trailing, hairline separators, 44 px rows, `radius 13`, no border. Same treatment in `ConversationPeekOverlay`. **(3) Bubbles → iMessage** — incoming is now a **flat grey pill**: `bg-secondary` (distinct from the 97 %/9 % thread bg in both themes; `muted` was too close), **no border, no shadow** (dropped the pass-4 whisper elevation); geometry `rounded-[18px]` + a 5 px tail corner (`rounded-bl-[5px]` / `rounded-br-[5px]`), `px-3.5 py-2`, `min-w-[52px] max-w-[85%]`, 16 px body. Outgoing unchanged but same geometry. `MessagePreviewCard` clone matches. **(4) Conversation peek → cleaner iOS preview** — grabber handle removed, borderless, `radius 24 → 22`, deeper shadow, same darker scrim. **(5) Reaction bar** — rounded-full pill, borderless, 38 px targets, 23 px emoji. **Verification:** `turbo run typecheck` 11/11, Biome clean on all touched files. **Not device-verified** — the ghost-hide hand-off timing, the darker scrim, the flat-grey incoming bubble contrast, and the rebuilt menu rows all need an on-device look on Android *and* iOS.

> **Revision note (2026-09-07, later same day):** Messaging inbox redesigned to a WhatsApp-inspired information hierarchy on **both** mobile and web, replacing the stacked-`SegmentedTabs` list. New order on every inbox: header → debounced search bar → horizontally-scrollable filter chips (`All` / `As Customer` / `As Organizer`, one always active + a `+` that adds predefined `Unread` / `Events` / `Places` / `Muted` chips) → a quiet "Archived ›" navigation row → the conversation list. **Archived is a destination, never a peer tab** — mobile: a dedicated `/(app)/messages/archived` screen; web: an in-pane view with a back chevron inside the two-pane `MessagingWorkspace`. Rows are rebuilt WhatsApp-style: participant avatar (type-icon medallion fallback), an identity line, an event/place context line, preview, time, unread pill; mobile adds swipe-to-archive / swipe-to-mark-unread (`react-native-gesture-handler` legacy `Swipeable`) with a long-press action sheet as the accessible equivalent, web adds a per-row dropdown. Last mode + added chips persist per user (mobile `expo-secure-store`, web `localStorage`, keyed by user id — no cross-account carry-over). **The three role chips show for everyone**, not just event/place owners (an empty "As Organizer" is a contextual empty state). **Migration `20260907100000_messaging_inbox_search_filters` (applied live via MCP, advisor-clean):** `list_conversations` gains `p_search` (ILIKE over the other participant's name + the event/place/conversation title), `p_type`, `p_muted`, and returns resolved `subject_title` + `other_user_id` / `other_display_name` / `other_username` / `other_avatar_*` (single primary other participant, via a lateral join — no N+1 in the transport); it keeps the moderation `not in ('removed','hidden','restricted')` filter from `20260907094000`. New `mark_conversation_unread(p_conversation_id)` RPC rewinds the caller's `last_read_at` to just before the last inbound message (no-op when nothing is inbound); wired through `markConversationUnreadCore`, a `markConversationUnread` web action, and `POST /api/mobile/messages/unread` (`api.messaging.markUnread`, parity guard green — 101 routes). Custom filters are predefined-only (`type` / `muted` / the existing `unread` filter value) — never arbitrary client SQL. **Bottom nav (Home/Search/Tickets/Messages/Account) and the unread tab badge were already in place from the initial messaging merge — unchanged.** **Verification:** `turbo run typecheck` 11/11, `turbo run build` (web + admin) exit 0, Biome clean on all touched files, integration suite **63/63** (3 new `list_conversations` narrowing / resolved-fields / `mark_conversation_unread` tests) against a local stack with the migration applied. ESLint (`next lint`) could not be run — the script is stale (`next lint` was removed in Next 16), a pre-existing tooling gap (Biome is the enforced linter and is clean). **Android emulator device pass done** (dev client, driven via adb): layout/hierarchy, role-scope filtering, the add-filter sheet, chip add/remove + horizontal scroll, the dedicated Archived screen, swipe archive/unarchive round-trip with live list + tab-badge recompute, the long-press action sheet, avatar/context rows, and dark mode all verified; the `expo-router/entry` Metro bundle builds clean (a stronger check than tsc). Merged to `main` (`adc84de`, `--no-ff`); the Vercel prod deploy completed and a **post-deploy device re-test confirmed search filtering and `mark_conversation_unread` working live** (search "Isaac" narrowed the list; mark-as-unread from the long-press sheet restored the unread pill and bumped the tab badge). Not separately re-checked: the Events/Places/Muted chip result sets (same `list_conversations` path as the verified search/role/unread filters; integration-test-covered). iOS not checked (no simulator); the web inbox was not opened in a browser (it's a straight mirror of the mobile hooks/RPC and the build passed).

**Round-2 device-testing fixes (merge `281177b`):** the filter-chip `ScrollView` was ballooning to fill vertical space (chips floated mid-screen) — pinned with `flexGrow:0` + `flex-1` on the list; the tab unread badge and the row unread pills were stretched ovals (react-navigation `<Badge>` / `AppText` auto line-height) — both rebuilt as hand-rolled 18px circles; and **opening a conversation never cleared its unread state on either platform** — `markNewestRead` passed `upTo: message.created_at`, a Postgres timestamptz string that `z.string().datetime()` rejects (so `/messages/read` 400'd) and which, even normalised, truncated below the message's microsecond precision — fixed by dropping `upTo` so the RPC uses `now()`, plus `datetime({ offset: true })` on the schema. Verified on the emulator against the prod DB. **ESLint fixed too:** `apps/web/eslint.config.mjs` used a `FlatCompat` wrapper incompatible with `eslint-config-next@16`, which crashed ESLint outright — rewritten to the native flat configs with the React version pinned (ESLint 10 removed `context.getFilename()`), and `lint:next` re-pointed at `eslint .` (`next lint` is gone in Next 16). ESLint had never actually run here; the ~161-finding pre-existing backlog (mostly `no-explicit-any` and unescaped entities) is demoted to warnings so the command exits 0, and is real debt to triage separately.

> **Revision note (2026-09-06):** Cross-platform fix pass — ticket-purchasing date rules, review-response CRUD, mobile media viewer, no-service booking (branch `fix/purchasing-dates-review-responses-media-booking`). **(1) Ticket-sale window is now stricter and server-authoritative.** New shared helper `@abonten/core/eventPurchaseEligibility` (`resolveOccurrenceState` / `validatePurchaseOccurrence`, unit-tested) is the single source of truth for "can a ticket be sold right now": a ticket may only be sold against a **strictly future** occurrence, so an event that is **currently in progress** (a single-date event past its start, or a multi-date event whose only remaining occurrence is ongoing) is no longer purchasable — previously only a fully-*ended* event was blocked (product decision: walk-up sales are intentionally closed). `validateCheckoutCore` / `registerForFreeEventCore` use it; migration `20260906213323_checkout_rpc_time_guards` moves the same rule **inside** `create_ticket_checkout` (evaluated against `now()`) so a direct RPC call — the function is granted to `authenticated` — can't bypass it. `generateTicket` still issues a ticket if the event ends between payment and fulfilment (payment already taken) but flags `metadata.issued_after_event_end`. Web `EventDateSelector` / `AttendingButton` and mobile `event/[id]` / `buy/[eventId]` / `FreeRsvpCard` recompute the ongoing/ended/next-date state on a 30s tick (`apps/mobile/src/lib/useNowTick`, `AppState`-aware) so a screen left open across an occurrence boundary self-corrects. **(2) Review responses are editable + deletable.** New `@abonten/services/reviews/reviewResponseCore` (`respondTo{Place,Event}ReviewCore` — create OR edit — + `delete{Place,Event}ReviewResponseCore`) is now the single source of truth (`respondToPlaceReviewCore` moved here from `placeBookingsReviewsCore`); trims + rejects empty, caps 500, blocks hidden/removed content and suspended/banned accounts, notifies the reviewer only on the first reply. RLS already permitted the owner/organizer to write **and null** the response columns; migration `20260906214445_review_response_length_guard` adds a DB-level `<=1000` CHECK (the mobile event-review path writes straight through RLS). New web actions `delete{Place,Event}ReviewResponse`; DELETE handler on the mobile place-review route + api-client method; both mobile organizer review screens gain Edit/Delete; mobile event public detail now shows the organizer reply (parity). Admin: `clearReviewResponseCore` (`moderation.remove` + audit) + a "Clear owner/organizer reply" button on the report detail; report target snapshot now includes the response columns. **(3) Shared mobile MediaViewer.** `apps/mobile/src/components/MediaViewer` — one full-screen viewer (pinch-zoom + pan, double-tap, swipe paging, drag-to-dismiss, safe-area chrome, loading spinner + broken-image fallback); `ReviewPhotoStrip` / `PhotoGallery` / `ImageViewer` all route through it. Web `ReviewPhotoLightbox` gained arrow-key nav. **(4) No-service booking.** `requestPlaceBookingCore` now rejects an unpublished / permanently-closed / moderation-hidden place; a serviceless request is still valid (a "general reservation request"). Web `RequestBookingModal` + mobile `BookPlaceSheet` show a "no services available — continue?" prompt (Cancel / Continue) instead of an empty picker when the place lists zero `place_service` rows. All migrations applied live via MCP + `get_advisors` (no new warnings). **(5) Free-RSVP direct-insert bypass closed.** Migration `20260906222054_issue_free_ticket_rpc` adds a `SECURITY DEFINER issue_free_ticket` RPC that does the whole free-RSVP mutation atomically (sales-window re-check against `now()`, free `ticket_type` lookup, atomic 1-unit reserve, ticket + attendance insert); `registerForFreeEventCore` now keeps only QR generation + Cloudinary upload and calls it. `ticket_owner_insert` RLS is **dropped** and `INSERT on public.ticket` **revoked from `authenticated`/`anon`** — nothing needs a client-session ticket insert anymore (paid = `issue_tickets_for_checkout`, free = `issue_free_ticket`, admin/webhook = service role). **(6) Suspended/banned accounts are now enforced.** `setUserStatusCore` revokes every Supabase session on suspend/ban (`auth.admin.signOut` global); the web `updateSession` middleware redirects a signed-in but restricted account off every protected route to a new top-level `/account-restricted` page; `getMobileAuth` returns 403 for a restricted caller (one choke point for every `/api/mobile` route). **(7) Event-detail page banner** ("ended / in progress") was extracted from the server component to a client `EventStatusBanner` that ticks every 30s, so it never lags the CTA on a long-open tab. **Verification:** full integration suite (30 tests incl. the 2 new ones) run green against a local Supabase stack; TypeScript + Biome + `npm run build` for web & admin all pass; **mobile device-verified on an Android emulator** — occurrence-chip gating (past date dimmed + labelled, first future auto-selected), the no-service booking prompt → serviceless form, and the full MediaViewer flow (open, safe-area chrome, progressive load, swipe paging, drag-to-dismiss); a real gesture bug found on device (`MediaViewer` pan swallowed horizontal swipes) was fixed. **Not verified:** MediaViewer pinch-zoom (adb can't synthesise a pinch), the mobile organizer review-response Edit/Delete UI, `useNowTick` real boundary transitions, the live Paystack money path, and iOS.

---

## 1. Project Purpose & Overview

**Confirmed**
- App name (from metadata): "Abonten Hub | Connecting people to experiences" ([src/app/layout.tsx](src/app/layout.tsx)).
- It is an event discovery and ticketing platform. Users can browse/search events, view event detail pages, buy tickets (with QR codes and PDF/email receipts), and organizers can create events, manage attendance, and set up payout accounts (Mobile Money or Bank).
- Location data strongly targets Ghana: default country code `"GH"` in [src/proxy.ts](src/proxy.ts), Ghanaian place names in [cache/*.json](cache), Hubtel (Ghanaian SMS/payment provider) integration, GHS-oriented mobile money fields.

**Needs Investigation**
- No product requirements document exists — [PRD.md](PRD.md) only contains "Coming Soon...".
- Business model (free platform, commission on tickets, paid resource promotion) — the generic Membership/Plans subscription product was removed 2026-08-26 (see the revision note above); the current purchasable product is paid Event/Place promotion (§18, §20), but the actual pricing/business terms behind it are not documented in-repo beyond the seeded tier tables.

---

## 2. Tech Stack

**Confirmed** (from [package.json](package.json))
- Framework: Next.js **16.3.0**, App Router, `next dev --turbopack`, `output: "standalone"` build ([next.config.ts](next.config.ts)).
- UI: React **19.2.8** / react-dom 19.2.8.
- Language: TypeScript, `strict: true` ([tsconfig.json](tsconfig.json)).
- Styling: Tailwind CSS 3.4, `tailwindcss-animate`, `tailwind-scrollbar-hide`, shadcn/ui ("new-york" style, see [components.json](components.json)), Radix UI primitives (`label`, `popover`, `slider`, `slot`).
- Forms: `react-hook-form` 7 + `@hookform/resolvers` (zod resolver) + `zod` 3.
- Data/cache: `@tanstack/react-query` 5 (provider wired app-wide; adoption is partial — see §11).
- Backend/DB/Auth: `@supabase/supabase-js` + `@supabase/ssr`.
- Media: `cloudinary`, `@cloudinary/react`, `@cloudinary/url-gen`, `next-cloudinary`, `react-image-crop`, `html2canvas`.
- Documents/QR: `qrcode`, `jspdf`, `@react-pdf/renderer`.
- Email: `resend`, `react-email` / `@react-email/components`.
- Maps/location: `@react-google-maps/api`.
- SMS/OTP: direct REST calls to Hubtel's SMS API (Ghana; Abonten makes the code, §53) and Twilio Verify (other markets); no SMS SDK dependency.
- i18n: `next-intl` (active — see §16 revision note).
- Tooling: Biome (lint/format, primary linter per [biome.json](biome.json)), ESLint (`eslint-config-next`, secondary), Lefthook (git hooks, pre-commit runs Biome — [lefthook.yml](lefthook.yml)).
- Deployment: multi-stage Docker build ([Dockerfile](Dockerfile)) — base → prod-builder → prod-runner (Next standalone output) / dev stage; `compose.yaml`, `docker-compose.override.yml`, `docker-compose.prod.yml` also present.

---

## 3. Application Architecture

**Confirmed**
- Single Next.js App Router monolith. No separate deployed backend service — `apps/web` **is** the backend, by design (modular monolith).
- **Business logic lives in the framework-free `@abonten/services` package** (`packages/services/src/<domain>/`), the single source of truth: `(supabase, userId, input) => { status, message?, data? }`. Two thin transports consume it — web **Server Actions** (`apps/web/src/actions/**`, cookie session) and the **mobile HTTP API** (`apps/web/src/app/api/mobile/**` route handlers, Bearer JWT via `getMobileAuth`, typed by `@abonten/api-client`). `apps/mobile` never imports `@abonten/services`; it calls the HTTP API plus direct `supabase.*` for RLS-safe class-A reads. Full picture, incl. the A/B/C operation classification and the M1/S2 security changes: [docs/architecture/shared-backend.md](docs/architecture/shared-backend.md). (Established on `feat/shared-backend-architecture`, 2026-09-02.)
- Data mutations/reads for app logic go through those **Server Actions** (`"use server"` files in [src/actions/](src/actions)) called directly from client/server components — not a REST/GraphQL layer for the web app. Non-trivial actions are thin wrappers over an `@abonten/services` function.
- Route handlers under `src/app/api/` that are NOT `/api/mobile/**` (HTTP-semantics cases — webhooks/uploads/proxying, not general CRUD):
  - [src/app/api/geocode/route.ts](src/app/api/geocode/route.ts)
  - [src/app/api/upload-profile-picture/route.ts](src/app/api/upload-profile-picture/route.ts)
  - [src/app/api/user-profile/route.tsx](src/app/api/user-profile/route.tsx)
  - `apps/web/src/app/api/notifications/deliver/route.ts` — called only by the `notification-delivery` pg_cron job (token check) to send reward pushes and emails (§27.10).
  - `apps/web/src/app/api/notifications/unsubscribe/route.ts` — RFC 8058 one-click unsubscribe (POST only) from a reward email's `List-Unsubscribe` header (§27.11).
- Auth/session refresh + coarse route protection happens in [src/proxy.ts](src/proxy.ts) (Next.js 16's renamed `middleware.ts` — confirmed via `git show` of the "Project upgrade from next js 15 to 16" commit, which did a literal `middleware.ts → proxy.ts` rename).
- Every sensitive Server Action re-verifies `supabase.auth.getUser()` itself, in addition to the proxy-level check (defense in depth).
- Supabase is accessed through three separate client factories, each for its execution context:
  - [src/config/supabase/client.ts](src/config/supabase/client.ts) — browser client (`createBrowserClient`), used in client components/hooks.
  - [src/config/supabase/server.ts](src/config/supabase/server.ts) — server/RSC/Server Action client (`createServerClient` + `next/headers` cookies).
  - [src/config/supabase/middleware.ts](src/config/supabase/middleware.ts) — middleware client (`updateSession`) used by `proxy.ts`.
- No generated Supabase database types exist in the repo (no `database.types.ts` or similar). Query results are manually typed / cast (e.g. `as unknown as TicketWithEvent[]` in [src/actions/generateTicket.ts](src/actions/generateTicket.ts) and [src/actions/validateCheckout.ts](src/actions/validateCheckout.ts)).

---

## 4. Folder Structure

```
src/
  app/                     Routes only (App Router)
    (landing)/             Public marketing/landing route group
    (pages)/               Main authenticated-app shell (header/footer/mobile nav layout)
      (settings)/          Settings route group + its own layout
      (transactions)/      Transactions route group + its own layout
      (userPage)/           /user/[username]/* route group + its own layout
      around-you/, auth/, events/, manage/, plans/ (redirect-only, see revision note), search/, user-account/, wallet/
    api/                   geocode, upload-profile-picture, user-profile route handlers
    layout.tsx, globals.css
  actions/                 ~50 "use server" Server Actions — the app's data/mutation layer
  components/
    atoms/ molecules/ organisms/ ui/ lib/   Shared UI, atomic-design layered; ui/ = shadcn primitives
  config/supabase/         client.ts, server.ts, middleware.ts
  context/                 authContext/authProvider (session/user/loading)
  providers/               ReactQueryProvider
  hooks/                   useCountries, useUserLocation, useUserProfile
  services/                authService (Supabase auth + Hubtel OTP calls), googleApi, restCountriesApi
  data/                    Static/dummy data + local lookup tables (languages, plans, event categories, etc.)
  types/                   Hand-written TypeScript types (no DB-generated types)
  i18n/                    next-intl routing/navigation/request config (active — see §16)
  events/, wallet/, settings/, userAccount/, landingPage/
                           Feature-specific atomic-design folders (atoms/molecules/organisms/templates),
                           separate from the shared src/components tree
  utils/                   Helpers: zod schemas (eventSchema, receivingAcountSchema), slug/code generators,
                           geocoding, share URLs, network-provider data, etc.
messages/en.json           next-intl message catalogue (active — see §16)
cache/*.json               Precomputed per-locality "daily event" JSON snapshots
```

**Note:** the folder was `src/landing Page` (literal space) until 2026-09-15; it is now `src/landingPage`.

**Needs Investigation**
- How/whether `cache/*.json` files are regenerated (no cron job or generation script was found in this pass).

---

## 5. Major Features (confirmed via route tree + actions)

- **Event discovery**: landing page, `/events`, `/events/location/[location]` (+ `explore/[type]`, `explore/similar-events`), `/search`, `/search/[searchTitle]`, `/around-you`.
- **Event detail & purchase**: `/events/[eventCode]`.
- **Event creation/management** (organizer side): `/manage/my-events`, `/manage/attendance/attendance-list`, `/manage/attendance/event-list`; actions `postEvent`, `deleteEvent`, `cancelEvent`, `getOrganizerEvents`.
- **Organizer Dashboard**: `/manage/dashboard` — cross-event overview (gross sales, tickets sold/registrations, active events, sales timeline chart, event performance ranking, upcoming events, needs-attention rules, recent activity), distinct from the single-event `EventAnalyticsDashboard` on `/manage/attendance/attendance-list`. Aggregation happens in six Postgres RPCs (`get_organizer_dashboard_overview`, `..._sales_timeline`, `..._event_performance`, `..._upcoming_events`, `..._needs_attention`, `..._recent_activity` — `supabase/migrations/20260816230724_add_organizer_dashboard_analytics.sql`), each scoped to `auth.uid()` internally (no organizer-id parameter accepted anywhere) and restricted to the organizer's `published` events; actions in `src/actions/getOrganizer{DashboardOverview,SalesTimeline,EventPerformance,UpcomingEvents,NeedsAttention,RecentActivity}.ts`. Nav link gated on actual organizer status (`useIsOrganizer()` in `src/hooks/useCurrentUser.ts`, wired from the previously-disabled `getUserEventRole` action) rather than "any signed-in user" like My Events/Manage Attendance. Not the same concept as `/transactions` (that page is the signed-in user's own payment/purchase history as a buyer — see below — organizer gross sales are a separate query against `ticket_checkout.total_price WHERE status='paid'`, scoped by event ownership, not by buyer `user_id`).
- **Ticketing**: `validateCheckout` → `generateTicket` (QR-coded tickets), `cancelUserTicket`, `issueRefund`, `getTickets`, `getUserAttendingEvents`, ticket PDF (`TicketModal.tsx`, via `html2canvas`+`jspdf`) and email (`ticketPurchaseNotification`, `TicketPurchaseEmailTemplate.tsx`).
- **Check-in**: `checkInTicketCore` flips a ticket `active ↔ used` (organizer-scoped, 403 unless the caller owns the event). It now accepts **either** the ticket UUID (the attendee-list toggle on web + mobile) **or** the `TKT-XXXXXXXX` code (2026-09-06). Mobile added a **camera QR scanner** — `apps/mobile/src/components/organizer/TicketScannerSheet.tsx` (`expo-camera` `CameraView` + `useCameraPermissions`), opened from the organizer attendee screen; it parses the `TKT-…` code out of the scanned QR (`JSON.stringify("<base>/verify/<code>")`) and calls the same check-in path. `expo-camera@~57.0.4` + its config plugin were added — **needs a dev-client / EAS rebuild** before it runs on device. Web still has manual list check-in only. Note: the `<base>/verify/<code>` URL the QR encodes has no matching web route (pre-existing — scanning it in a generic reader 404s; only the in-app scanner uses it).
- **Promo codes**: `getPromoCode`, `InsertPromoCodeUsage`.
- **User profile & social**: `/user-account`, `/user-account/[username]`, `/(userPage)/user/[username]/{favorites,posts,reviews,places,bookings}`; actions `getUserDetails`, `getUserProfileDetails`, `updateUserDetails`, `getUserPosts`, `getUserFavoritePosts`, `getUserReviews`, `postReview`, `getUserRating`, `getUserHighlights`, `uploadHighlight`. **`bookings` + `favorites` are private/self-scoped** — the underlying actions ignore `:username` and always read the signed-in viewer's own rows; both pages `notFound()` when `:username` isn't yours (added 2026-09-06) so the URL can't render your data under someone else's name. `posts` / `places` / `reviews` are genuinely per-username public views.
- **Social scope — what does NOT exist** (verified 2026-09-06, no tables and no code): there is **no post-comment or reaction/like system**. User-generated content is (a) **highlights** — story-style photo/video, with owner delete + viewer report; and (b) **reviews** — event/place/user reviews with a single owner reply and viewer report. "Replies" in the product = the review owner-response only. If threaded comments or reactions become a requirement they are net-new (schema + service + UI), not a wiring gap.
- **Favorites**: `addEventToFavorite`, `removeEventFromFavorite`, `checkIfEventIsFavorited` (React Query optimistic update per recent commit history).
- **Wallet / saved payment methods**: `/wallet` — independent of checkout, lists/adds/removes the user's saved payment methods (`payment_method` table) via `getUserPaymentMethods`/`addPaymentMethod`/`removePaymentMethod`/`setDefaultPaymentMethod`; components `WalletManager`, `PaymentMethodCard`, `AddMomoWallet`, `AddBankCard`, `AddPaymentMethodPopup`. Only non-sensitive display data is stored in `payment_method.details` (network/brand, last 4 digits, expiry, label) — no full card number/CVV/PIN/mobile-money number ever touches this app's own storage. **Correction: Paystack itself is the tokenization provider** for bank cards — `AddBankCard.tsx` runs a real GHS 1 Paystack charge (`initCardVerification`/`confirmCardVerification.ts`) to obtain a reusable Paystack authorization code, which is what's actually stored and later charged against; the GHS 1 is refunded immediately. Mobile money wallets are saved as display data only (no verification charge). Distinct from the separate `wallet` table (a cash/store-credit balance concept, unused by the app). Payout accounts (organizer side) remain a separate concept — `postEvent` inserts into `receiving_account` (Mobile Money or Bank).
- **Checkout / order basket**: `/checkout`, `/checkout/[checkoutId]` (moved from `/wallet/[checkoutId]` — see §16 item 18) — the pending-checkout "basket" (`PendingCheckoutsBasket`) and single-session order summary/payment step, shared by ticket and subscription checkout via `PaymentMethodSelector`.
- **Subscriptions/plans**: removed 2026-08-26 (see the revision note above) — `/plans` and `/settings/membership` are now thin redirects to `/settings/overview`, and the `subscription`/`subscription_checkout`/`subscription_plan` tables are no longer written to by the application, though they remain in the schema for historical transaction reads.
- **Transactions**: `/transactions` — redesigned 2026-08-17 into an analytics overview (period-filterable stat tiles: Total/Successful/Pending/Failed/Tickets Purchased/Subscriptions + Amount Spent, DB-aggregated) plus an independently-paginated history list, `/transactions/[kind]/[id]` (`kind` = `ticket`|`subscription`) for detail. **Sourced from `ticket_checkout`/`subscription_checkout`, not the `transaction` table** — see §7.6 discrepancy #2: nothing in this codebase ever inserts a `transaction` row, so the page that used to read from it (`/transactions/[transactionId]`, `/transactions/date/[date]`, actions `getUserTransactions`/`getTransactionsByDate`/`getTransactionById`) was always empty and has been removed. New actions: `getUserTransactionSummary` (RPC `get_user_transaction_summary`), `getUserTransactionHistory` (RPC `get_user_transaction_history`, a `UNION ALL` merge of both checkout tables with SQL-side keyset pagination), `getUserTransactionDetail`. RPCs + `(user_id, created_at, id)` indexes on both checkout tables added in `supabase/migrations/20260817090000_add_user_transaction_history_analytics.sql`. User/attendee view only — no organizer-facing transactions view exists (organizer revenue stays on `/manage/dashboard`, a separate feature). **Correction (2026-08-27): refund tracking is implemented, not a stub** — `issueRefund.ts` calls Paystack's real refund API and records the result via the `record_refund_hold` RPC (see §21/§16 item 5), and a cancelled paid ticket's transaction moves to `refund_pending`/`refunded` rather than staying misreported as a successful transaction.
- **Settings**: `/settings`, `/settings/edit-profile`, `/settings/language`, `/settings/membership` (redirect only, see revision note above), `/settings/overview`, `/settings/security`, `/settings/switch-appearance`.
- **Auth**: `/auth/signin`.
- **Avatar/media management**: direct-to-Cloudinary upload with progress (`getAvatarUploadSignature` + `uploadToCloudinary.ts`, mirroring the review-photo/highlight upload pipeline), `saveAvatarToSupabase`, `ImageCropper.tsx`, `AvatarUploadModal.tsx`, `AvatarUploadButton.tsx`, `useAvatarUpload.ts`.

---

## 6. Routes / Pages (full list, verified via filesystem)

```
(landing)/                                         /
(pages)/(settings)/settings/                       /settings
(pages)/(settings)/settings/edit-profile           /settings/edit-profile
(pages)/(settings)/settings/language               /settings/language
(pages)/(settings)/settings/membership             /settings/membership (redirects to /settings/overview)
(pages)/(settings)/settings/overview               /settings/overview
(pages)/(settings)/settings/security               /settings/security
(pages)/(settings)/settings/switch-appearance      /settings/switch-appearance
(pages)/(transactions)/transactions                /transactions
(pages)/(transactions)/transactions/[kind]/[id]    /transactions/:kind/:id
(pages)/(userPage)/user/[username]/favorites       /user/:username/favorites
(pages)/(userPage)/user/[username]/posts           /user/:username/posts
(pages)/(userPage)/user/[username]/reviews         /user/:username/reviews
(pages)/around-you                                 /around-you
(pages)/auth/signin                                /auth/signin
(pages)/events                                     /events
(pages)/events/[eventCode]                         /events/:eventCode
(pages)/events/location/[location]                 /events/location/:location
(pages)/events/location/[location]/explore/[type]  /events/location/:location/explore/:type
(pages)/events/location/[location]/explore/similar-events /events/location/:location/explore/similar-events
(pages)/manage/attendance/attendance-list          /manage/attendance/attendance-list
(pages)/manage/attendance/event-list               /manage/attendance/event-list
(pages)/manage/dashboard                           /manage/dashboard
(pages)/manage/my-events                           /manage/my-events
(pages)/plans                                      /plans (redirects to /settings/overview)
(pages)/search                                     /search
(pages)/search/[searchTitle]                       /search/:searchTitle
(pages)/user-account                               /user-account
(pages)/user-account/[username]                    /user-account/:username
(pages)/wallet                                     /wallet
(pages)/checkout                                   /checkout
(pages)/checkout/[checkoutId]                      /checkout/:checkoutId
api/geocode                                        /api/geocode
api/upload-profile-picture                         /api/upload-profile-picture
api/user-profile                                   /api/user-profile
```

**Needs Investigation**
- `/user-account/[username]` and `/(userPage)/user/[username]/*` both exist as separate route trees for a user's profile — the relationship/difference between these two was not confirmed (possibly one is legacy, or they serve different purposes such as "my account" vs. "public profile").

---

## 7. Database / Supabase Structure

**Source of truth**: [supabase/migrations/20260810084821_remote_schema.sql](supabase/migrations/20260810084821_remote_schema.sql), pulled directly from the live Supabase project on 2026-08-10 (`supabase db pull`). Everything in this section is read from that file, not inferred from application code. Where the application code (as documented in §6–§9 of this file previously) disagrees with this real schema, it is called out explicitly under **"⚠️ Discrepancies with application code"** at the end of this section — that is now the authoritative discrepancy list; treat any earlier version of this document's guesses as superseded.

### 7.1 Extensions, roles, sequences

- Extensions installed: `citext`, `pg_prewarm`, `postgis`, `pg_cron`.
- `pg_graphql` is explicitly **dropped** (`DROP EXTENSION pg_graphql;`) — the project does not expose a GraphQL API; only PostgREST (REST) is available, consistent with the app never using GraphQL.
- A custom role `supabase_privileged_role` is created and granted to `postgres`. No further use of this role appears in the migration — its purpose could not be determined from this file.
- Default privileges: `postgres` grants `DELETE, INSERT, SELECT, UPDATE` on all tables (and matching sequence/routine grants) to **all three** of `anon`, `authenticated`, and `service_role` at the schema level, and every individual `CREATE TABLE` is followed by an explicit `GRANT ALL ... TO anon/authenticated/service_role`. **This was significant as pulled (2026-08-10) because no RLS existed yet to narrow these grants — see the updated RLS note below: RLS was enabled on most tables on 2026-08-25, which is what actually restricts row access today, not these grants.**
- Three smallint sequences back small lookup tables: `subscription_plan_id_seq`, `transaction_status_id_seq`, `user_status_id_seq`.

### 7.2 Tables (verified from `CREATE TABLE` statements)

| Table | Partitioning | Notes |
|---|---|---|
| `event` | — | Core event record. See columns below. |
| `event_occurrence` | — | One-to-many child of `event` for specific-date events. |
| `event_media` | HASH(`event_id`) | **No partitions defined in this migration** — see §7.5. |
| `event_share` | RANGE(`shared_at`) | **No partitions defined** — see §7.5. |
| `favorite` | HASH(`user_id`), 4 partitions (`favorite_p1`..`p4`) | Fully partitioned and usable. |
| `highlight` | — | User highlights/stories media. |
| `media_audit` | RANGE(`performed_at`) | **No partitions defined** — see §7.5. |
| `notification` | — | **New** (migration `20260823090000_add_notifications.sql`, Places Phase 2 Milestone 1). One general-purpose row per notification (`user_id → user_info` CASCADE, `type`, `title`, `body`/`link` nullable, `read_at` nullable). Indexed on `(user_id, created_at desc)` plus a partial index on unread rows. RLS was enabled on this table by `20260825105625_enable_rls_social_batch4.sql` (2026-08-25) — see the RLS note below. See §19. |
| `payment_method` | HASH(`user_id`), 4 partitions (`payment_method_p0`..`p3`) | **Resolved 2026-08-16** (migration `20260816150312_add_wallet_and_payment_attempt.sql`): partitions added, plus `status` (`active`/`removed`, soft-delete) and `updated_at` columns, and a partial unique index enforcing one default *active* method per user. Now the backing table for `/wallet`'s saved-payment-methods feature — see §5. |
| `payment_attempt` | — | **New** (same migration). Separates "an attempt to pay" from the checkout it pays for (`ticket_checkout` session via `checkout_session_id`, or `subscription_checkout` via `subscription_checkout_id` — exactly one required) and the `payment_method` used. Lifecycle `status`: `initiated/pending/processing/succeeded/failed/cancelled/refunded`. (The related `transaction.status` enum separately gained a `refund_pending` value via `20260819090000_transaction_refund_pending_status.sql` — that migration doesn't touch `payment_attempt` itself.) **Resolved 2026-08-27**: Paystack drives `payment_attempt.status` to `succeeded`/`failed` for real via `finalizePaystackPayment.ts` (called by both client-side verification and the webhook) — see §16 item 5/18. |
| `promo_code` | — | |
| `promo_code_usage` | — | Composite PK (`promo_code_id, user_id, event_id`). |
| `receiving_account` | — | Organizer payout details (Mobile Money or Bank). |
| `review` | RANGE(`created_at`), 5 monthly partitions covering **June 2025 – October 2025 only** | See §7.5 — no partition exists for the current system date. |
| `story` | RANGE(`created_at`) | **No partitions defined** — see §7.5. Not referenced anywhere in app code. |
| `subscription` | — | One row per user (`UNIQUE(user_id)`). |
| `subscription_checkout` | — | |
| `subscription_plan` | — | `id` is `smallint`, `name` is the natural key other tables reference. |
| `device_token` | — | **New** — applied **via Supabase MCP** (project `sderrexhawjbmsugndcq`, migration `add_device_token_for_push`), **not a `supabase/migrations/*` file**, for the mobile app's push notifications. One row per (device, user): `user_id → auth.users` CASCADE, `token` (Expo push token, `UNIQUE`), `platform` (`ios`/`android` check), `created_at`, `last_seen_at`. `device_token_user_id_idx` on `user_id`. RLS enabled, one `FOR ALL` owner policy (`auth.uid() = user_id`). Written only by `apps/web/src/app/api/mobile/devices/*` (service-role, behind a Bearer identity check) and read by the server-side push sender. See `docs/mobile/06` §5.10. |
| `event_reminder` | — | **New** — migration `20260904090000_add_event_reminder_table.sql`, also applied live via Supabase MCP (migration `add_event_reminder_table`), for the mobile app's cross-device event reminders. `(user_id → auth.users CASCADE, event_id → event CASCADE)` composite PK, `offsets integer[]` (chosen lead-times in minutes-before-start), `created_at`/`updated_at`. Indexes on `user_id` and `event_id`. RLS enabled, one owner-only `FOR ALL` policy. Web has no reminder UI — this is read/written only by the mobile app via **direct RLS-scoped CRUD** (`apps/mobile/src/features/reminders/reminderSync.ts`), same class-A pattern as `favorite`. The actual notification firing is a device-local `expo-notifications` schedule; this row only stores *which* offsets the user picked so another device can re-arm its own. See `docs/mobile/10` WP-M. |
| `ticket` | — | |
| `ticket_checkout` | — | |
| `ticket_type` | — | |
| `transaction` | — | Payment record; see §7.5. `flutterwave_txn_id` was renamed to `paystack_reference` 2026-08-18 (migration `20260818120000_transaction_table_paystack.sql`) — Paystack is the finalized/only payment gateway, and the table was empty (0 rows) so this was a pure rename. RLS added (`auth.uid() = user_id`). |
| `transaction_status` | — | Small lookup table (`id`, `name`); not referenced by any FK in the schema and not queried by app code. |
| `user_image_history` | HASH(`user_id`), 4 partitions (`user_image_history_0`..`3`) | Fully partitioned and usable. |
| `user_info` | — | Public profile row, 1:1 with `auth.users`. |
| `user_status` | — | Small lookup table backing `user_info.status_id`. |
| `wallet` | HASH(`user_id`) | **No partitions defined** — see §7.5. Not referenced anywhere in app code. |

**Views**:
- `user_profile_details` — aggregates `user_info` with counts from `event` (as organizer), `favorite`, and average `review.rating`. This is the real object; see discrepancy #1 below.
- `wallet_public` — a "safe" view over `wallet` that exposes `id, user_id, currency, created_at, updated_at` but **omits `balance`** — clearly designed so `balance` is never read through this view.

### 7.3 Key columns (verified, only columns relevant to app behavior are listed — see the migration file for the full column list of every table)

- **`event`**: `id` (uuid PK), `organizer_id` (uuid, FK → `user_info.id`, `ON DELETE CASCADE`), `event_category` (text, **required**), `event_type`, `title`, `slug` (unique), `description` (≤2000 chars, CHECK), `location` (`geography(Point,4326)`, **required**, PostGIS), `address` (jsonb, required), `website_url`, `capacity` (CHECK `> 0` if set), `flyer_public_id` (required, CHECK regex `^[a-z0-9_/-]+$`), `flyer_version`, `starts_at`, `ends_at` (CHECK `ends_at > starts_at`), `status` (varchar(10), **default `'draft'`**, CHECK one of `draft/published/canceled/completed`), `created_at`, `event_code` (unique, required), `require_registration` (boolean, default false). GiST index `idx_event_geo` on `location` for proximity search.
- **`event_occurrence`**: `id`, `event_id` (FK CASCADE), `starts_at`, `ends_at` (CHECK `ends_at > starts_at`).
- **`ticket_type`**: `id`, `event_id` (FK CASCADE), `type` (free text — organizer-defined, no CHECK by design), `price` (numeric, CHECK `>= 0` since 2026-09-04), `quantity` (integer, CHECK `>= 0` since 2026-09-04), `available_from`, `available_until`, `currency` (free text), `created_at`.
- **`ticket_checkout`**: `id`, `user_id` (FK, `ON DELETE SET NULL`), `event_id` (FK CASCADE), `ticket_type_id` (FK `ON DELETE RESTRICT`), `quantity` (CHECK `> 0`), `unit_price`, `promo_code`, `discount` (default 0), `total_price`, `status` (default `'pending'`, **no CHECK constraint** on allowed values), `created_at`, `updated_at`, `checkout_session_id` (uuid, no uniqueness constraint).
- **`ticket`**: `id`, `user_id` (FK CASCADE), `transaction_id` (FK → `transaction.id`, **`ON DELETE CASCADE`** — deleting a transaction deletes its tickets), `seat_number`, `status` (default `'active'`, CHECK one of `active/used/expired/cancelled`), `qr_public_id` (required, CHECK regex), `qr_version` (required), `issued_at`, `expires_at` (required), `used_at`, `metadata` (jsonb), `created_at`, `updated_at`, `ticket_type_id` (FK CASCADE, required), `ticket_code` (text, nullable, partial unique index `ticket_ticket_code_key` since 2026-09-04). Indexes on `user_id`, `status`, `transaction_id`, `ticket_type_id`, `ticket_checkout_id`, `occurrence_id`.
- **`attendance`**: `id`, `user_id` (FK → `user_info`), `event_id` (FK CASCADE), `ticket_type_id` (FK, nullable), `status` (default `'attending'`, CHECK one of `attending/cancelled`), `number_of_tickets` (CHECK `>= 1`), `for_someone_else` (boolean), `name`, `email`, `phone`, `created_at`, `ticket_id` (FK → `ticket.id`, nullable).
- **`promo_code`**: `id` (default `gen_random_uuid()`), `event_id` (FK CASCADE, nullable), `promo_code` (text, **nullable**, unique), `discount_percentage` (integer, CHECK 0–100 since 2026-09-04), `expires_at`, `max_uses`, `times_used` (default 0), `is_active` (default true — a static flag; the DB has no trigger to flip it automatically when `expires_at` passes), `created_at`.
- **`promo_code_usage`**: composite PK `(promo_code_id, user_id, event_id)`, FKs to `promo_code` (CASCADE) and `user_info` (no cascade specified — implicit RESTRICT).
- **`receiving_account`**: `id`, `user_id` (FK CASCADE), `event_id` (FK CASCADE, nullable), `full_name`, `email`, `payment_option` (CHECK `'Mobile Money'` or `'Bank'`), `phone`, `network_service_provider`, `bank_name`, `bank_branch`, `bank_account_number`, `created_at`.
- **`transaction`**: `id`, `user_id` (FK CASCADE), `full_name`, `email`, `phone_number` (nullable as of 2026-08-18 — this app never collects a general phone number for a user), `reason` (CHECK `'Ticket_Purchase'` or `'Plan_Purchase'`), `amount` (numeric(15,2)), `currency` (varchar(3), **default `'USD'`**), `status` (CHECK one of `successful/pending/failed/refunded`), `payment_method`, `payment_gateway_response` (jsonb), **`paystack_reference` (text, `NOT NULL`, `UNIQUE` — renamed from `flutterwave_txn_id` 2026-08-18)**, `transaction_date`, `created_at`, `updated_at`, `metadata` (jsonb). RLS enabled (`auth.uid() = user_id`). See discrepancy #2 below.
- **`subscription`**: `id`, `user_id` (FK CASCADE, **unique — one subscription per user**), `plan_id` (FK → `subscription_plan.id`, CASCADE), `start_date`, `end_date` (CHECK `end_date > start_date`), `events_used`, `stories_used`, `transaction_id` (FK → `transaction.id`, nullable, no cascade — implicit RESTRICT).
- **`subscription_plan`**: `id` (smallint), `name` (unique, referenced by name — not by id — from `subscription_checkout`), `price` (CHECK `>= 0`), `duration` (interval), `max_events` (CHECK `>= 0`), `max_stories` (CHECK `>= 0`), `highlight_delay` (interval), `retention` (interval, required), `highlight_window` (interval, required).
- **`subscription_checkout`**: `id`, `user_id` (FK CASCADE, nullable), `subscription_plan_name` (FK → `subscription_plan.name`, `ON DELETE RESTRICT`), `promo_code`, `discount` (default 0), `unit_price`, `total_price`, `status` (default `'pending'`), `created_at`, `completed_at`.
- **`user_info`**: `id` (uuid, PK, FK → `auth.users.id` `ON DELETE CASCADE`), `status_id` (smallint, FK → `user_status.id`, default 1), `username` (**`citext`** — case-insensitive, unique, CHECK regex `^[a-z0-9_]{3,30}$` applied case-insensitively), `full_name`, `avatar_public_id` (CHECK regex, 3–100 chars), `avatar_version`, `bio` (CHECK `<= 500` chars), `updated_at` (default now), `website`. **There is no `email`, `phone`, `displayName`, `createdAt`, or `lastSignInAt` column on this table** — see discrepancy #3.
- **`user_image_history`**: `user_id`, `public_id` (CHECK regex), `version`, `transformation`, `created_at`. PK is `(user_id, version)`.
- **`highlight`**: `id`, `user_id` (FK CASCADE), `content`, `media_url` (CHECK starts with `http(s)://`), `created_at`, `media_type` (CHECK one of `image/video/audio`), `thumbnail_url`, `media_duration`, `group_id` (required).
- **`review`**: `id`, `reviewer_id` (FK → `user_info`, CASCADE), `reviewed_id` (FK → `user_info`, CASCADE — i.e. a review targets a *user*, e.g. an organizer, not directly an event row via FK), `rating` (smallint, CHECK 1–5), `comment` (CHECK `<= 500` chars), `status` (default `'pending'`, CHECK one of `pending/approved/rejected`), `created_at`, `title` (required). PK is `(id, created_at)` because the table is range-partitioned.
- **`wallet`**: `id`, `user_id` (FK CASCADE), `balance` (numeric(15,2), default 0, CHECK `>= 0`), `currency` (varchar(3), required), `created_at`, `updated_at`. PK is `(id, user_id)`.
- **`payment_method`**: `id`, `user_id` (FK CASCADE), `method_type` (varchar(50)), `details` (jsonb), `is_default` (boolean, default false), `created_at`. PK is `(id, user_id)`.

### 7.4 Confirmed relationships (foreign keys, from the migration file — supersedes any relationship previously guessed from `select()` embed syntax)

- `event.organizer_id → user_info.id`
- `event_occurrence.event_id → event.id`
- `event_media.event_id → event.id`
- `event_share.event_id → event.id`, `event_share.user_id → user_info.id`
- `favorite.event_id → event.id`, `favorite.user_id → user_info.id`
- `attendance.event_id → event.id`, `attendance.user_id → user_info.id`, `attendance.ticket_type_id → ticket_type.id`, `attendance.ticket_id → ticket.id`
- `ticket_type.event_id → event.id`
- `ticket.ticket_type_id → ticket_type.id`, `ticket.user_id → user_info.id`, `ticket.transaction_id → transaction.id`
- `ticket_checkout.event_id → event.id`, `ticket_checkout.ticket_type_id → ticket_type.id`, `ticket_checkout.user_id → user_info.id`
- `promo_code.event_id → event.id`
- `promo_code_usage.promo_code_id → promo_code.id`, `promo_code_usage.event_id → event.id`, `promo_code_usage.user_id → user_info.id`
- `receiving_account.event_id → event.id`, `receiving_account.user_id → user_info.id`
- `review.reviewer_id → user_info.id`, `review.reviewed_id → user_info.id`
- `subscription.plan_id → subscription_plan.id`, `subscription.user_id → user_info.id`, `subscription.transaction_id → transaction.id`
- `subscription_checkout.subscription_plan_name → subscription_plan.name`, `subscription_checkout.user_id → user_info.id`
- `transaction.user_id → user_info.id`
- `wallet.user_id → user_info.id`
- `payment_method.user_id → user_info.id`
- `highlight.user_id → user_info.id`
- `story.user_id → user_info.id`
- `media_audit.user_id → user_info.id`
- `user_image_history.user_id → user_info.id`
- `user_info.id → auth.users.id`, `user_info.status_id → user_status.id`

### 7.5 Functions, triggers, and operational risks (confirmed)

- **`create_user_info_if_not_exists()`** — `SECURITY DEFINER` trigger function, attached via trigger `on_auth_user_created` (`AFTER INSERT ON auth.users`). Automatically creates a `user_info` row whenever a new Supabase Auth user is created, deriving `username` from `full_name`/`email`/`phone` metadata (sanitized to `[a-zA-Z0-9_]`, truncated to 20 chars) and `status_id = 1`. **This confirms account provisioning is fully automatic on sign-up** — the app never needs to (and does not) manually insert into `user_info` after auth.
- **`get_filtered_events(...)`**, **`get_nearby_events(...)`**, **`get_similar_events(...)`** — PostGIS-powered RPC functions doing filtering/proximity search server-side. **Confirmed used by the app**: `getQueriedEvents.ts` calls `supabase.rpc("get_filtered_events", ...)`, `getNearByEvents.tsx` calls `get_nearby_events`, `getSimilarEvents.ts` calls `get_similar_events`. Parameter names/order match what these actions pass. This is a correct, verified alignment between app and DB.
- **`log_user_changes()`** — a trigger function that inserts into a table called `audit_log` on `NEW` row changes. **`audit_log` is never created anywhere in this migration**, and no `CREATE TRIGGER` in the file attaches `log_user_changes` to any table. This function is effectively orphaned in the pulled schema: if it were invoked, it would fail with "relation audit_log does not exist." It may be dead/leftover, or the attaching trigger and `audit_log` table exist outside what was captured — unconfirmed.
- **`pg_cron`** extension is installed, but **no `cron.schedule(...)` calls appear anywhere in this migration** — no scheduled jobs are defined in the pulled schema. Its presence suggests scheduled jobs were planned or exist outside this dump (e.g. managed via the Supabase dashboard, which `db pull` does not always capture into schema SQL).
- **No Row Level Security policies exist anywhere in this file** — there is no `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` and no `CREATE POLICY` statement for any table. Combined with the schema-wide `GRANT ALL` to `anon`/`authenticated` noted in §7.1, this means (as captured in this migration) database-level access control is **not** enforced by Postgres/RLS — it relies entirely on the application layer (every Server Action re-checking `auth.getUser()`, as documented in §8/§9) and on PostgREST only being reachable with the anon/authenticated keys the app controls. This is a significant finding for anyone reasoning about security: **if this dump reflects the real remote state, any client with the anon key could theoretically read/write these tables directly (bypassing Server Actions) unless RLS is enabled elsewhere and simply wasn't captured by the pull.** This should be verified directly in the Supabase dashboard before relying on it either way.
- **Partition coverage gaps (verified by counting `CREATE TABLE ... PARTITION OF` statements per parent):**
  - `favorite` and `user_image_history` (both `HASH`) have their full set of partitions defined and are usable.
  - `event_media`, `payment_method`, `wallet` (all `HASH`) have **zero partitions defined** in this migration. A hash-partitioned table with no partitions cannot accept any row — inserts would fail with a "no partition of relation found for row" error unless partitions exist outside this dump.
  - `story`, `event_share`, `media_audit` (all `RANGE`) also have **zero partitions defined** — same failure mode.
  - `review` (`RANGE` on `created_at`) has exactly 5 monthly partitions, covering **1 June 2025 through 31 October 2025 only**. There is no partition for any date outside that window (including the current system date). Inserting a review today would fail unless additional partitions have been added outside this migration file.
  - This does not necessarily mean these tables are broken in production — `supabase db pull` can miss objects added via the dashboard or a different migration path — but as literally captured in this file, it is a real risk worth verifying directly against the live database.

### 7.5c Account restrictions and claim authorisation (2026-09-15 audit, round 2)

Three more database-level changes, each closing a rule that lived only in
application code or in one argument the caller supplied.

- **`guard_restricted_account()` — restrictions enforced in the database**
  (`20260915020000`). `getMobileAuth` refuses a suspended (2), banned (3) or
  deleted (4) account on every `/api/mobile` route, and `setUserStatusCore`
  revokes their Supabase sessions. Neither covers the **class-A** write path:
  mobile writes reviews, highlights, places, events and more straight to
  PostgREST under RLS, and no policy looked at `status_id`. Nor did
  `send_message`, which is `EXECUTE`-able by `authenticated`. Verified
  against production — a banned account still holding its pre-ban JWT posted
  a `place_review` that landed `approved` and immediately public. A
  `BEFORE INSERT OR UPDATE` trigger now sits on every table a person writes
  as themselves that becomes visible to someone else, asks something of
  staff, or decides where money goes. Writes with no `auth.uid()`
  (service_role, `pg_cron`, migrations) are never blocked, or moderation and
  the ban itself would break. Private-to-the-user rows (drafts, favourites,
  device tokens, notification read-state) are deliberately **not** guarded.
  The helper `account_is_restricted()` and the trigger function are both
  revoked from `anon` and `authenticated`.

- **`approve_place_claim` — the caller may no longer name the admin**
  (`20260915030000`). The only path that reassigns a place's owner read
  `is_admin` for the `p_admin_id` **the caller passed**, and `EXECUTE` was
  granted to PUBLIC, while its sibling `approve_place_claim_and_verify` was
  already service_role-only. `user_info.is_admin` is readable by anyone
  through `user_info_public_select`, so a non-admin could pass a real admin's
  id and walk past the check — confirmed against production, where only RLS
  on the `SELECT ... FOR UPDATE` stopped it. `EXECUTE` is now service_role
  only, and when `auth.uid()` is not null it must equal `p_admin_id`. The
  admin console is unaffected (service-role client + pre-resolved
  `AdminContext`).

- **`record_organizer_earning` — earnings link to their charge**
  (`20260915010000`). `organizer_ledger_entry.transaction_id` was null on
  every `earning` row while `refund_hold` rows carried one, so reconciling an
  earning back to the payment meant going through the checkout by hand. The
  function now resolves the transaction from the tickets
  `issue_tickets_for_checkout` inserted moments earlier in the same
  transaction, which needs no new argument and leaves the signature, the
  service_role-only grant and every caller untouched. Existing rows
  backfilled. Amounts, the conflict key and the fee split are unchanged.

A fourth change is code-only: a `place_booking` still `pending` after its
`requested_time` has passed is treated as **lapsed** — derived in
`@abonten/core/placeBooking`, never written — so it reads as expired on all
four surfaces and `respondToPlaceBookingCore` refuses to answer it. There is
no new status value and no sweep job; an unanswered request stays unanswered
in the record.

### 7.5b Money-path and integrity guards added by the 2026-09-14 Android audit

Three database-level changes came out of the launch-readiness audit. Each
replaced a rule that existed only in application code, or a constraint that
enforced the wrong thing.

- **`create_ticket_checkout` — one pending checkout SESSION, not one row**
  (`20260914203000`). The unique index
  `ticket_checkout_one_pending_per_user_event` on
  `(user_id, event_id) WHERE status = 'pending'` was added in
  `20260904134536` to stop a user opening two pending checkouts for one
  event. But the function writes **one row per ticket type**, so the index
  also rejected the second line of a single multi-tier basket: buying a
  Regular and a VIP together was impossible, and the shopper was told
  "You already have a pending ticket checkout for this event" when none
  existed. Reproduced on device (2 tiers → 409, 1 tier → 200). The index is
  replaced by `ticket_checkout_one_pending_line_per_type`
  (`(user_id, event_id, ticket_type_id) WHERE status = 'pending'`), and the
  session rule moved into the function behind
  `pg_advisory_xact_lock(hash(user||event))`, checked **before** the
  reservation loop so a rejected attempt never touches
  `ticket_type.quantity`.

- **`enforce_event_review_eligibility()` — `BEFORE INSERT` on `event_review`**
  (`20260914213000`). `event_review_reviewer_insert` only checked
  `auth.uid() = reviewer_id`, and mobile writes reviews as a direct
  PostgREST table write, so any signed-in account could review **any**
  event: stored `approved` and, because `is_verified_attendee` defaulted to
  `true`, badged as a verified attendee. The trigger now mirrors
  `postEventReview.ts` exactly (not the organizer, event not cancelled,
  event ended, reviewer holds a `used` ticket) and sets
  `is_verified_attendee` itself; the column default is now `false`.
  `service_role` (`auth.uid() IS NULL`) stays trusted. `place_review` is
  deliberately **not** gated — `postPlaceReview.ts` documents that any
  authenticated user may review any place.

- **Ticket cancellation refuses a checked-in ticket** (service layer, no
  migration). `cancelUserTicketCore` guarded only against an already
  `cancelled` ticket, so `POST /api/mobile/tickets/cancel` would flip a
  `used` ticket to `cancelled`, release the seat and queue the Paystack
  refund — confirmed against the running API with a ticket scanned in
  seconds earlier. `used` is now a 409, the compare-and-set excludes it, and
  the zero-rows branch re-reads rather than reporting a cancellation that
  did not happen.

### 7.6 ⚠️ Discrepancies between application code and the actual schema (confirmed, not guessed)

1. **`user_profile_details` vs `user_profile_detail` — now resolved.** The real database object is the view **`user_profile_details`** (plural), matching what [getUserProfileDetails.ts](src/actions/getUserProfileDetails.ts) queries. However, [src/app/api/user-profile/route.tsx](src/app/api/user-profile/route.tsx) queries **`user_profile_detail`** (singular) — **this object does not exist anywhere in the schema.** That route's query will fail at runtime (Postgres/PostgREST "relation does not exist"). This is a confirmed bug, not a naming-convention nitpick.
2. **Resolved 2026-08-18 — was: no payment gateway code / schema expected Flutterwave.** Paystack test-mode integration (popup + direct card/mobile-money charge, webhook with signature verification, idempotent finalization via `finalizePaystackPayment.ts`) is now implemented. The `transaction` table's `flutterwave_txn_id` (`NOT NULL UNIQUE`) was renamed to `paystack_reference` — the table was empty (0 rows) at migration time, so this was a pure rename with no data migration. `finalizePaystackPayment.ts` now inserts a real `transaction` row (`status: "successful"`, `payment_method: "paystack"`, the Paystack reference, the verify response as `payment_gateway_response`) once a payment is verified, and passes its id as `ticket.transaction_id` — closing the gap where tickets could be issued with no backing payment record. `issueRefund.ts` (previously a no-op stub) now calls Paystack's refund endpoint for real and marks the transaction `refunded`.
3. **`useUserProfile.ts` reads columns that don't exist on `user_info`.** [src/hooks/useUserProfile.ts](src/hooks/useUserProfile.ts) does `.from("user_info").select("*")` and then reads `data.displayName`, `data.email`, `data.phone`, `data.createdAt`, `data.lastSignInAt` — **none of these columns exist on `user_info`** in the real schema (the table only has `id, status_id, username, full_name, avatar_public_id, avatar_version, bio, updated_at, website`). Those fields will always resolve to `undefined` in the returned `userProfileType`. This looks like leftover code from an earlier schema version, or confusion between the `user_info` table and Supabase Auth's `user` object (which does have `email`/`phone`/`created_at`/`last_sign_in_at`, but is a different object entirely). This is a confirmed bug.
4. **Resolved 2026-09-04 (recorded 2026-09-18) — was: `ticket_code` has no uniqueness guarantee at the database level.** Migration `20260904131325_phase2_ticketing_constraints.sql` added the partial unique index `ticket_ticket_code_key` on `ticket (ticket_code) WHERE ticket_code IS NOT NULL`; confirmed live on 2026-09-18 (`pg_indexes`). Application code still generates the code, but a collision now fails the insert instead of going unnoticed.
5. **Resolved 2026-09-04 (recorded 2026-09-18) — was: ticket type price/quantity and promo discount unconstrained in the database.** The same migration added `CHECK (price >= 0)` and `CHECK (quantity >= 0)` on `ticket_type` and `CHECK (discount_percentage IS NULL OR discount_percentage BETWEEN 0 AND 100)` on `promo_code`. A second, logically identical copy of each check had been added under a different name; the duplicates were dropped on 2026-09-18 (`20260918100000_audit_fk_indexes_and_constraint_dedupe.sql`). `ticket_type.type` remains free text by design (organizer-defined categories).
6. **Resolved 2026-08-16.** `payment_method` is now queried/written by `getUserPaymentMethods`/`addPaymentMethod`/`removePaymentMethod`/`setDefaultPaymentMethod`, backing a real `/wallet` page, independent of checkout — partitions and a soft-delete `status` column were added (migration `20260816150312_add_wallet_and_payment_attempt.sql`). The `AddMomoWallet`/`AddBankCard` forms were rewritten to only collect non-sensitive display data (network/brand, last 4 digits, expiry, label) since no tokenization provider is integrated. The separate `wallet` (cash/store-credit balance) table remains unused/out of scope — it models a different concept. Organizer payout info still goes through `receiving_account` (via `postEvent.ts`), unrelated to this.
7. **`story`, `event_media`, and `media_audit` tables exist in the schema but are not referenced anywhere in the current application code** (no `.from("story")`, `.from("event_media")`, or `.from("media_audit")` found). The app's actual "stories/highlights" feature uses the separate `highlight` table instead, which is fully wired up and has no partitioning (so no partition-gap risk). `story` appears to be a parallel/legacy feature that was never finished, and would additionally fail on insert today due to having zero partitions.
8. **Inconsistent UUID default generator across tables.** Some tables default `id` to `extensions.uuid_generate_v4()` (`attendance`, `event`, `event_occurrence`, `highlight`, `review`, `story`, `ticket`, `ticket_type`, `transaction`, `user_image_history`, `wallet`), while others use `gen_random_uuid()` (`promo_code`, `receiving_account`, `ticket_checkout`, `subscription_checkout`). Functionally equivalent, but inconsistent — not something application code needs to worry about, just a schema-authoring inconsistency.
9. **`review.reviewed_id` targets a user, not an event.** It has a foreign key to `user_info.id`, meaning the schema models reviews as being about a *person* (e.g. an organizer), not an event directly — worth keeping in mind since "review an event" UI copy could be misleading about what's actually being rated at the database level.

10. **Migration ledger vs. repo — RE-AUDITED 2026-09-08 against a real from-scratch replay; the earlier, alarming version of this entry was WRONG.** The repo now replays cleanly and reproduces production's messaging behaviour exactly. Method: `npm run test:db:up` on a wiped volume (162 migrations applied from scratch), then a normalized object-by-object diff against production (`sderrexhawjbmsugndcq`). **Correction:** an earlier note here claimed `messaging_inbox_search_filters_moderation_fix` was "the only definition of production's current `list_conversations`" and that a replay would build a different function. **That is false** — `list_conversations` hashes IDENTICALLY on both sides, as do all 13 messaging functions, once SQL comments are normalized away (the Supabase MCP apply path strips comments from function bodies, which is what made the raw hashes differ). Of the 9 migrations applied in production with no repo file, **8 had already been folded into repo files** — proven by comparing normalized bodies of all 111 comparable functions, only 2 of which differ at all. **The 9th was real and is now fixed:** `20260831122456_add_device_token_for_push` was genuinely missing, so `public.device_token` did not exist in a from-scratch replay at all, while `@abonten/services/notifications/deviceTokenCore.ts` + `sendPushNotification.ts` depend on it — a fresh environment could not register a push token. Restored verbatim from production's own ledger (`supabase_migrations.schema_migrations.statements`) at its true version; a subsequent full replay confirms the table, its RLS, 1 policy, 3 indexes and 6 columns now match production exactly. **After that fix, `information_schema.columns` matches production EXACTLY (1170 columns, identical fingerprint), as does the realtime publication.** Remaining, fully-explained, all NON-messaging: (a) **`place_promotion` / `place_promotion_checkout` / `place_promotion_tier` have RLS DISABLED in a replay** (production: enabled, 6 policies) because `scripts/test-db/setup-local-test-db.mjs` neutralizes an RLS block in `20260825105513_enable_rls_places_batch3.sql` that references tables not created until `20260826090000` — a real ordering defect, so **a brand-new environment built from this repo would ship place-promotion tables with no row-level security**; (b) a **stale `get_filtered_events(… p_event_type text …)` overload** survives a replay because `20260902120000_add_public_attendance_count_rpcs.sql` re-creates the pre-multi-type signature *after* `20260826095846` correctly dropped it (production has only the `text[]` form, so a replay has 2 overloads where production has 1); (c) `user_info_id_key` persists in a replay (production dropped it; the harness neutralizes that DROP as documented-irreducible) — accounts for the +1 constraint and +1 index; (d) `pgsodium.key` / `vault.secrets` triggers exist only on hosted Supabase, not the local CLI stack — not repo-owned. **(a) and (b) were FIXED 2026-09-08** by forward-only migrations rather than by editing history: `20260908215345_place_promotion_rls_replay_fix` re-enables RLS and recreates all six policies after the tables exist (policy bodies copied verbatim from production's `pg_policy`; a no-op there, and the resulting policy set now hashes IDENTICALLY to production), and `20260908215414_drop_stale_get_filtered_events_text_overload` drops the resurrected signature. After both, a from-scratch replay has **114 functions (was 115) and 201 policies (was 195) -- the same counts as production** -- with `information_schema.columns` and the realtime publication still byte-identical. Only (c) `user_info_id_key` and (d) the pgsodium/vault platform triggers remain, both documented above as not repo-owned; (c) is gone since 2026-10-04 (`20261004100100` moves the keys to the primary key and drops it). **Re-confirmed 2026-09-12** (Field Ops P8): a fresh from-scratch replay and production still fingerprint identically — 175 tables, 175 with RLS, 197 policies, 266 functions, 1854 columns, with matching table/function/column digests — so (a) and (b) remain closed.

11. **⚠️ OPEN (found 2026-09-08, device QA): plain text messages sent from mobile were stored as `message_type='file'`.** `apps/mobile/src/components/messaging/Composer.tsx`'s send path read `anyAudio ? "audio" : anyImage ? "image" : "file"` — with no `"text"` branch, a typed message with no attachment fell through to `"file"`. Pre-existing on `main`, not a branch regression. It silently disabled two shipped features, because both are gated on `message_type === "text"`: **emoji-only large rendering** (`classifyEmojiOnly`) and the **Copy action** in the message context menu; it also made a reply preview of a text message read "Attachment". Fixed (`toUpload.length > 0 ? "file" : "text"`) and verified on-device end-to-end — a newly sent message now persists as `text`. **The existing rows are NOT repaired:** at the time of the audit production held 11 such rows, all in one test conversation, and all 11 `file`-typed messages were mistyped (there are no legitimate file messages yet). **RESOLVED 2026-09-08** by `20260908215129_backfill_mistyped_text_messages` (applied to production on the owner's instruction). The predicate is self-limiting -- a row qualifies only with ZERO attachments -- and was dry-run first: 11 rows matched, 0 `file` rows with an attachment were at risk, 0 would have been left contentless. Production now reports 0 mistyped rows and 0 `file` messages, and emoji-only rendering plus the Copy action were confirmed working on-device afterwards.

**Needs Investigation**
- **Resolved 2026-08-25**: RLS policies do exist on the live database (added after this `db pull`) — see §7.1's RLS note.
- Whether the missing partitions (`event_media`, `payment_method`, `wallet`, `story`, `event_share`, `media_audit`) and the stale `review` partition range are real gaps in production or artifacts of an incomplete pull — should be checked directly against the live Supabase project before assuming inserts are currently broken.
- The purpose of the `supabase_privileged_role` role and the `transaction_status` lookup table, neither of which appears to be used by any FK or by app code.
- Whether Supabase Storage buckets are used at all, given Cloudinary appears to hold most media (still unconfirmed — this schema file doesn't show storage bucket config).

---

## 8. Authentication / Authorization Flow

**Confirmed**
1. **Sign-in**: Google OAuth via `supabase.auth.signInWithOAuth({ provider: "google" })` in [src/services/authService.ts](src/services/authService.ts), triggered from [GoogleAuthButton.tsx](src/components/atoms/GoogleAuthButton.tsx). This is the functional sign-in path.
2. **Phone/OTP sign-in exists but is incomplete**: `signInWithPhone`/`verifyOtp` in `authService.ts` call Hubtel's REST OTP API (`api-otp.hubtel.com`) directly, but the corresponding `supabase.auth.signInWithOtp` / `supabase.auth.verifyOtp` calls that would create a real Supabase session are commented out in the same file.
3. **Session refresh & route gating** happens in [src/proxy.ts](src/proxy.ts), which calls `updateSession()` ([src/config/supabase/middleware.ts](src/config/supabase/middleware.ts)):
   - Refreshes/re-syncs the Supabase auth cookies on every matched request.
   - Public path allowlist (prefix match): `/`, `/events`, `/places`, `/explore`, `/user/` (trailing slash, so only `/user/[username]/...` sub-routes — not `/user-account`), `/reviews`, `/search`, `/auth`.
   - Any other path redirects unauthenticated users to `/auth/signin?next=<original-path-and-query>`.
   - **Resolved 2026-08-25**: the allowlist previously used a bare `/user` prefix match, which also unintentionally passed `/user-account` (Settings) as "public" at the proxy layer, and had a redundant duplicate `/auth` entry. Both fixed.
   - **2026-08-31**: `api/mobile` was added to the middleware `matcher`'s negative lookahead so `updateSession()` no longer runs on `/api/mobile/**`. Those routes are the native app's Bearer-token API (`getMobileAuth`) and carry no Supabase cookie, so the cookie-only `getUser()` here would 302 every one of them to `/auth/signin` (the app then saw HTML, not JSON). Each `/api/mobile/*` route still does its own `getUser()` + RLS. Other `/api/*` paths remain under the matcher.
4. **Server Action-level checks**: nearly every action in `src/actions/` independently calls `supabase.auth.getUser()` and returns `{ status: 401 }` if there's no user, rather than relying solely on the proxy.
5. **Client-side auth state**: [src/context/authContext.tsx](src/context/authContext.tsx) (`AuthProvider`/`useAuth`) mirrors the Supabase session via `onAuthStateChange` for UI purposes (e.g. showing/hiding auth-gated UI), not for authorization decisions.
6. **Sign-out**: `signOut()` in `authService.ts` calls `supabase.auth.signOut({ scope: "local" })` (this browser only, §73) then hard-redirects to `/`.

**Needs Investigation**
- No role/permission model (e.g. "organizer" vs. "attendee") was found beyond implicit ownership checks (`organizer_id`, `user_id` equality checks in queries) — there is no visible RBAC table or middleware role check.

**Resolved 2026-08-25 (see updated RLS note in §7.1)**: RLS is now enabled on most tables, including `user_info`, `notification`, `wallet`, and the payout/ledger tables, via `20260825105233_enable_rls_ticketing_batch1.sql` through `..._batch7...sql` plus `20260825110112_enable_rls_wallet.sql`. Access control is now a combination of these RLS policies **and** the Server Action `auth.getUser()` checks described above — not app-layer-only as earlier revisions of this document stated.

Also note: §8 items 2 and 5 above (phone/OTP as "incomplete" with commented-out Supabase calls, and `src/context/authContext.tsx`) describe an earlier implementation. Phone/OTP sign-in is now a complete, working flow via Hubtel + a custom session-minting technique (see `src/actions/verifyPhoneSignIn.ts`, `requestPhoneVerification.ts`), and there is no `authContext.tsx`/`AuthProvider` in the current codebase — client auth state is a React Query cache (`src/hooks/useCurrentUser.ts`) kept fresh by a `supabase.auth.onAuthStateChange` subscription in `src/providers/ReactQueryProvider.tsx`. A full rewrite of §8 to match the current phone-auth/session architecture is out of scope for this change and is flagged here for a follow-up documentation pass.

### 8.1 Email OTP sign-in (added 2026-09-08)

A third end-user sign-in option — **"Continue with email"** — alongside Google and phone. **Email one-time code only; no magic link** (rationale + full reference: [docs/architecture/email-auth.md](docs/architecture/email-auth.md)).

- **Mechanism:** `supabase.auth.signInWithOtp({ email, options:{ shouldCreateUser:true } })` (no `emailRedirectTo` → no redirect surface, no token in any URL) → 6-digit code email → `supabase.auth.verifyOtp({ email, token, type:'email' })`. **Supabase owns the entire code lifecycle** (issue, hash, expiry, single-use, per-IP verification cap). The app generates no token and stores no email-OTP state (unlike phone, which needs `phone_otp_state` because Hubtel owns that lifecycle).
- **Shared core:** `@abonten/core/emailOtp.ts` (`EMAIL_OTP_CODE_LENGTH = 6`, `isLikelyEmail`, `normalizeEmail`, `maskEmail`, enumeration-safe copy) + `@abonten/services/profile/emailAuthCore.ts` (`requestEmailOtpCore` / `verifyEmailOtpCore` — validation, app-level per-email + per-IP send cap via the existing `consume_rate_limit` RPC, enumeration-safe result mapping).
- **Web:** `AuthModal.tsx` gains the email view; `src/actions/requestEmailOtp.ts` (send, anon client) + `src/actions/verifyEmailSignIn.ts` (verify on the SSR cookie client → cookies on the response, then a full-page nav, exactly like phone) + the idempotent profile-completion nudge.
- **Mobile:** `app/(auth)/email.tsx` (enter address) → `app/(auth)/verify.tsx` extended with a `channel: "phone" | "email"` param. Send goes through `POST /api/mobile/auth/email/request` (rate-limit + enumeration guard server-side); **verify is client-direct** (`supabase.auth.verifyOtp` on the native client → session persists to secure-store natively), the same asymmetry as mobile Google sign-in.
- **Account linking:** relies on Supabase's own semantics — a Google user who later uses Email OTP with the same (verified) address is **auto-linked to one account**; a phone-only user unifies via **Settings → Security → Add email** (`updateUser({email})` → `verifyOtp({type:'email_change'})`, runs on the live session, no sign-out). No custom "same email ⇒ merge" logic anywhere.
- **Settings email flow unified onto OTP** (web `SecurityInputFields.tsx` + mobile `settings/security.tsx`): the old confirmation-**link** flow (which dead-ended on `/auth/callback`, a route that only parses `?code=`) is replaced by the same 6-digit `OtpInput` + `verifyOtp({type:'email_change'})`.
- **No migration, no new env var.** The on_auth_user_created trigger already makes exactly one `user_info` row for a new email user. Owner-side config is required before production: **custom SMTP (Resend) in Supabase Auth settings** (the built-in sender caps at ~2–4/hour) and adding `{{ .Token }}` to the "Magic Link" + "Confirm email change" templates — see the doc.
- **Admin app is untouched** — stays Google-only + `ADMIN_EMAIL_ALLOWLIST` + step-up.

---

## 9. API Routes / Server Actions

**Route handlers** (3 total, all under `src/app/api/`):
- `POST /api/geocode` — [src/app/api/geocode/route.ts](src/app/api/geocode/route.ts), uses the server key `GOOGLE_MAPS_API_KEY` (`googleMapsServerKey()`, since 2026-10-04).
- `/api/upload-profile-picture` — [src/app/api/upload-profile-picture/route.ts](src/app/api/upload-profile-picture/route.ts), uploads to Cloudinary (`CLOUDINARY_CLOUD_NAME/API_KEY/API_SECRET`) and updates `user_info`.
- `/api/user-profile` — [src/app/api/user-profile/route.tsx](src/app/api/user-profile/route.tsx), reads from `user_profile_detail`.

**Server Actions** (all `"use server"`, in [src/actions/](src/actions), ~50 files) — this is the primary backend interface. Full list observed: `addEventToFavorite`, `cancelEvent`, `cancelUserTicket`, `checkIfEventIsFavorited`, `deleteCheckout`, `deleteEvent`, `deleteTicketSummaryCheckout`, `deleteUser`, `fetchCountryMetaData`, `filteredByDateUserTransactions`, `generateTicket`, `getAttendace`, `getAttendanceList`, `getEventTitle`, `getFilteredEvents`, `getNearByEvents`, `getOrganizerEvents`, `getPromoCode`, `getQueriedEvents`, `getSimilarEvents`, `getSubscriptionCheckout`, `getTicketCheckout`, `getTickets`, `getUserAttendingEvents`, `getUserCheckout`, `getUserDetails`, `getUserEventRole`, `getUserFavoritePosts`, `getUserHighlights`, `getUserPhoneNumber`, `getUserPosts`, `getUserProfileDetails`, `getUserRating`, `getUserReviews`, `getUserSubscription`, `getUserTransactions`, `InsertPromoCodeUsage`, `insertSubscriptionCheckout`, `insertUserAttendance`, `issueRefund`, `postEvent`, `postReview`, `removeEventFromFavorite`, `saveAvatarToCloudinary`, `saveAvatarToSupabase`, `saveEventFlyerToCloudinary`, `saveEventQrCodeToCloudinary`, `sendOtpForPhoneUpdate`, `ticketPurchaseNotification`, `updateUserDetails`, `updateUserPhoneNumber`, `uploadHighlight`, `validateCheckout`, `verifyOtpAndUpdatePhone`.
- Convention: every action returns a plain object `{ status: number, message?: string, data?: ... }` rather than throwing — callers must check `status` (no shared error-handling wrapper/type was found).
- **Note: the list above predates several checkout/wallet features and is not exhaustive** (e.g. `deleteCheckout`/`getUserCheckout` no longer exist; `cancelTicketCheckoutSession`, `updateTicketCheckoutQuantity`, `getUserPendingTicketCheckouts`, `activateSubscription` are missing) — treat `src/actions/` itself as the source of truth for the current action list. **New in this pass** (wallet/payment domain, independent of checkout — see §5): `getUserPaymentMethods`, `addPaymentMethod`, `removePaymentMethod`, `setDefaultPaymentMethod`, `createPaymentAttempt`.

**Resolved 2026-08-18** — was: no payment-gateway charge action exists in this repo. Paystack (test mode) now sits between `validateCheckout`'s reservation and `generateTicket`'s issuance: `src/services/paystackService.ts` (Initialize/Verify/Charge Authorization/Charge/Refund), `src/utils/paystackInit.ts` (decides popup vs. direct charge), `src/utils/finalizePaystackPayment.ts` (the single authoritative verify+finalize path, called by both the frontend verify action and the webhook), `src/app/api/paystack/webhook/route.ts`. `transaction.flutterwave_txn_id` was renamed to `paystack_reference` (see §7.6 discrepancy #2) and is now actually populated.

---

## 10. External Services & Integrations

**Confirmed** (with the env vars each uses):
- **Supabase** — Postgres DB + Auth. `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- **Cloudinary** — media storage for avatars, event flyers, ticket QR codes, highlights. `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` (also a legacy commented-out `CLOUDINARY_CLOUD_NAME` in `.env.local`).
- **Google Maps Platform** — geocoding, address suggestions (Places API (New)), map display with advanced-marker pins (`@react-google-maps/api`, `MapMarker.tsx`, `/api/geocode`, the app's `/api/mobile/addresses/*`). One key per job since 2026-10-04 (`docs/deployment/google-maps.md`): `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` (browser key, limited to Abonten's websites), `GOOGLE_MAPS_API_KEY` (secret server key), `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` (Maps SDK for Android only), `NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID`.
- **Hubtel** (`sms.hubtel.com`; until 2026-09-29 the separate OTP product at `api-otp.hubtel.com`, see §53) — carries Ghana's one-time codes for phone sign-in/sign-up, Settings → Security's phone add/change flow and the Field Ops owner's consent. Server-only: `packages/services/src/profile/otpProviders/hubtelOtpProvider.ts`, routed by `otpRouter.ts`. Env vars: `HUBTEL_API_CLIENT_ID`, `HUBTEL_API_CLIENT_SECRET` (Basic Auth credentials, server-only, never `NEXT_PUBLIC_`) — note these were previously misnamed `HUBTEL_API_USERNAME`/`HUBTEL_API_PASSWORD` in the code (matching neither `.env.local`'s actual keys nor Hubtel's own terminology), which silently broke every OTP send until corrected.
- **Resend** — transactional email (ticket purchase receipts). `RESEND_API_KEY`. **Also the intended custom SMTP for Supabase Auth emails** (email-OTP sign-in codes, added 2026-09-08) — configured in the Supabase dashboard's Auth → SMTP settings, NOT in any app env; the built-in Supabase sender's ~2–4/hour cap makes it unusable for production auth. See [docs/architecture/email-auth.md](docs/architecture/email-auth.md).
- **Expo push service** (`exp.host/--/api/v2/push/send`) — mobile push notifications, added 2026-08-31 for the mobile app. `createNotification.ts` fires a best-effort push to the target user's `device_token` rows after each in-app notification insert (`src/utils/sendPushNotification.ts`, plain `fetch`, no SDK). **No env var / secret** — Expo push tokens are per-device and supplied by the client. A `DeviceNotRegistered` receipt prunes the dead token. Mobile-only feature; the web app has no push UI. See `docs/mobile/06` §5.10.
- **Vercel Web Analytics** (2026-10-18) — counts website page views so the founder can see which pages and which referring sites bring visitors; UTM breakdowns need the paid Web Analytics Plus add-on (`docs/operations/marketing-collateral-and-qr-links.md`). `@vercel/analytics` via `apps/web/src/components/atoms/WebAnalytics.tsx`, rendered by `AppShell.tsx` on the production deployment only (`VERCEL_ENV`). No cookies or browser storage; `@abonten/core/analytics/pageViewUrl` cuts every private page's address to its first segment and drops every query parameter except `utm_*` before a view is sent. Switched on in the Vercel project; no env var. Web only (the app and the admin console send nothing); Privacy Policy 1.6-draft §2 and Cookie Policy 1.1-draft §4 describe it.
- **Google OAuth** — `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` present in `.env.local` (actual OAuth is handled by Supabase Auth's Google provider, not a custom NextAuth flow — `NEXTAUTH_SECRET`/`NEXTAUTH_URL` exist in `.env.local` but no NextAuth package is in `package.json`, so these look unused/vestigial).
- **~~REST Countries API~~ — removed 2026-08-23.** The `restcountries.com` v3.1 endpoint this app called (`src/services/restCountriesApi.ts`, used by `useCountries`/`fetchCountryCode`) was deprecated by its provider and started returning an error for every request, silently breaking the phone country-code dropdown (it always resolved to an empty list) and the Security page's country auto-detection. Replaced with the app's existing static `src/data/countryDetails.ts` list (6 countries: NG/GH/ZA/KE/RW/BW, already used for currency handling) plus Unicode flag emoji — no external dependency, no image-host allowlisting needed. `useCountries.ts`, `restCountriesApi.ts`, `googleApi.ts`, and the `useUserLocation` default export were deleted as dead code.

**Needs Investigation**
- No payment gateway integration found (see §9).
- Whether `NEXTAUTH_SECRET`/`NEXTAUTH_URL`/`GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` are dead leftovers from an earlier auth approach or are consumed somewhere not found in this pass.

---

## 11. State Management & Data-Fetching Patterns

**Confirmed**
- **Server state**: primarily fetched via Server Actions called directly inside `useEffect`/event handlers or from Server Components (RSC) — not via a REST client.
- **React Query** (`@tanstack/react-query`) is installed and provided globally via [src/providers/ReactQueryProvider.tsx](src/providers/ReactQueryProvider.tsx) (wraps the whole app in [src/app/layout.tsx](src/app/layout.tsx)), but adoption is partial — the clearest example is optimistic favorite-toggling (per git history: "Update add to favorite button to use optimistic updates from react query"). Most other data fetching still uses direct action calls + local `useState`, not `useQuery`/`useMutation`.
- **Client-side global state via React Context**, not Redux/Zustand:
  - `authContext`/`authProvider` — user/session/loading. (As of 2026-08-15: previously also carried an unused `activeTab` field and `uiContext`/`ShowMenuProvider` and `settingsContext`/`SettingsProviderWrapper` existed alongside it — all confirmed to have zero real consumers and removed.)
  - `uiContext` — general UI state.
- **Custom hooks** wrap one-off data needs: `useUserProfile` (fetches `user_info` client-side via the browser Supabase client), `useUserLocation` (geolocation → dial code via Google APIs), `useCountries`.
- Supabase auth state is kept in sync client-side via `supabase.auth.onAuthStateChange` inside `AuthProvider`.

**Needs Investigation**
- No consistent policy found for when to use Server Actions directly vs. React Query — appears to be feature-by-feature/organic rather than a documented convention.

---

## 12. Forms & Validation Patterns

**Confirmed**
- `react-hook-form` + `@hookform/resolvers/zod` + `zod` is the standard stack, used in at least: `AddMomoWallet`, `AddBankCard`, `ReceivingAccountForms`, `UploadEventModal`, `ReviewModal`, `SecurityInputFields`, `EditProfileInputFields`, `EventUploadMobileModal`.
- Shared shadcn `Form` primitives in [src/components/ui/form.tsx](src/components/ui/form.tsx) (Radix `Label` + RHF context wiring), used alongside `src/components/ui/input.tsx`.
- Reusable Zod schemas live in `src/utils/` — e.g. [eventSchema.ts](src/utils/eventSchema.ts) (title, description, website_url regex, price, capacity) and [receivingAcountSchema.ts](src/utils/receivingAcountSchema.ts) (name, email, phone regex, bank account number/name/branch validation with explicit user-facing messages).
- Server Actions do **not** re-validate input against these Zod schemas (no shared schema import was found inside `src/actions/`) — validation appears to be client-side only via RHF/Zod at the form layer, with actions doing ad hoc presence/type checks (e.g. `postEvent` destructures `formData: PostsType` without a runtime schema check).
- **Mobile keyboard handling (2026-09-06)**: every full-screen form in `apps/mobile` scrolls through the shared `KeyboardAwareScrollView` primitive (`@abonten/ui-native`) — a plain `ScrollView` with `automaticallyAdjustKeyboardInsets` (iOS) + generous bottom padding + `keyboardShouldPersistTaps="handled"` + drag-to-dismiss, no native dependency. Bottom sheets are the exception: `adjustResize` doesn't apply inside a RN `<Modal>`, so `<Sheet>` keeps its own `KeyboardAvoidingView` (now `behavior="padding"` on **both** platforms — Android was previously falling through to the inert `adjustResize` path and hiding footer inputs behind the keyboard).

**Needs Investigation**
- Whether any server-side re-validation exists that wasn't caught by this pass (recommend confirming before treating client validation as sufficient for security-sensitive fields).

---

## 13. Styling / UI Conventions

**Confirmed**
- Tailwind CSS 3 with `darkMode: "class"` and a full shadcn CSS-variable theme (HSL tokens for `background`, `foreground`, `primary`, `secondary`, `muted`, `accent`, `destructive`, `border`, `input`, `ring`, `chart-1..5`) defined in [src/app/globals.css](src/app/globals.css) and mapped in [tailwind.config.ts](tailwind.config.ts).
- Custom brand colors: `mint: "#4FD9C4"`, `iconGray: "#544F4F"` (per recent commit history, mint is the current accent color, replacing an earlier scheme).
- Custom font: "Euclid Circular B" loaded via local `@font-face` (`public/fonts/*.woff2`) at weights 300–700; also imports Google Fonts "Inter" but the `body` font-family is set to Euclid Circular B, and `geist` is a dependency but not obviously wired into `body`.
- shadcn/ui component generation config in [components.json](components.json): style `"new-york"`, base color `"neutral"`, RSC-enabled, icon library `lucide` (`lucide-react`).
- Custom keyframe animations (`slideIn`, `slideOut`, `story`/progress-fill, `floatFast`, `floatFastReverse`, `floatMid`) for modals/stories/decorative motion, plus `framer-motion` as a dependency for richer animation.
- Component organization follows atomic design (`atoms/molecules/organisms/[templates]`), both in the shared `src/components` tree and duplicated per-feature (`src/wallet`, `src/settings`, `src/userAccount`, `src/events`, `src/landingPage`).

---

## 14. Important Reusable Components (non-exhaustive, verified to exist)

**Layout/navigation** (organisms): `Header`, `DesktopFooter`, `MobileFooter`, `MobileNavBar`, `SideBar`.

**Event-related**: `EventCard` (molecule), `EventCardMenuBtn`/`EventCardMenuModal`, `EventsSlider`, `UploadEventForm`/`UploadEventModal`/`EventUploadMobileModal`/`MobileUploadModal`, `CategoryFilter`, `TypeFilter`, `FilterModalPopup`, `LocationAndFilterSection`, `FilterSearchBar`.

**Explore filtering (shared, 2026-09-06)**: `@abonten/core/exploreFilters` is the single framework-free definition of the Explore Filter modal's field set (`EventFilters` / `PlaceFilters`) and its client-side predicates (`filterEventList` / `filterPlaceList` / `eventMatchesFilters` / `placeMatchesFilters`). Consumed verbatim by the web Explore page (`EventsTabContent` / `PlacesTabContent`) and the native Explore screen (via `apps/mobile/src/features/discovery/exploreFilters.ts`, which re-exports it and adds RN-only describe/clear/option-list helpers). Both platforms now place the category-chip row **directly under the Events/Places tabs, above every curated section** (Featured / Around You / Happening This… / Top Rated), and the active filter drives those curated sliders as well as the "All" list — previously the curated sliders ignored the filter.

**Checkout/ticketing**: `CheckoutModal`, `OrderSummary`, `TicketType`, `TicketInputs`, `PromoCodeInputs`/`PromoCodeBtn`, `CheckoutBtn`, `TicketModal`, `RecieptModal`/`ViewReciptButton`, `CancelUserTicketBtn`. (`RefundButton` — listed here in an earlier revision — was a dead, unwired stub deleted by §21's change; don't reintroduce it from this list.)

**Maps/location**: `MapPicker`, `MapModal`, `ChangeLocationModal`, `AutoComplete`/`PostAutoComplete` (Google Places autocomplete), `GetDirectionBtn`.

**Auth**: `AuthModal`, `GoogleAuthButton`, `PhoneInput`.

**Profile/social**: `UserAvatar`, `AvatarUploadButton`/`UploadAvatarModal`/`ImageCropper`, `UserHighlights`/`HighlightModal`, `ReviewModal`/`AddReviewButton`/`Rating`/`StarRatingInput`, `AddToFavoriteButton`.

**Wallet**: `AddMomoWallet`, `AddBankCard`, `AddPaymentMethodPopup`, `PaymentOptionCard`, `AddWalletButton`, `ReceivingAccountForms`.

**Settings**: `EditProfileInputFields`, `SecurityInputFields`, `MobileSettingsHeaderNav`.

**shadcn/ui primitives** ([src/components/ui/](src/components/ui)): `button`, `calendar`, `form`, `input`, `label`, `popover`, `slider`.

**Date/time**: `Calendar`, `DateTimePicker`, `DateBtn`/`DateTimeSelectorBtn`, `EventDateSelector`, `time-picker-input`/`timePicker`/`time-picker-utils` (built on `react-day-picker`).

**Transactions**: `TransactionsPeriodFilter`, `TransactionsSummaryCards`, `TransactionStatusIcon`, `TransactionsHistoryList`, `TransactionsPageClient`.

**Promotion Details**: `PromotionDetails` (`src/settings/organisms/`) — replaced the old Plans-era `PlanContainer`/`SubscriptionPlans` components (deleted 2026-08-26), backed by `getUserActivePromotions.ts`.

---

## 15. Important Business Logic (confirmed from action code)

- **Duplicate-purchase prevention**: `validateCheckout` and `generateTicket` both re-check whether the current user already has an `"active"` ticket for the event before proceeding, and `validateCheckout` also detects an existing `"pending"` `ticket_checkout` and returns it instead of creating a duplicate (status `300`).
- **Ticket type model**: an event can have a `"FREE"` ticket, a `"SINGLE TICKET"` type, and/or multiple named ticket categories with independent price/quantity/availability windows — all rows in `ticket_type` keyed by `event_id`.
- **Specific-date vs. start/end events**: `postEvent` branches on whether `specific_dates` is provided — if so, rows are inserted into `event_occurrence` and `event.starts_at`/`ends_at` are set to `null`; otherwise the event uses a single `starts_at`/`ends_at` on the `event` row itself.
- **Promo codes**: percentage-based discount (`discount_percentage`), with `max_uses`, `expires_at`, and an `is_active` flag computed at insert time as `expiryDate > new Date()`. Discount is applied per-unit in `validateCheckout` (`unitPrice - unitPrice * discountPercentage/100`).
- **Payout account model**: an event's `receiving_account` is either Mobile Money (`network_service_provider`, phone) or Bank (`bank_name`, `bank_branch`, `bank_account_number`) — exactly one row per event, chosen by the organizer's `paymentOption` at event-creation time.
- **Ticket generation**: for each purchased unit, a unique `ticket_code` (see [src/utils/generateTicketCode.ts](src/utils/generateTicketCode.ts)) is generated, a QR code is rendered and uploaded to Cloudinary, and a `ticket` row is inserted with `expires_at` set to the event's end date; attendance is recorded via `insertUserAttendance` and promo usage via `InsertPromoCodeUsage`.
- **Country detection**: `proxy.ts` reads `x-vercel-ip-country` (falls back to `x-country-code`, then `"GH"`) and persists it in a `country` cookie, refreshing it whenever it changes.

---

## 16. Known Issues & Technical Debt (Confirmed)

1. **Next.js 16 "Cache Components" migration is incomplete.** Every route file in the app carries a commented-out `// TODO: Cache Components adoption... export const instant = false;` left by the upgrade; only [src/app/(pages)/(settings)/settings/language/page.tsx](<src/app/(pages)/(settings)/settings/language/page.tsx>) has `instant = false` actually active. Confirmed via `git show` of the "Project upgrade from next js 15 to 16" commit.
2. **Correction (2026-08-15): next-intl is active, not disabled.** This item previously said next-intl was fully scaffolded but dead; that's no longer accurate. `NextIntlClientProvider` is wired into `src/app/layout.tsx`, and `useTranslations`/`getTranslations` are called from `Header.tsx`, `Landing.tsx`, `AuthModal.tsx`, `SideBar.tsx`, `MobileNavBar.tsx`, `DeletePopupModal.tsx`, `useEventUploadForm.ts`, `Language.tsx`, `SwitchAppearance.tsx`, `GoogleAuthButton.tsx`, and `eventSchema.ts`. Left here as a record of the correction rather than deleted, per this document's own practice of calling out discrepancies explicitly.
3. **Resolved 2026-08-23 — was: Hubtel OTP credentials exposed to the browser.** Hubtel calls are now server-only (`src/services/hubtelOtpClient.ts`, called only from Server Actions), using non-`NEXT_PUBLIC_` env vars `HUBTEL_API_CLIENT_ID`/`HUBTEL_API_CLIENT_SECRET`.
4. **Resolved 2026-08-23 — was: phone sign-in does not create a real session.** After Hubtel confirms an OTP, `src/actions/verifyPhoneSignIn.ts` finds-or-creates the `auth.users` row via the Supabase Admin API (service-role) and mints a real session (one-time random password → `signInWithPassword` through the SSR cookie-writing client → password rotated again immediately). See `src/actions/verifyPhoneSignIn.ts`'s own comment for the full mechanics and why this approach was chosen over Supabase's native phone OTP.
5. **Resolved 2026-08-18 — was: no payment-gateway integration, though the database expected one (Flutterwave).** Paystack (test mode) is now wired end-to-end between `validateCheckout` and `generateTicket`/`activateSubscription` — see §7.6 discrepancy #2 and §9's Server Actions section. `transaction.flutterwave_txn_id` was renamed to `paystack_reference`, and `finalizePaystackPayment.ts` now inserts a real `transaction` row (and links it via `ticket.transaction_id`/`subscription.transaction_id`) on every verified payment. `/transactions` still reads from `ticket_checkout`/`subscription_checkout` (2026-08-17 rebuild, see §5) rather than the `transaction` table — that's unaffected by this change, just worth noting they're separate data paths.
6. **No generated Supabase types.** All queries are untyped against the schema; several places use `as unknown as X` casts to work around this (`generateTicket.ts`, `validateCheckout.ts`).
6a. **Resolved 2026-08-25.** The pulled baseline schema (2026-08-10) had no Row Level Security policies — every table was schema-wide `GRANT ALL`-ed to `anon`/`authenticated`/`service_role` with no `ENABLE ROW LEVEL SECURITY`/`CREATE POLICY` statements. RLS has since been enabled on most tables via the `20260825105233_enable_rls_ticketing_batch1.sql` through `..._batch7...sql` migrations plus `20260825110112_enable_rls_wallet.sql`. Access control today is RLS **and** the application-layer `auth.getUser()` checks together, not application-layer-only. See §7.1's RLS note.
6b. **Several tables have no partitions and may not accept inserts.** `event_media`, `wallet`, `story`, `event_share`, and `media_audit` are declared as partitioned tables with zero partitions defined in the pulled schema; `review`'s partitions only cover June–October 2025. See §7.5 for details — this may be a pull artifact rather than a real production issue, but is worth verifying. **`payment_method` is no longer in this list** — `20260816150312_add_wallet_and_payment_attempt.sql` (2026-08-16) gave it 4 real partitions; inserts work today (see §7.2's table entry).
6c. **Resolved (2026-09-15 check): `useUserProfile.ts` no longer exists** — the hook was removed with the profile rework; nothing reads those columns any more. Was: **`useUserProfile.ts` reads non-existent columns.** It reads `data.displayName`, `data.email`, `data.phone`, `data.createdAt`, `data.lastSignInAt` from a `user_info` row, but none of those columns exist on the real `user_info` table (see §7.6 discrepancy #3). These fields are always `undefined` in practice.
7. **Resolved.** `pathname.startsWith("/auth")` was previously listed twice in the public-route array in `updateSession()`; the duplicate is removed and the `/user` prefix was tightened to `/user/` (see §8).
8. **Resolved (see §8 / item 7)**: the public prefix is `/user/` with the trailing slash, so `/user-account` (Settings) needs auth as intended. Was: **Unintended prefix overlap**: `/user-account` matches the `/user` public-route prefix in the middleware, so it is treated as public even though it may be intended to require auth.
9. **Resolved**: `api/user-profile/route.tsx` now queries the real `user_profile_details` view (the code comments record the fix). Was: **Confirmed table/view-name bug**: `getUserProfileDetails` action correctly queries the real view `user_profile_details` (plural), but `api/user-profile/route.tsx` queries `user_profile_detail` (singular), which **does not exist** in the database at all (confirmed against the real schema — see §7.6 discrepancy #1). That API route will fail whenever it's called.
10. **Resolved 2026-08-23 — was: two OTP providers in use for different flows.** The Twilio-based phone-update flow (`sendOtpForPhoneUpdate.ts`, `verifyOtpAndUpdatePhone.ts`) was deleted; Settings → Security's phone add/change now shares the same Hubtel-based flow as sign-in (`requestPhoneVerification.ts` + `updateVerifiedPhone.ts`).
11. **Resolved 2026-09-15**: `src/landing Page/` was renamed to `src/landingPage/`. Was: literal space in a directory name.
12. **Resolved**: [README.md](README.md) now describes the monorepo (apps, packages, how to run and test). Was: boilerplate `create-next-app` README.
13. **Correction from an earlier version of this document**: it was previously assumed (from `useUserProfile.ts`'s field mapping) that `user_info` had camelCase columns like `displayName`/`createdAt`/`lastSignInAt` alongside snake_case ones. The real schema shows this was wrong — `user_info` is consistently snake_case (`status_id`, `avatar_public_id`, `avatar_version`, `updated_at`, plus `username`, `full_name`, `bio`, `website`), and the camelCase fields simply don't exist in the database (see item 6c above and §7.6 discrepancy #3).
13a. **New: `audit_log` function has no matching table or trigger.** The database function `log_user_changes()` inserts into a table called `audit_log`, but no such table is created anywhere in the pulled schema, and no trigger currently invokes this function. It would error if called. See §7.5.
13b. **Resolved 2026-09-04 (recorded 2026-09-18)** — was: `ticket.ticket_code` not unique, no `ticket_type` price/quantity checks, no `promo_code.discount_percentage` range check. All three now exist in the database (partial unique index `ticket_ticket_code_key`, `ticket_type_price_nonnegative`, `ticket_type_quantity_nonnegative`, `promo_code_discount_percentage_range`); see §7.6 discrepancies #4–#5. `ticket_type.type` stays free text by design.
14. **`.env.local` present locally with real-looking third-party secrets** (Supabase, Cloudinary, Twilio, Resend, Google OAuth, Hubtel). It is correctly excluded via `.gitignore` (`.env*`) and confirmed not tracked by git — noted for awareness, not a repo-tracking issue.
15. **Partial React Query adoption**: the provider is global but most data fetching still bypasses it in favor of ad hoc `useEffect` + Server Action calls, so caching/invalidation behavior is inconsistent across features.
16. **NextAuth-related env vars present but package not installed**: `NEXTAUTH_SECRET`, `NEXTAUTH_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` exist in `.env.local` with no corresponding `next-auth` dependency in `package.json` — likely vestigial from an earlier auth approach.
17. **Resolved (2026-08-15): the root layout no longer forces every route dynamic.** It previously called `getLocale()`/`getMessages()` from `next-intl/server`, which reads the locale from `cookies()` — and since this happened in the root layout, it forced **every** page in the app into per-request dynamic rendering (confirmed via `npm run build`: all 34 routes showed as `ƒ (Dynamic)`, including static pages like `/plans`). Fixed by having the root layout always server-render the default locale (`en`) instead — `src/app/layout.tsx` no longer touches `cookies()` — and introducing `src/i18n/LocaleProvider.tsx`, a client component that corrects to the visitor's saved locale (from the `NEXT_LOCALE` cookie) right after hydration, and exposes `useLocaleSwitcher()` so `Language.tsx` can apply a locale instantly on selection. **Trade-off, accepted explicitly by the user**: visitors using a non-default locale (fr/es/de/pt/ak) see a brief flash of English text on first paint before the client correction runs. This does not affect `getTranslations()` (server-side) calls elsewhere in the app (e.g. the `(settings)` pages) — those remain cookie-based and correctly per-request, since those routes are already dynamic for auth reasons and lose nothing by staying that way. As a result of this fix, `npm run build` at the time showed `/`, `/around-you`, `/events`, `/plans`, `/wallet`, and `/_not-found` as `○ (Static)`. `/events/[eventCode]` and `/search/[searchTitle]` were also switched to the cookie-free `src/config/supabase/publicClient.ts` and given `export const revalidate = 60`; they still show as `ƒ` in the build output because they have no `generateStaticParams` (expected — Next.js can't know which event codes/search titles to prerender at build time), but per Next's documented `dynamicParams` behavior, params not in `generateStaticParams` are "generated at request time" and then follow normal ISR caching — this was not independently verified against live `x-nextjs-cache` response headers in this session, only against the documented behavior and the fact that no dynamic API (`cookies()`/`headers()`) remains in their render path. **Note (2026-08-16): `/wallet` is no longer in the static list** — see item 18, it now fetches per-user payment methods and is deliberately `force-dynamic`.
18. **Fixed (2026-08-16): `/wallet` was accidentally coupled to checkout state.** Since commit `94d3742`, `/wallet` and `/wallet/[checkoutId]` both rendered the pending-checkout "basket" component, so a completed purchase (whose `ticket_checkout` rows flip to `status='paid'`) made `/wallet` show "No pending checkouts." — wallet management was, in effect, unreachable without an active balance-due checkout. Fixed by giving the checkout basket its own routes (`/checkout`, `/checkout/[checkoutId]`) and making `/wallet` a real, checkout-independent payment-method management page (see §5, §7.6 discrepancy #6, §7.2's `payment_method`/`payment_attempt` rows). Ticket and subscription checkout now share one `PaymentMethodSelector` component for picking/adding a saved method during payment. **The "remaining limitation" this item originally noted (no payment gateway, `payment_attempt` stuck at `initiated`) is resolved as of 2026-08-27** — see item 5 and §17's 2026-08-27 entry: Paystack now drives `payment_attempt` to `succeeded`/`failed`/`refund_pending` for real.

---

## 17. Potential Improvements (derived from the above, not yet implemented)

- Resolve the Next.js 16 Cache Components TODOs left across every route rather than leaving them commented out indefinitely.
- **Resolved 2026-08-23**: Hubtel OTP requests moved server-side; the Supabase-session-issuing part of phone/OTP sign-in was completed. See §16 items 3/4/10.
- Generate and adopt Supabase TypeScript types (`supabase gen types typescript`) to remove manual `as unknown as X` casts and catch schema drift at compile time.
- **Resolved 2026-08-25**: RLS is now enabled on most tables (see §7.1/§8) — this item is no longer open.
- Verify directly against the live database whether `event_media`, `payment_method`, `wallet`, `story`, `event_share`, and `media_audit` truly have no partitions (or whether the pull simply missed them), and either add partitions or fix the pull. Add new monthly partitions for `review` going forward (currently stops at October 2025).
- **Resolved 2026-08-18**: Paystack payment flow implemented (test mode), and `generateTicket` now receives a real `transaction` row id for paid events (see §7.6 discrepancy #2).
- Fix `src/app/api/user-profile/route.tsx` to query the real `user_profile_details` view instead of the non-existent `user_profile_detail`.
- Fix `useUserProfile.ts` to stop reading `displayName`/`email`/`phone`/`createdAt`/`lastSignInAt` from `user_info` (columns that don't exist) — either add real columns for these or source `email`/`phone`/timestamps from the Supabase Auth user object instead.
- **Resolved 2026-08-16**: `payment_method` is wired up to a real, checkout-independent `/wallet` page (see §5, §7.6 discrepancy #6).
- **Resolved 2026-08-17**: `/transactions` was rebuilt into an analytics + history page sourced from `ticket_checkout`/`subscription_checkout` instead of the permanently-empty `transaction` table (see §5's Transactions entry, item 5 above). No organizer-facing transactions view was added; organizer revenue stays on the separate `/manage/dashboard`.
- **Resolved 2026-08-27** (supersedes the "remaining gap" notes previously attached to the two entries above): Paystack now drives `payment_attempt.status` all the way to `succeeded`/`failed` for real — popup checkout, saved-card/mobile-money direct charge, mobile-money OTP, and the webhook at `src/app/api/paystack/webhook/route.ts` all funnel through the one `finalizePaystackPayment` function, so client-triggered verification and the webhook race safely (whichever resolves first does the real work; see `src/utils/finalizePaystackPayment.ts`). `transaction` is populated by real charges, not unused. Refunds are implemented too, not a stub: `issueRefund.ts` calls Paystack's real refund API and flips `transaction.status` to `refund_pending`/`refunded` via the `record_refund_hold` RPC; `cancelUserTicket.ts` only requests one once every ticket sharing a transaction is cancelled (Paystack refunds a whole charge, not partial amounts).
- **Resolved 2026-09-04**: `ticket.ticket_code` has a partial unique index and `ticket_type.price`/`quantity` and `promo_code.discount_percentage` have `CHECK` constraints (see §16 item 13b). `ticket_type.type` is intentionally free text.
- Either attach `log_user_changes()` to a trigger and create the `audit_log` table it expects, or remove the function if it's dead.
- Consider a full Cache Components migration (`cacheComponents: true` in `next.config.ts`) to remove the English-first-paint flash accepted in item 17, using `<Suspense>` boundaries instead of a client-side locale correction. This is the officially-recommended long-term direction (matches the "Cache Components adoption" TODOs already left across ~30 route files) but is a large, incremental, multi-session migration with its own landmines (any `new Date()`/`Math.random()`/`crypto.randomUUID()` used during server render breaks the build immediately once the flag is on, opt-out or not) — not audited in this pass.
- Fix the duplicated `/auth` check and the `/user-account` vs `/user` prefix overlap in `updateSession()`'s public-route logic.
- Standardize on a single OTP provider for both sign-in and phone-update flows.
- Rename `src/landing Page` to remove the space, if/when a broader refactor touches that area.
- Update `README.md` to describe the actual project instead of the `create-next-app` default.
- Add a `PRD.md` or equivalent product doc, since the current one is a placeholder.

---

## 18. Places Feature (Phase 1)

**Confirmed** (verified against [supabase/migrations/20260820090000_add_places_feature.sql](supabase/migrations/20260820090000_add_places_feature.sql) and [supabase/migrations/20260821090000_add_place_id_to_create_event.sql](supabase/migrations/20260821090000_add_place_id_to_create_event.sql), the same way §7 was verified against its own migration rather than assumed from application code)

Places is a second first-class content type alongside Event — restaurants, pubs, gyms, hotels, and similar venues that users can discover and optionally connect to Events (an Event can happen "at" a Place). Built on branch `feature-places-discovery`, following the reuse-first conventions documented elsewhere in this file (Server Action `{status, message?, data?}` return shape, cursor-pagination via `src/utils/pagination.ts`/`src/types/pagination.ts`, the atomic-RPC pattern `create_event`/`create_place` both follow, the same Cloudinary upload chokepoint pattern). At the time this section was written, Place tables had no RLS, matching every other table in this schema as a deliberate decision — **that has since changed**: RLS was enabled on the `place`/`place_category`/`place_photo`/etc. tables by `20260825105513_enable_rls_places_batch3.sql` (see §7.1's RLS note).

**New routes**:
- `/explore`, `/explore/[location]` — the new primary discovery entry point, replacing `/events/location/[location]` as the destination linked from the landing page and primary nav (Header/SideBar/MobileNavBar). Has Events/Places tabs (`?tab=events|places`, shallow-URL-synced, same pattern as `/manage/my-events`'s `MyEventsTabs.tsx`). The old `/events/location/[location]` route is untouched and still reachable — not linked from primary nav anymore, but not removed.
- `/places/[slug]` — Place details page, rendered per request (`dynamic = "force-dynamic"`, decision D7), mirrors `/events/[eventCode]`'s structure (hero, primary actions, About/Hours/Services/Photos/Location/Contact/Upcoming Events/Reviews/Similar Places).
- `/manage/places`, `/manage/places/[placeId]` — organizer-side list + tabbed management page (Details/Photos/Hours/Services/Reviews/Insights), gated by a new `useIsPlaceOwner()` hook (mirrors `useIsOrganizer()`).
- `/user/[username]/places` — a profile's owned places (public, like Posts — not gated to the profile owner the way Favorites is).
- `/user/[username]/favorites` was extended (not replaced) to show a second "Favorite Places" section alongside the existing "Favorite Events" section.

**New database tables** (all non-partitioned — deliberately, since several existing partitioned tables in this schema were pulled with zero partitions defined and can't accept inserts, see §7.5 — and none have RLS, per the confirmed decision above):
- `place_category` — a real lookup table (14 seeded rows: Restaurant, Food Spot, Pub, Nightclub, Gaming Center, Cinema, Gym/Fitness, Hotel, Supermarket, Skating, Go-Karting, Entertainment, Recreation, Other), unlike `event_category`/`event_type` which remain a hardcoded TS array (`src/data/eventCategoriesAndTypes.ts`).
- `place` — the core record (`owner_id → user_info`, `category_id → place_category`, `location geography(Point,4326)` + `address jsonb` mirroring `event`'s shape, `cover_public_id`/`cover_version`, `status`, `temporary_status`/`temporary_status_note` for owner-overridden closures, `claimed`/`verified` booleans as foundation-only columns for a future claim/verification flow — no claim UI exists yet).
- `place_photo`, `place_opening_hours` (multiple rows per `day_of_week` supported, for split shifts), `place_service` (price always nullable), `place_review` (`UNIQUE(place_id, reviewer_id)` — one review per user per place, enforced at the DB level; deliberately a separate table from `review`, not shared/polymorphic, since `review.reviewed_id` is hard-wired to a person via an organizer-attendance gate baked into `postReview.ts` that place reviews don't use), `place_report` (moderation foundation only, no admin UI), `favorite_place` (mirrors `favorite`'s shape rather than adding a polymorphic column to it), `place_analytics_event` (view/direction_click/phone_click/whatsapp_click/website_click/booking_click — Phase 1's "basic insights", explicitly not claiming verified physical visits).
- `event.place_id` — one additive, nullable column on the existing `event` table (`ON DELETE SET NULL`), so an Event can optionally reference a Place as its venue.

**New RPCs**: `create_place` (atomic multi-table insert — place + opening_hours + services — idempotent via `client_request_id`, same pattern as `create_event`), `get_nearby_places`/`get_filtered_places` (PostGIS radius search + filters, cursor-paginated on `(distance_km, id)`, mirroring `get_nearby_events`/`get_filtered_events`), `place_is_open_now` (single source of truth for open/closed, used by `get_filtered_places`'s "open now" filter; a separate pure-TypeScript mirror, `src/utils/computePlaceOpenStatus.ts`, drives the richer client-side "closes at X" display). `create_event`'s signature was changed (`DROP`+`CREATE`, since Postgres has no `ALTER FUNCTION ... ADD PARAMETER`) to add one trailing `p_place_id uuid DEFAULT NULL` param — existing callers are unaffected.

**Server Actions**: ~30 new files under `src/actions/` (`postPlace`, `updatePlace`, `getPlaceBySlug`, `getNearByPlaces`, `getQueriedPlaces`, `getOrganizerPlaces` — accepts an optional `username` to view any profile's places, falling back to the authenticated caller's own when omitted — `getPlaceCategories`, `addPlaceService`/`updatePlaceService`/`removePlaceService`, `updatePlaceOpeningHours`, `setPlaceTemporaryStatus`, `savePlacePhotoToCloudinary`/`getPlacePhotoUploadSignature`/`addPlacePhoto`/`removePlacePhoto`/`reorderPlacePhotos`, `addPlaceToFavorite`/`removePlaceFromFavorite`/`checkIfPlaceIsFavorited`/`getUserFavoritePlaces`, `postPlaceReview`/`getPlaceReviews`/`getPlaceRating`/`respondToPlaceReview`, `reportPlace`/`reportPlaceReview`, `getPlaceUpcomingEvents`, `logPlaceEngagement`/`getPlaceInsights`, `getUserPlaceRole`) — see `src/actions/` itself as the source of truth, same convention §9 already establishes for events.

**UI**: a new `src/places/` feature folder (atoms/molecules/organisms), following the same per-feature atomic-design precedent as `src/wallet/`/`src/settings/`/`src/userAccount/` (`src/events/` does not actually exist in this repo despite being referenced in some docs — `src/wallet/` is the real precedent). The "Post" button (`EventUploadButton.tsx`, `SideBar.tsx`) became a "Create" popover (`src/places/molecules/CreateMenu.tsx`) offering Event or Place.

**Explicitly deferred to Phase 2/3, not built in this pass**: map/list toggle view, Place verification badge UI, Claim Place flow UI (DB columns exist, no UI), Featured Places / paid promotion (no `Promotion` table — no consumer yet, and monetization was explicitly deferred until organic demand exists), bookings, verified-visit review signals, business subscriptions, and any new notification system (no notification infrastructure exists anywhere in this codebase to extend — a separate future initiative, not silently skipped). The Explore page's "Popular Places" and "Featured Places" sections were likewise omitted (no ranking RPC / no promotion flag exists yet); "Top Rated" uses a small client-side re-sort of an already radius-and-rating-filtered page rather than a dedicated rating-sort RPC parameter.

**Resolved (2026-08-21):** both migrations above have since been applied to the live linked Supabase project (`sderrexhawjbmsugndcq`) and verified by direct read-back (`place`/`place_category`/all Phase 1 RPCs confirmed present, `create_event`'s new signature confirmed live). They were not applied via `supabase db push` — the project's migration history has pre-existing drift unrelated to this feature (~33 remote-applied migrations with no matching local files, present before this branch started) that made `db push` refuse to run. Applied instead via `supabase db query --linked --file <path>`, then recorded in history via `supabase migration repair --status applied`. All Phase 2 migrations (§20) used this same verified path.

**Needs Investigation**
- `getPlaceUpcomingEvents`'s attendance/price joins were added to match `EventCard`'s expected shape, but weren't exercised against real ticket data.
- The pre-existing migration-history drift noted above (remote history references ~33 migration file names not present in this repo's `supabase/migrations/`) predates this feature and wasn't caused by it, but is worth investigating/reconciling properly (e.g. via a careful `supabase db pull`) before relying on `supabase db push` for future work.

---

## 19. Notifications (Places Phase 2, Milestone 1)

**Confirmed** (verified against [supabase/migrations/20260823090000_add_notifications.sql](supabase/migrations/20260823090000_add_notifications.sql), applied live before this milestone's code was written)

Genuinely new infrastructure — no notification system of any kind existed before this (§18 explicitly noted this as deferred). `src/components/atoms/Notification.tsx` is an unrelated stateless toast component and is not part of this system.

**Database**: one general-purpose `notification` table (see §7.2), RLS-enabled (2026-08-25, see §7.1), no partitioning.

**Server Actions** (`src/actions/`): `createNotification.ts` (internal helper only — not safe to call from `"use client"` code, since it performs no auth check; accepts an optional pre-built Supabase client so callers with no cookie session, e.g. webhooks/cron, can still write notifications, mirroring the `authOverride` precedent in `finalizePaystackPayment.ts`/`generateTicket.ts`), `getUserNotifications.ts` (auth required, cursor-paginated `PaginatedResult<NotificationType>`, same `SimpleCursor`/`keysetOlderThan` pattern as `getPlaceReviews.ts`), `getUnreadNotificationCount.ts` (auth required, count-only), `markNotificationRead.ts` and `markAllNotificationsRead.ts` (both auth + ownership-scoped via `.eq("user_id", user.id)`).

**Types**: `src/types/notificationType.ts` — manual `NotificationType`/`CreateNotificationInput` interfaces, matching this repo's no-generated-types convention.

**UI**: `src/components/organisms/NotificationBell.tsx` — a bell icon + unread-count badge in `Header.tsx`'s signed-in desktop nav row, shown to every signed-in user (not gated by `isOrganizer`/`isPlaceOwner`). Click opens a hand-rolled anchored popover (same convention as `src/places/molecules/CreateMenu.tsx` — click-outside + Escape to close) containing an `InfiniteList` of notifications. Unread rows are distinguished by both a background tint and a dot (not color alone). `src/hooks/useUnreadNotificationCount.ts` backs the badge with a 30s `staleTime`/`refetchInterval`. **Not added to `MobileNavBar.tsx`** — its bottom bar is a fixed 5-slot layout (Home/Search/Transactions/Wallet/Account) with no clean slot for a 6th icon; left as a future call if mobile needs it.

**Not built in this pass**: no notification-producing call sites were added anywhere (event reminders, place-review replies, etc.) — `createNotification` exists as infrastructure only, ready for a future milestone to actually call it from relevant flows. **Update (§20 below):** subsequent Phase 2 milestones did wire up real trigger points (claim review, booking status changes, promotion activation) — the "infrastructure only" state above describes Milestone 1 specifically, not the current state of `createNotification`'s callers.

**Update (mobile production-refinement pass, `20260905090000_add_notification_metadata.sql`, applied live via MCP):** the `notification` table gained `data jsonb NOT NULL DEFAULT '{}'` (`{ kind, eventId?, placeId?, placeSlug?, ticketId?, reviewId? }` — the structured target, preferred over parsing `link`), `image_public_id text`, `image_version varchar(10)` (the row's thumbnail — event flyer / place cover). No RLS change (still app-layer only). `createNotificationCore` / `CreateNotificationInput` / `NotificationType` carry the new fields; `sendPushToUser` ships `data` in the Expo push payload. New producers: `ticket_confirmed` (`generateTicket` `after()`, notifies the buyer), `event_featured` / `place_featured` (`activate{Event,Place}Promotion`), `review_reply` (`respondToEventReview` + `respondToPlaceReviewCore`, notifies the *reviewer*, skips self-replies). Mobile `notificationTarget()` (`apps/mobile/src/features/notifications/notificationLink.ts`) resolves a notification to a native route from `data` first; the mobile list is a grouped `SectionList` with thumbnails; the push-tap handler routes through the same translation.

**Update (refinement follow-up round, see `docs/mobile/16`):** two bugs meant most of the producers above never actually wrote a row. (1) `notification` **does** have RLS (owner-only SELECT/UPDATE, **no INSERT policy** — `20260825105625_enable_rls_social_batch4`; the "No RLS change / still app-layer only" note above was wrong), so every producer running on a session client silently failed the insert. `createNotificationCore` now always inserts via `getSupabaseServiceClient()` (fallback to the passed client only if the service-role env is unset) — one choke point, so all producers work regardless of transport. (2) `ticket_confirmed` was in an `after()` callback that the Paystack webhook path drops on suspend — now awaited inline. New producer **`review_received`** (`20260906090000_notify_on_review_posted`, applied via MCP): AFTER INSERT triggers on `event_review` / `place_review` notify the organizer / owner — `SECURITY DEFINER` (they write for a different user; `notification` INSERT is RLS-locked), `search_path=''`, `EXECUTE` revoked from `anon`/`authenticated`; `data.kind = "review_received"`, routes to the owner's review screen. This is the transport-agnostic answer to reviews being creatable from both the web action and a direct mobile client insert. Still **not** fixed: `payment_attempt.status` sync, and no INSERT RLS policy was added (service-role write is the deliberate route).

---

## 20. Claim/Verification, Map/List View, Bookings, and Featured Places (Places Phase 2, Milestones 2–5)

**Confirmed** — all migrations below applied and read-back-verified against the live linked Supabase project via the same `supabase db query --linked --file` + `migration repair` path documented in §18's resolved note.

### Claim / Verification (Milestone 2)
This schema had zero admin/moderator role before this migration — confirmed by grepping the whole codebase during planning. Adds `user_info.is_admin boolean DEFAULT false` (the one and only admin surface introduced) and `place_claim_request(place_id, claimant_id, note, contact_phone, contact_email, status: pending/approved/rejected, reviewed_by, reviewed_at)`, with a partial unique index allowing only one pending request per (place, claimant). Claiming never auto-transfers ownership — only the `approve_place_claim(request_id, admin_id)` RPC does that, atomically reassigning `place.owner_id` and setting `claimed = true, verified = true` (claim-review IS the verification signal in this phase — no separate document-upload flow exists). New actions: `getIsAdmin`, `submitPlaceClaimRequest`, `getPlaceClaimRequests`, `reviewPlaceClaimRequest`. New route `/admin/place-claims` — intentionally the only admin page in the app, gated both by the proxy's auth requirement and its own server-side `is_admin` re-check (not just hidden UI). `VerifiedBadge.tsx` shown on `PlaceCard`/details hero when `place.verified`.

### Map / List View (Milestone 3)
UI-only, no schema change — reuses `get_filtered_places`/`getQueriedPlaces` as-is. `src/places/organisms/PlacesMapView.tsx` (new — `MapPicker.tsx` is single-marker-only and wasn't reusable for multi-place discovery) renders one Google Maps marker per place with `map.fitBounds()`, marker-click opening a responsive bottom-sheet/side-panel preview. Toggle lives at `?view=list|map` on `/explore/[location]`, preserving every other active filter.

### Bookings (Milestone 4)
Confirmed scope: **reservation request only, no in-app payment** — the owner accepts/declines, money (if any) changes hands off-platform. `place_booking(place_id, service_id NULL, customer_id, requested_time, party_size, note, status: pending/accepted/declined/cancelled)`. New actions: `requestPlaceBooking`, `getPlaceBookings` (owner), `respondToPlaceBooking` (owner), `cancelPlaceBooking` (customer), `getUserBookings`. New "Bookings" tab on `/manage/places/[placeId]` (owner) and on the user profile (`/user/[username]/bookings`, `isCurrentUser`-gated like Favorites — a person's own bookings aren't public). Each status change fires a notification via `createNotification`. **Known pre-existing quirk, not introduced here:** like the existing Favorites tab, `/user/[username]/bookings` is self-scoped (always shows the signed-in viewer's own bookings) rather than genuinely reading the `:username` path segment — visiting another user's bookings URL directly shows your own data, not theirs.

### Featured Places (Milestone 5)
The one Phase 2 area touching real payments — confirmed design decisions, made explicitly with the user before implementation:
- **No `organizer_ledger_entry` row is written.** That table's columns/RLS/CHECKs are hard-wired to "money owed TO an organizer" (payout semantics) — verified by reading `20260819110000_add_organizer_finances_ledger.sql` in full. Promotion revenue is money Abonten keeps, the opposite direction, so it's recorded only via the existing gateway-agnostic `transaction` table (new `reason: 'Promotion_Purchase'`).
- **`place_promotion_checkout` mirrors `subscription_checkout`'s exact column shape** (verified live before writing the migration) — a genuine one-off, non-inventory purchase, not `ticket_checkout`'s reservation/promo-code machinery.
- **Pricing lives in a seeded config table**, `place_promotion_tier(duration_label, duration interval, price, currency, is_active)` — 4 seeded rows (24h/3-day/7-day/1-month) — not hardcoded UI constants, per the spec's explicit instruction. Editable later by direct DB edit, same precedent as `place_category`.
- **`place_promotion(place_id, tier_id, starts_at, ends_at, promotion_checkout_id)`** is the actual "currently featured" record — whether one is active is always computed (`ends_at > now()`), never stored.
- **`payment_attempt`** gained a third nullable `place_promotion_checkout_id` FK; its "exactly one checkout target" CHECK became a 3-way exactly-one check (integer-cast-and-sum idiom, `= 1`).
- **`src/utils/finalizePaystackPayment.ts` — the single authoritative verify+finalize path used by every payable thing in this app (tickets, subscriptions, and now promotions) — gained a third branch**, calling the new `activatePlacePromotion.ts` (mirrors `activateSubscription.ts`). `src/utils/paymentAttempt.ts`, `src/actions/createPaymentAttempt.ts`, and `src/components/organisms/PaymentMethodSelector.tsx` (new `kind: "promotion"` variant) were extended the same way — no parallel payment path was introduced.
- **`get_active_place_promotions()`** RPC (a fourth member of the `get_nearby_places`/`get_filtered_places`/`place_is_open_now` family) powers the Explore page's real Featured Places section — `ORDER BY random()` per request, so no single business can buy the top slot and permanently keep it, per the spec's explicit fairness requirement; PostgREST's query builder can't express `ORDER BY random()`, which is why this needed to be an RPC rather than a plain `.select()`. Each card is labeled "Sponsored" (`SponsoredBadge.tsx`, deliberately styled distinct from `VerifiedBadge`/rating colors so it never reads as a quality signal) and fires a `promotion_impression` `place_analytics_event` on render.
- New "Promotion" tab on `/manage/places/[placeId]` (tier picker → `insertPlacePromotionCheckout` → `/checkout/[checkoutId]?type=promotion`, a new branch alongside the existing ticket/subscription branches on that page).
- Same environment limitation as everywhere else in this session: Paystack itself operates in test mode (per §5/§9's existing notes) — this was not switched to live payments, and end-to-end payment success wasn't exercised against a real Paystack charge in this pass, only verified by schema/RPC read-back and `tsc`/build.

**Needs Investigation**
- End-to-end live testing of all four Milestone 2–5 flows (approve a real claim, toggle the map view, accept a real booking, complete a real Featured Places Paystack test-mode charge) has not been performed in this session — only static verification (`tsc`, Biome, `npm run build`, and direct read-back queries against the live schema) was done, consistent with every other Places milestone in this document.

---

## 21. Event Cancellation → Refund Flow

**Confirmed** (verified against `supabase/migrations/20260902150000_add_event_cancellation_refund_flow.sql`, applied and read-back-verified live on the linked project the same way every other migration in this document was)

**Before this change:** `cancelEvent.ts` was a one-line stub — `UPDATE event SET status='canceled' WHERE id=? AND organizer_id=?` — with no idempotency check (cancelling a `draft`/`completed`/already-`canceled` event silently "succeeded" again) and zero awareness of tickets, attendance, checkouts, transactions, or notifications. A real, working attendee-initiated refund pipeline already existed (`cancelUserTicket.ts` → `issueRefund.ts` → Paystack `/refund` → webhook confirms `refund.processed`/`refund.failed`), but nothing wired organizer-initiated cancellation into it. `RefundButton.tsx` (shown on every event card's menu, to every user) was a dead stub with no `onClick` handler at all — deleted as part of this change, not repurposed.

**What changed — two new `SECURITY DEFINER` Postgres functions, no new tables/columns:**
- **`get_event_cancellation_impact(p_event_id uuid)`** — read-only. Returns `paid_ticket_count`/`free_ticket_count`/`attendee_count` for the organizer's confirmation dialog, computed server-side (never trusting client assumptions). Must be `SECURITY DEFINER`: an organizer's own session can't read other users' `ticket`/`attendance` rows under RLS, even for their own event.
- **`cancel_event_and_release_tickets(p_event_id uuid)`** — the atomic operation. Gates on `event.status IN ('draft','published')` before flipping to `canceled`; a second/retried call always fails cleanly (distinguishable messages for "already cancelled" vs "not found/owned" vs "not cancellable") instead of re-running any side effect — this is the idempotency guard, no separate locking needed. In one `WITH`-chained statement it then cancels every `active`/`used` `ticket`, every `attending` `attendance` row, and every `paid` `ticket_checkout` row for the event, and **inserts one `notification` row per affected attendee** (not per ticket — deduplicated, copy branches on whether that attendee had a paid ticket). The notification insert had to live inside this `SECURITY DEFINER` function because `notification` has **no INSERT RLS policy at all** (`20260825105625_enable_rls_social_batch4.sql` — owner-only SELECT/UPDATE; its own comment says inserts are meant to be system-generated) — a normal session client, even the organizer's own, cannot insert a notification row for a different user. This is the same class of problem `record_organizer_earning`/`approve_place_claim` already solve the same way. **This also means the pre-existing cross-user `createNotification.ts` call sites (`reviewPlaceClaimRequest.ts`, `respondToPlaceBooking.ts`) are, on inspection, silently failing under RLS today** — a normal admin/owner session calling `createNotification` targeting a *different* user's `user_id` has no INSERT policy to satisfy. This is a pre-existing bug predating this change, flagged here per this document's own practice of surfacing discrepancies rather than silently living with or silently fixing them; **not fixed as part of this change** (fixing it generically is a broader decision than this task's scope — this change only routes its own notification writes around the gap via `SECURITY DEFINER`, the same way the ledger RPCs already do).
- The actual Paystack refund call is deliberately **not** inside the RPC (an HTTP call can't be part of a Postgres transaction). The function returns the deduplicated list of `(refund_transaction_id, attendee_user_id, paystack_reference, transaction_amount, transaction_currency, event_title)` for transactions that actually need a refund (`amount > 0`, filtering out free/fully-discounted tickets the same way `getUserTicketRefunds.ts` already does); `cancelEvent.ts` drives the **existing, unmodified** `issueRefund.ts` over that list afterward. `issueRefund.ts` is already idempotent (checks `transaction.status` before doing anything), so a partial failure here is safely retryable and never leaves the system claiming a refund succeeded when it didn't.

**Server Actions:**
- `cancelEvent.ts` — rewritten. Calls the RPC, maps its distinguishable error messages to clear product-language responses (409 already-cancelled, 403 not-owned, 409 not-cancellable), then `Promise.allSettled`s `issueRefund` over the returned transactions, and fires cancellation emails via `after()` (non-blocking, mirrors `ticketPurchaseNotification.ts`'s pattern) for paid attendees only. Returns `{refundsInitiated, refundsFailedToStart}` so the UI never overstates success.
- `getEventCancellationImpact.ts` — new, thin wrapper around the read-only RPC, powers the confirmation dialog.
- `eventCancellationNotification.ts` — new. Uses `getSupabaseServiceClient()` (not a cookie session) to resolve each affected attendee's email via the Admin API, since the organizer's own session can't look up other users' emails — the same "identity already proven before using the service client" precedent `serviceClient.ts` documents for its other callers (the organizer's identity and event ownership were already verified by `cancelEvent.ts`/the RPC before this ever runs). Env-gated on `RESEND_API_KEY` exactly like `ticketPurchaseNotification.ts`; never claims a refund is complete, only "processing," since `transaction.status` is `refund_pending` (not `refunded`) the moment this email is sent.

**UI:**
- `CancelButton.tsx` fetches `getEventCancellationImpact` when the confirm dialog opens and branches its copy: paid tickets sold → explicit refund warning; free registrations only → attendee-notification copy; no attendees → plain confirmation. All branches state the action cannot be undone. Cancel-label changed from "Keep Event" to "Go Back".
- `TicketsList.tsx` (My Tickets): a cancelled ticket's card now shows **"Cancelled by organizer"** vs plain **"Cancelled"**, derived from `ticket.event.status === 'canceled'` — no new query needed, since `event:event_id(*, ...)` was already selected by both `TICKET_WITH_EVENT_SELECT`/`TICKET_REFUND_SELECT`. A new **`RetryRefundBtn.tsx`** appears when `getRefundStatusLabel` reports "Refund failed" (i.e. `transaction.status` still `successful` but `refund_requested_at` is set), calling `issueRefund.ts` again — safe because it's already idempotent. No new tabs were added: a paid cancelled ticket already surfaces under the existing Refunds tab (`transaction.amount > 0`), a free one under the existing Cancelled tab — this flow only needed to populate those existing states correctly, not build new ones.
- `EventCardMenuModal.tsx`: the dead `RefundButton` stub removed entirely; "Cancel Event"/"Manage Promo Codes" are hidden once `event.status === 'canceled'`, replaced with a plain "This event has been cancelled" line.

**Refund behavior — be explicit about what actually happens:** A refund is **requested** from Paystack (test mode, same as every other payment path in this app) the moment `cancel_event_and_release_tickets` returns a transaction to refund — it is not "issued" or "completed" at that point. `transaction.status` moves `successful → refund_pending` on a successful request; only the Paystack webhook's `refund.processed`/`refund.failed` events (pre-existing, unmodified — `src/app/api/paystack/webhook/route.ts`) move it to the terminal `refunded` state or back with `refund_requested_at` marking a failed attempt. No UI or notification/email copy in this change ever states a refund has completed. The refund destination is whatever Paystack's original payment channel was for that transaction — **not** a specific phone number: `transaction.phone_number` is confirmed always `NULL` in the current insert path (`finalizePaystackPayment.ts`), so no copy anywhere claims money goes to "the Mobile Money number used" specifically, only "the payment method used for your ticket."

**Not built / explicitly out of scope:** fixing the general `createNotification.ts`/notification-RLS gap described above; keeping `payment_attempt.status` in sync with `transaction.status` on refund (still a dead status, pre-existing gap, §16 item unchanged); an organizer-entered cancellation reason (not requested); real-time push of the cancellation to an already-open attendee browser tab (no websocket infrastructure exists anywhere in this app — an attendee sees the update on their next fetch/navigation, same as every other piece of state in this app).

**Needs Investigation**
- End-to-end live testing (actually cancelling a real paid event, watching a real Paystack test-mode refund request and webhook confirmation, watching the email actually arrive) was not performed in this session — verified by `tsc`, Biome, `npm run build`, and direct function-signature read-back against the live schema only, consistent with how every other Paystack-touching milestone in this document is qualified.

---

## 22. Customer-Paid Service Fee Model

**Confirmed** (verified against `supabase/migrations/20260903130000_add_customer_paid_service_fee.sql` and its follow-ups `20260903140000` … `20260903190000` — all applied and read-back-verified on the live linked project via `mcp__supabase__apply_migration` + `execute_sql`, the same way every other migration in this document was. The `fix_*` follow-ups correct issues found by post-apply testing against a real organizer's data:
> - `20260903160000` / `20260903170000`: no `min()`/`max()` aggregate exists for `uuid` in PG15, so `record_platform_fee` and `get_user_transaction_history` use `(array_agg(...))[1]` instead. `record_platform_fee` had been erroring on every call since `20260903130000` (non-fatal — `finalizePaystackPayment` logs and continues).
> - `20260903180000` / `20260903190000`: **three pre-existing bugs in the organizer finance RPCs**, unrelated to the fee model but surfaced while checking that a purchase shows up in the organizer's pending balance. `get_organizer_finance_overview` threw *"column reference currency is ambiguous"* (a regression — `20260822090000` fixed it, then `20260826205840_add_refund_hold_ledger_accounting` re-`CREATE OR REPLACE`d it without the fix); `get_organizer_pending_earnings` and `get_organizer_ledger_transactions` threw *"character varying(3) does not match expected type text"* (the `varchar`→`text` cast for `organizer_ledger_entry.currency` that `20260822090000` added to `..._overview` was never added to these two). Net effect: **`/finances` Overview, its Pending-earnings list, and `/finances/transactions` all errored on every load** — the Overview rendering zeros is the symptom. Fixed by aliasing/qualifying and casting `currency::text` in all three.).

**Before this change** the fee model was self-contradictory: `src/utils/checkoutPricing.ts`'s `CHECKOUT_FEE_RATE = 0.02` was already added ON TOP of the ticket price for the customer to pay (in `createPaymentAttempt.ts` / `checkoutPaymentPreparation.ts`, previewed by `CheckoutModal.tsx` / `PendingCheckoutsBasket.tsx`), **and** `record_organizer_earning()` separately DEDUCTED 2% from the organizer's `organizer_ledger_entry` earning — so Abonten collected ~4% and the organizer never received the full ticket price they set.

**Now:**
- **Organizer receives 100% of the ticket price they set.** `record_organizer_earning()` was replaced: the `earning` row is `amount = gross_amount = ticket_checkout.total_price`, `fee_amount = 0`. Settlement (`is_event_settled()`, 48h after the event ends) and payout logic are unchanged — the organizer's full ticket price flows pending → available exactly as before. **Forward-only**: pre-existing `earning` rows keep their locked-in 2% split; nothing backfills historical balances.
- **Abonten's service fee (5% to start) is charged to the customer on top** of the ticket price at checkout. The rate is centrally configurable in the new **`platform_fee_config`** table (`fee_rate`, nullable `currency` for per-currency overrides, `effective_from`, `is_active`) — one seeded row at `0.0500`. Read by `get_active_platform_fee_rate(currency)` (used by the Postgres RPCs) and, for the client checkout preview, by `getServiceFeeRate.ts` → `useServiceFeeRate.ts` (React Query hook) / the server-side `src/utils/platformFee.ts` `getActiveServiceFeeRate()`. `checkoutPricing.ts` now exports `DEFAULT_SERVICE_FEE_RATE` (0.05) as a fallback only; `computeCheckoutFee(amount, feeRate?)` takes the rate. Checkout shows one combined **"Service fee"** line (no "(2%)").
- **Abonten fee revenue is recorded in the new `platform_fee_entry` table** — append-only, RLS-enabled with **no policy** (service_role / SECURITY DEFINER RPCs only; never exposed to buyers or organizers). One `fee` row per successful ticket transaction: `ticket_revenue`, `service_fee`, `total_customer_payment`, `processing_cost` (Paystack's own fee from the verify response `fees` field, threaded through `finalizePaystackPayment.ts`; NULL when Paystack doesn't report it — never assumed 0), `net_revenue` (`service_fee - processing_cost`, NULL when processing cost unknown), `fee_rate`, `currency`, nullable `event_id` (set only when the charge covers exactly one event). Written by `record_platform_fee(p_transaction_id, p_processing_cost)`, called from `finalizePaystackPayment.ts` after every ticket in the charge has been issued (ticket purchases only — promotions have no organizer/ticket split). Idempotent (`platform_fee_entry_fee_once`).
- **Refunds retain the service fee** (confirmed business rule). The refund pipeline moved into `src/utils/issueRefundCore.ts` (`issueRefund.ts` is now a thin buyer-auth wrapper — same core/wrapper split as `finalizePaystackPayment.ts`). It computes `get_transaction_refundable_amount(transaction_id)` — the proportional **`gross_amount`** (full ticket price, so legacy 2%-withheld sales still refund the customer the whole ticket price) for the transaction's tickets — and requests a **partial** Paystack refund of exactly that (via the new optional `amountInPesewas` arg on `refundTransaction()`), not the whole captured charge. If it resolves to 0, the core distinguishes a real ticket-backed accounting gap (falls back to a full refund) from an **orphan transaction with no tickets at all** (returns 400 "No tickets are linked to this payment" — the live DB has 5 such rows, early-2026 test payments where tickets were never created/linked; they are unreachable by the normal cancel flow anyway). `record_refund_hold` (organizer-ledger reversal) is unchanged. A new **`record_fee_refund_adjustment(p_transaction_id)`** writes an audit `fee_refund_adjustment` row (`ticket_revenue` negative, `service_fee` 0, `processing_cost` 0, `net_revenue` 0 — the fee was kept and a Paystack refund incurs no separate processing cost). The `refund_pending → webhook → refunded` / `refund_release` state machine is untouched; nothing marks a refund complete on request.
- **`cancelEvent.ts` (organizer-initiated event cancellation) now actually issues refunds.** It previously called the buyer-scoped `issueRefund` Server Action, which 404'd on every attendee transaction (`transaction.user_id` is the *buyer*, not the organizer). It now calls `issueRefundCore` with a **service-role client** — the `cancel_event_and_release_tickets` RPC has already verified event ownership and returned only that event's refundable transactions, so identity is proven before the core runs (same "identity already proven" precedent as `eventCancellationNotification.ts`).
- **`/transactions` (buyer history) now shows the customer-paid fee.** `get_user_transaction_history` gained `service_fee` + `total_paid` columns, and `get_user_transaction_summary`'s `amount_spent` is now fee-inclusive — both derived from `transaction.amount` (what Paystack captured) proportioned by each checkout row's ticket-revenue share, so multi-checkout basket payments split correctly and legacy sales stay exact with no rate assumption. The list headline shows `total_paid`; the detail page shows a "Ticket Price / Service fee / Total Paid" breakdown (`getUserTransactionDetail.ts` computes the same proportion in TS since `platform_fee_entry` is not buyer-readable).
- **`get_organizer_ledger_transactions()`** now suppresses the `platform_fee` display line when `fee_amount = 0` (new sales); historical 2% lines still render. **`EventFinanceSummary.tsx`** hides the "Abonten fees" row when `platformFee === 0`. The receipt email (`generateTicket.ts` → `ticketPurchaseNotification.ts`) now shows the true `transaction.amount` (ticket + fee) rather than the fee-exclusive subtotal.

**Known limitations / not done:**
- Live end-to-end payment/refund not exercised (Paystack is test-mode project-wide, per §5/§9) — verified by `tsc`, `npm run build`, Biome, and direct RPC read-back against the live schema with real transaction data.
- Paystack reports no separate per-refund processing cost (and keeps its original charge fee on a refund), so `fee_refund_adjustment.processing_cost` is recorded as a known `0`, not left NULL — this is complete, not a deferred wiring-up.

**Needs Investigation**
- The 5 orphan `Ticket_Purchase` transactions with zero tickets (2 already `refunded`, 2 `refund_pending`, 1 `successful`) — early test data; the `refund_pending` ones will never get a webhook confirmation. Harmless but could be cleaned up.

---

## 23. Admin Console (`apps/admin`) + Reporting + Observability — Phase 1

**A third app in the monorepo.** `apps/admin` (`@abonten/admin`) is a **separate, protected Next 16
App Router application** — the internal operations console. It is another authorized client of the
same `@abonten/services` shared backend; it never forks business logic. Deployed as its own Vercel
project on an internal subdomain; `SUPABASE_SERVICE_ROLE_KEY` lives only in that project's env
(never in `apps/web` client bundles, never in `apps/mobile`).

### 23.1 RBAC + admin identity (migration `20260907090000_admin_rbac.sql`)

- `admin_role` / `admin_permission` / `admin_role_permission` — seeded role→permission matrix.
  Roles: `super_admin`, `operations`, `moderator`, `finance_admin`, `support_admin`, `analyst`.
  ~38 permission keys (`reports.*`, `moderation.*`, `users.*`, `finance.*`, `monitoring.*`,
  `audit.view`, `settings.*`, `admins.manage`, …). Least-privilege: a moderator cannot touch
  finance/settings; an analyst is `*.view` only.
- `admin_user` (`user_id → auth.users`, `status active|disabled`) — presence + `active` is what
  grants console access. `admin_user_role` join grants roles; effective permissions = union.
- A trigger keeps `user_info.is_admin` in sync (true iff an active `admin_user` row exists) so the
  legacy `/admin/place-claims` page + `approve_place_claim` RPC keep working.
- Self-only SECURITY DEFINER helpers `is_staff()` / `admin_has_permission(text)` /
  `admin_effective_permissions()` — `auth.uid()`-based, matching the existing `is_admin()` pattern
  (no `p_user_id` parameter, so no cross-user disclosure).
- All RBAC tables: RLS on, **no `authenticated`/`anon` grant** — access is service-role only, from
  `@abonten/services/admin/**` behind `resolveAdminContext()` in app code.
- The mirror in code: `@abonten/core/adminPermissions` (`ROLE_PERMISSIONS`, `can()`,
  `requirePermission()`, `STEP_UP_PERMISSIONS`). Types in `@abonten/types/adminTypes`.

### 23.2 Admin auth (`apps/admin/src/lib/adminGuard.ts`)

`requireAdmin()` runs on every console page + server action:
1. Supabase SSR cookie session (Google OAuth) → a signed-in user, else redirect to sign-in.
2. `ADMIN_EMAIL_ALLOWLIST` env check → not listed: `/no-access` (console existence not revealed).
3. `resolveAdminContext(serviceClient, userId)` — re-derives active-admin status + roles from the
   DB **every request**. A disabled admin or changed roles take effect immediately.
4. **Step-up re-auth**: `users.ban` / `finance.*` / `admins.manage` / `settings.manage` require a
   fresh OAuth round-trip within 10 min (`admin_stepup_at` httpOnly cookie stamped by
   `/auth/callback?stepup=1`). `assertStepUpFresh(ctx)` guards those server actions.
`src/proxy.ts` (Next 16 middleware) is the coarse first gate — refresh cookie, bounce anon.

### 23.3 Audit log (migration `20260907090100_admin_audit_log.sql`)

`admin_audit_log` — append-only (no UPDATE/DELETE grant + a `BEFORE UPDATE/DELETE` trigger that
raises). Every mutating admin service calls `recordAdminAudit()` after the change: actor, roles,
action, target, before/after JSON, reason, request meta (ip/ua). Read-only in the console via the
Audit Logs module (`audit.view`).

### 23.4 Generic reporting (migration `20260907090200_generic_reports.sql`)

- **`report`** — polymorphic. `target_type` ∈ event/place/event_review/place_review/user_review/
  user/organizer/highlight; `category` (10 values); `status` new→under_review→awaiting_info→
  escalated→resolved/dismissed/false_report; `priority` (seeded high for fraud/safety/harassment/
  impersonation); `source` web|mobile; `dedupe_key` = `<type>:<id>`; `assigned_to`, `resolution*`.
  **Partial unique index** on `(reporter_id, dedupe_key) where status in (open set)` — one open
  report per user per target (dedup + anti-spam). RLS: a reporter may INSERT/SELECT **own** rows
  only; never UPDATE/DELETE. Triage is service-role-only.
- **`report_attachment`** + private Storage bucket `report-attachments` (`<uid>/…` key layout,
  owner-write, `is_staff()`-read; admin console mints 5-min signed URLs).
- **`report_event`** (investigation timeline) + **`admin_note`** (internal notes, immutable —
  edits create a new row w/ `supersedes_id`). Both staff-only.
- **`admin_report_group`** view + `admin_dashboard_counts()` RPC (migration `…090900`) — the
  grouped "this event has 17 reports" queue + the dashboard "needs attention" numbers in one call.
- Shared core: `@abonten/services/reports/submitReportCore.ts` — reporter id from session
  (client value ignored), target-exists + reportable check, self-report block, rolling-hour rate
  cap (10), friendly dedupe. Consumed by web action `submitReport.ts` and
  `POST /api/mobile/reports` (typed `api.reports.submit()` in `@abonten/api-client`).
- `place_report` (place-only, 0 rows) was migrated into `report` and **dropped**
  (`20260907091200`). `reportPlace.ts` / `reportPlaceReview.ts` now delegate to `submitReportCore`.

### 23.5 Content moderation (migration `20260907090300` + `20260907090800`)

- Additive nullable `moderation_state` (`visible|restricted|hidden|removed`) + `moderated_at/by` +
  `moderation_reason` on `event`, `place`, `highlight`, `review`, `event_review`, `place_review`.
  Independent of the existing `status` columns — those are untouched.
- **`moderation_action`** table (canonical log, `idempotency_key unique`).
- **`apply_moderation_action(...)` RPC** — atomic: insert action (idempotency guard) + flip
  target `moderation_state` + append `report_event` when linked. SECURITY DEFINER, service_role.
- **Public read paths exclude `hidden`/`removed`**: the 7 PostGIS discovery RPCs
  (`get_filtered_events`, `get_nearby_events` ×2, `get_events_in_window`, `get_similar_events`,
  `get_filtered_places`, `get_nearby_places`) each got
  `AND <alias>.moderation_state IS DISTINCT FROM 'hidden' AND … <> 'removed'` next to their
  `status = 'published'` filter (migration `20260907090800`, a deliberate reviewed change).
  `restricted` stays publicly visible (flagged, e.g. not featurable).
- **Every non-RPC public read is covered too** (migration `20260907091500`): the single public
  `SELECT` policy on `event`, `place`, `event_review`, `place_review`, `review`, `highlight` was
  tightened so its *public* branch (`status = 'published'/'approved'`, `USING (true)` for
  highlights) also requires `moderation_state IS DISTINCT FROM 'hidden'/'removed'`. The
  owner/organizer/reviewer branch is untouched — an organizer still sees their own hidden event on
  management pages, a place owner still sees a hidden review, the review's author still sees their
  own; the Admin Console (service-role) bypasses RLS. This is the single authoritative filter for
  detail pages, review lists, profile tabs, ratings and `/api/mobile` plain-table reads — no
  per-callsite `.or()` to forget. Verified: a real published event flipped to
  `moderation_state='hidden'` (in a rolled-back tx) became invisible to `anon` while the owner
  branch still returned it; `get_advisors` clean.

### 23.6 Observability — hybrid, self-hosted (migration `20260907090400` + `20260907091300`)

No third-party APM. Real pipeline:
- **`app_error_event`** (one row per captured error) + **`app_error_group`** (trigger-maintained
  rollup by `fingerprint`; reopens on new occurrence). Fed by `packages/core/reportError.ts`
  (`buildErrorEventPayload` + `sendErrorReport`) → `POST /api/observability/error` →
  `ingestErrorCore` (service role). Wired into `apps/web/src/app/global-error.tsx` +
  `src/lib/reportClientError.ts`, and on mobile into the root Expo Router `ErrorBoundary`
  (`apps/mobile/src/components/RootErrorBoundary.tsx`, re-exported from `app/_layout.tsx`) plus
  `ErrorUtils.setGlobalHandler` for uncaught JS errors (`src/lib/errorTracking.ts` +
  `src/lib/reportClientError.ts` — sends the Supabase bearer token when signed in).
- **`app_request_metric`** (sampled timings) + `app_request_metric_hourly` view → dashboard.
- **`health_check_result`** — `runHealthChecksCore` does **real probes** (DB, auth, storage,
  Paystack `/bank`, Resend, Hubtel, Cloudinary ping, Expo push) at `GET /api/observability/health`,
  called every 2 min by a `pg_cron` job (`abonten-health-check` → `run_scheduled_health_check()`)
  that reads URL + secret from the **`observability_config`** one-row table an operator fills in
  post-deploy. Auth is the shared `OBSERVABILITY_INGEST_SECRET` in the `x-observability-secret`
  header (query `?secret=` still accepted for a manual curl). **`run_scheduled_health_check()`
  self-reports** (migration `20260907091900`): each tick it reconciles the *previous* dispatch's
  `net._http_response` and writes a synthetic `check_key='self'` row — `ok=true` on 2xx, else
  `ok=false` with `{http_status, reason}` (e.g. a 401 = "endpoint rejected the shared secret —
  check `OBSERVABILITY_INGEST_SECRET` on the web deployment"). So a broken pipeline shows on the
  Admin Monitor as **Endpoint reachability — down** instead of an empty panel. The panel is only
  truly empty if the cron has never run once. (Route env-var fix same migration wave: the probe
  was reading `HUBTEL_CLIENT_ID/SECRET` + `CLOUDINARY_CLOUD_NAME`; corrected to
  `HUBTEL_API_CLIENT_ID/SECRET` + `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` — those two probes were
  silently skipped before.)
- **`incident`** — minimal record; full incident workflow deferred.
- Designed with a Sentry-adapter seam: the Admin UI reads DTOs from the service layer and does not
  care about the source.

### 23.7 Admin service layer (`packages/services/src/admin/**`)

Framework-free, service-role client injected, every fn re-checks its permission via
`assertPermission(ctx, …)`, mutations audited + optimistic-concurrency guarded (`expectedUpdatedAt`
→ 409) + idempotent (RPCs). Modules: `adminContext` (resolveAdminContext / recordAdminAudit /
adminError), `reports/reportsAdminCore` (list, groups, detail, assign, status, requestInfo, note,
resolve), `moderation/applyModerationActionCore`, `users/usersAdminCore` (list, detail,
setUserStatus — writes `user_info.status_id`, no hard delete), `audit/listAuditLogCore`,
`observability/*`, `settings/adminSettingsCore` (staff list, matrix, grant/revoke role,
enable/disable admin), `dashboard/getDashboardCore` (real aggregates; `PLATFORM_TZ = Africa/Accra`
= UTC+0 so UTC day boundaries are local).

### 23.8 Admin Console modules (Phase 1)

`apps/admin/src/app/(console)/`: **Dashboard** (KPIs + dependency health + needs-attention, time
ranges), **Reports & Moderation** (queue list + grouped-by-target view + investigation workspace
with permission-gated actions: assign / under-review / escalate / request-info / note / hide /
restrict / remove / restore / resolve / dismiss / false-report), **Users** (search + status
filter; detail with PII gated by `users.view_pii`; suspend/unsuspend/ban/restore with required
reason + confirm + step-up for ban), **Audit Logs** (read-only), **Monitoring** (health / error
groups with ack-resolve-ignore / request-telemetry / incidents; a banner distinguishes real
telemetry from derived operational metrics), **Admin Settings** (staff list + role grant/revoke +
enable/disable, all step-up-gated; the role matrix is code-defined). Only **Finance** and
**Analytics** render disabled "soon" in the nav.

### 23.8b Phase 2 modules (Claims · Content moderation · Catalog)

Code-only — **no migration**. All new service modules take a service-role client + a resolved
`AdminContext` and re-check the specific permission, same as Phase 1.

- **Claims** (`packages/services/src/admin/claims/claimsAdminCore.ts` + `apps/admin/.../claims`).
  Folds the standalone `/admin/place-claims` web page into the console. `listClaimsCore` /
  `getClaimDetailCore` (signed doc URLs from `place-claim-documents`, PII gated by
  `users.view_pii`) / `reviewClaimCore`. Approve reuses the **existing `approve_place_claim` RPC
  verbatim** — the only path that reassigns `place.owner_id` — passing the resolved admin's id as
  `p_admin_id` (their `user_info.is_admin` is kept true by the `admin_user` sync trigger, so the
  RPC's own check passes on the service-role client). Reject is a `status='pending'`-guarded
  update. Both audited + notify the claimant (`createNotificationCore`). `claims.view` /
  `claims.review`; step-up not required. Live smoke (rolled back): non-admin `p_admin_id` →
  "not an admin"; admin → status `approved`, `owner_id` moved to claimant, `claimed`+`verified`
  set.
  Since 2026-11-26 the list labels ownership disputes, lists them first and approving one needs
  the place's name typed (§94).
- **Content moderation** (`.../content/contentBrowseCore.ts` + `apps/admin/.../content`). One
  read-only browse per moderatable entity (event / place / event_review / place_review /
  user_review / highlight) showing each row's `moderation_state`, owner and report count, filtered
  by state (all-moderated / hidden / removed / restricted / everything) + a title/name/comment
  search. The **actions are unchanged** — the row's inline Hide/Restrict/Remove/Restore call the
  same `applyModeration` server action → `apply_moderation_action` RPC. Per-type permission
  (`events.view` / `places.view` / `reviews.view`).
- **Catalog** (`.../catalog/catalogAdminCore.ts` + `apps/admin/.../{events,places,organizers}`).
  Read-only list + detail for Events (`events.view`), Places (`places.view`), Organizers
  (`organizers.view` — anyone with ≥1 event or owned place). Detail pages show issued-ticket ×
  list-price sales (approximate; the authoritative money view is the Finance module), rating,
  reports-against, moderation state, internal notes, and deep-link to the report workspace / the
  Content tab / the Users record for any action. No mutations in these modules.

### 23.8c Phase 3 modules — Finance ops centre (READ-ONLY)

Code-only — **no migration, no mutations**. Admin-initiated refunds/payouts stay deferred (the
`finance.refund` / `finance.payout` step-up permissions exist for when that's built). New
`packages/services/src/admin/finance/financeAdminCore.ts` (`finance.view` / `transactions.view`,
service-role client, per-fn permission check):

- **Overview** (`getFinanceOverviewCore`, time-range aware, UTC=Africa/Accra): customer-payment
  totals from `platform_fee_entry` (total charged / ticket revenue / service-fee revenue /
  processing cost / net platform revenue), refund counts+amounts from `transaction.status`,
  organizer money from `organizer_ledger_entry` (earnings booked / **held** — `refund_hold` rows
  are stored NEGATIVE, magnitude withheld / outstanding = booked − paid-out − held), pending
  payouts from `payout`, plus the active `platform_fee_config` rate.
- **Transactions** — list (status / Paystack-ref-or-email search / date) + detail = full trace:
  the `transaction`, all its `payment_attempt` rows, `platform_fee_entry`, `organizer_ledger_entry`,
  tickets issued, linked `ticket_checkout`s, and the refundable-now amount via the existing
  `get_transaction_refundable_amount` RPC (fee retained). Payer email/phone gated by
  `users.view_pii`.
- **Refunds** — `transaction` rows with `status in ('refund_pending','refunded')`, showing charged
  vs refundable.
- **Payouts** — `payout` rows + organizer + masked destination (`@abonten/core/maskAccountNumber`).
- **Per-organizer finance** (`/finance/organizers/[id]`, linked from the Organizers module):
  earned / held / paid-out / outstanding, payout accounts (masked), recent ledger + payouts.

Sidebar: only **Analytics** now renders "soon". Verified: turbo typecheck 11/11 · next build
web + admin exit 0 · biome · live aggregate cross-check against prod (fee totals, tx-by-status,
ledger totals incl. the negative `refund_hold`, active rate 5%).

### 23.8d Phase 4 modules — Monitoring deepening · Incidents · Analytics

Code-only — **no migration, no new schema** (the `incident` table + `upsertIncidentCore` +
`incidentUpsertSchema` already existed from Phase 1; Phase 4 wires the UI + adds Analytics).

- **Error-group detail** (`/monitoring/errors/[fingerprint]`) — `getErrorGroupCore` (already
  present) now has a page: rollup KPIs, recent `app_error_event` samples with stack / route /
  platform / app-version / severity / context, and a from-samples breakdown by platform / version /
  route. Status controls (acknowledge / resolve / ignore / reopen) for `monitoring.manage`. The
  error-groups table row title now links here instead of an inline toggle.
- **Incident workflow** — new `upsertIncident` server action (`incidents.manage`, no step-up) +
  `IncidentPanel` client component on the monitoring page: create a new incident, inline-edit any
  incident's title / status / severity / component / summary. `status='resolved'` stamps
  `resolved_at`. CHECK-verified enums (investigating|identified|monitoring|resolved,
  low|medium|high|critical). Live insert+update smoke passed (rolled back).
- **Platform Analytics** (`packages/services/src/admin/analytics/analyticsAdminCore.ts`,
  `analytics.view`, `/analytics`) — `getPlatformAnalyticsCore`, time-range aware: all-time totals
  (users / organizers / events±published / places / tickets / gross customer payments / net
  platform revenue via head-counts + a `platform_fee_entry` sum), in-range deltas + active
  organizers, a daily series (raw `created_at` columns bucketed in JS, capped 50k rows) rendered as
  CSS bar sparklines, and top-10 events by tickets-issued-in-range + top-10 organizers by
  gross-in-range (derived from `platform_fee_entry.event_id` → `event.organizer_id`). No recharts —
  SSR CSS bars.

Sidebar: **no more "soon" items** — every planned nav entry is live. Verified: turbo typecheck
11/11 · next build web + admin exit 0 · biome · live aggregate cross-check against prod (users 10,
events 14/11 pub, tickets 18, fee gross 430 / net 17.7) + incident insert/update smoke.

### 23.8e Phase 5 modules — Global search · bulk report-group resolution

Code-only — no migration, no new schema.

- **Global search** (`packages/services/src/admin/search/globalSearchCore.ts`) — one search box in
  the console top bar → `/search?q=`. Searches users, events, places, transactions and reports by
  name / title / event-code / Paystack-ref / email, or by exact UUID (id or a report's target id).
  Each result group is only populated if the caller holds the matching view permission — you can
  only find what you can open. Read-only, per-group cap 8.
- **Bulk "resolve all N"** (`resolveReportGroupCore` in `reportsAdminCore.ts`) — the grouped
  reports view (`/reports?view=grouped`) gets a per-row control: resolve or dismiss **every open
  report sharing that `dedupe_key`** with one resolution note, optionally applying a single
  moderation action (restrict / hide / remove) to the shared target first via
  `apply_moderation_action`. Permission-gated (`reports.resolve` + the moderation perm for the
  chosen action), idempotent per report (replaying `resolve_report` on a terminal report is a
  no-op), one audit row summarising the count. Live rolled-back smoke: 3 reports on one target →
  all 3 resolved, 0 left open, replay no-op.

Verified: turbo typecheck 11/11 · next build web + admin exit 0 · biome · the group-resolve SQL
path smoke above.

### 23.9 Phase 1 — deferred / open

- ~~Admin-initiated refunds/payouts~~ **DONE** — see §23.14.
- ~~Sentry `also-send` adapter~~ **DONE** — see §23.10.
- ~~Sampled request-timing metrics / mobile request metrics~~ **DONE (mobile)** — see §23.11.
  Web + API request performance is now Sentry's job (`tracesSampleRate`); `app_request_metric`
  is fed by the mobile HTTP client only.
- ~~Runtime-editable role matrix~~ **DONE** — see §23.12.
- ~~Notification operations~~ **DONE** — see §23.13.
  _(Claims + content-browse + Events/Places/Organizers = Phase 2 §23.8b; read-only Finance = Phase 3
  §23.8c; error-group detail + incident workflow + Platform Analytics = Phase 4 §23.8d; global
  search + bulk report-group resolution = Phase 5 §23.8e.)_
- ~~Moderation filter reach~~ **DONE** (migration `20260907091500`): the public `SELECT` policies
  on all six moderatable tables now exclude `hidden`/`removed` on their public branch, so every
  non-RPC read path (detail pages, review lists, profile tabs, ratings, `/api/mobile` plain-table
  reads) is covered by one authoritative filter. See §23.5.
- ~~Mobile root `ErrorBoundary`/`ErrorUtils` → `reportError`~~ **DONE** (see §23.6).
- ~~Mobile report attachment picker~~ **DONE**: `apps/mobile/src/components/ReportSheet.tsx` now
  takes one optional screenshot/PDF, uploaded to the private `report-attachments` bucket at
  `<uid>/<uuid>.<ext>` (same pattern as the place-claim doc flow) before the report is submitted.
- ~~Web event-review / place-review / highlight report affordances~~ **DONE**: `ReviewListItem`
  renders a `ReportButton` (icon variant, hidden for the review's author) for both the event and
  place review sections; `HighlightViewer`'s `⋯` menu offers "Report this photo/video" to
  signed-in non-owners. Event detail, place detail and user profile were already wired.
- ~~Mobile report affordance parity~~ **DONE (2026-09-06)**: the native app previously only
  surfaced `ReportSheet` on place detail (place + place_review). It now also covers **event
  detail** ("Report this event"), **event reviews** (per-review "Report"), **user profile**
  (header `⋯` → report user), and the **native `HighlightViewer`** (non-owner `⋯` → "Report",
  with the sheet hoisted into `HighlightsRow` so it isn't nested inside the viewer's `Modal`).
  All route through `POST /api/mobile/reports` → `submitReportCore` (server-derived reporter id,
  dedupe, rate-limit) — no client-trusted identity.
- Still deferred: runtime-editable role matrix; Sentry adapter; the deep Web/Mobile/API monitoring
  dashboards + incident workflow.
- Ops: create the `apps/admin` Vercel project + `admin.abonten.*` DNS; set
  `OBSERVABILITY_INGEST_SECRET` in `apps/web` + insert the `observability_config` row; seed the
  first `super_admin` (`insert into admin_user … ; insert into admin_user_role …`).
- Not device/live verified: the reporting round-trip on a real device, the money-path admin
  actions (none in Phase 1), push, the health cron against a live deploy.

### 23.10 Sentry (apps/web + apps/admin + apps/mobile) — 2026-09-04

Manual setup (no wizard cruft), **one Sentry project per app**: `abonten-web`, `abonten-admin`
(both `@sentry/nextjs` v10, App Router), `abonten-mobile` (`@sentry/react-native` ~7.11, the
SDK-57-compatible version `npx expo install` picks). Same org (`abonten-hub`), one shared
org-level `SENTRY_AUTH_TOKEN`, three different DSNs.

- **Config files** (`<app>/src/`): `instrumentation.ts` (`register()` + `onRequestError =
  Sentry.captureRequestError` — covers Server Components, Route Handlers, Server Actions),
  `instrumentation-client.ts` (browser init + `onRouterTransitionStart`), `sentry.server.config.ts`,
  `sentry.edge.config.ts` (edge = `proxy.ts` / middleware). web's three inits are near-identical;
  **admin's three call one shared `src/lib/sentry.ts` factory** (`adminSentryOptions(runtime)`) so
  they can't drift — see the admin-hardening bullet below.
- **Gating**: every `Sentry.init` sets `enabled: Boolean(dsn) && NODE_ENV === "production"`, so
  local `next dev` never reports. Vercel **preview and production both send**, separated by the
  `environment` tag (`VERCEL_ENV` → `NEXT_PUBLIC_VERCEL_ENV` on the client, then `NODE_ENV`).
  `sendDefaultPii: false`. `tracesSampleRate: 0.1`. No session-replay / feedback widget.
- **Build plugin** — `import { withSentryConfig } from "@sentry/nextjs/config"` (the
  `@sentry/nextjs` root export is deprecated in v10, gone in v11). web wraps
  `withNextIntl(nextConfig)`, admin wraps `nextConfig` directly. Options: `org: "abonten-hub"`,
  `project` per app, `authToken: process.env.SENTRY_AUTH_TOKEN` (server/CI only — never
  `NEXT_PUBLIC_`, never committed; local builds skip upload when unset — one **org-level** token,
  reused across both projects), `widenClientFileUpload: true`,
  `sourcemaps.deleteSourcemapsAfterUpload: true` (maps uploaded to Sentry, not served publicly),
  `telemetry: false`, `silent: !CI`. Release name is auto-derived from the git SHA /
  `VERCEL_GIT_COMMIT_SHA`. (`disableLogger` was dropped — deprecated + a no-op under Turbopack.)
- **`global-error.tsx`**: web's also calls `Sentry.captureException` alongside its existing
  `reportClientError`; admin had no error boundary at all, so a minimal new one was added
  (`Sentry.captureException` + a plain recovery screen).
- **admin hardening** (`apps/admin/src/lib/sentry.ts`, 2026-09-04) — admin's Sentry project is its
  *only* monitoring sink, so the factory adds:
  - **noise filter** — `ignoreErrors` + a `beforeSend` that drops the guard's expected throws
    (`AdminUnauthenticatedError` / `AdminForbiddenError` — fired on every non-allowlisted or
    disabled-admin hit) plus `ResizeObserver` / `AbortError` browser noise. `redirect()` /
    `notFound()` control-flow is already dropped by the SDK.
  - **redaction** — `beforeSend` / `beforeSendTransaction` / `beforeBreadcrumb` strip
    `request.cookies`, sensitive headers (`cookie`, `authorization`, `x-*-token`, `x-supabase-*`,
    forwarded-IP), secret-looking keys in `extra` / `contexts` / `request.data`, and
    `?token=/code=/access_token=`-style query params from URLs. On top of `sendDefaultPii: false`.
  - **request identity** — `requireAdmin()` calls `tagAdminRequest(ctx)` after a caller is verified,
    setting `Sentry.setUser({ id })` + an `admin.roles` tag (role keys only, no email/PII;
    request-isolated by `@sentry/nextjs`).
  - **swallowed Server Action failures** — actions catch their throw and return an envelope, so
    `onRequestError` never sees them; `server/actions/_shared.ts` (`adminError`, since §37) routes non-expected errors through a
    local `adminError()` → `captureAdminActionError()` (`source: admin_server_action` tag).
  - **controlled test** — `GET /monitoring/sentry-check` (gated `monitoring.view`) sends one
    deliberate event and returns its id + whether the SDK is enabled; a "Send test event" button on
    the Monitoring page (`monitoring.manage`) triggers it.
- **also-send adapter (web only)**: `POST /api/observability/error` mirrors every ingested error
  into Sentry via `forwardToSentry()` — **only `platform === "web" | "api"`**, a no-op when the
  SDK is disabled. The self-hosted `app_error_event` / `app_error_group` pipeline is unchanged and
  still the primary store; Sentry is the secondary sink. (admin has no self-hosted error pipeline
  of its own — Sentry is its only client-side error monitoring.)
- **Env** (documented in each app's `.env.example`): `NEXT_PUBLIC_SENTRY_DSN` + `SENTRY_DSN`
  (same value within an app; server fallback — **web and admin use different DSNs**),
  `SENTRY_AUTH_TOKEN` (CI/Vercel only, same value both apps), optional
  `NEXT_PUBLIC_SENTRY_ENVIRONMENT`. `turbo.json`'s `build` task already declares `SENTRY_DSN` +
  `SENTRY_AUTH_TOKEN`; `NEXT_PUBLIC_*` is auto via Turborepo's Next.js framework inference.
  `.gitignore` excludes `.env.sentry-build-plugin`.
- **Mobile** (`@sentry/react-native`, project `abonten-mobile`): runs **alongside** the existing
  self-hosted `reportClientError` pipeline — that is untouched; Sentry is a second parallel sink.
  - `src/lib/sentry.ts` (new): `initSentry()` + the `reactNavigationIntegration` instance.
    `enabled: !__DEV__ && Boolean(dsn)` (DSN = `EXPO_PUBLIC_SENTRY_DSN`), `environment` from
    `EXPO_PUBLIC_SENTRY_ENVIRONMENT` else `"production"`, `tracesSampleRate: 0.1`,
    `sendDefaultPii: false`. **`release`/`dist` left unset** — auto-detected from the native
    build; setting them by hand breaks symbolication.
  - `app/_layout.tsx`: `initSentry()` at module scope (before the global JS error handler chains
    in, so uncaught errors reach both sinks); `useNavigationContainerRef()` →
    `navigationIntegration.registerNavigationContainer` for screen breadcrumbs; default export
    wrapped in `Sentry.wrap()`.
  - `src/components/RootErrorBoundary.tsx`: the route-level boundary catches render errors before
    `Sentry.wrap`'s would, so it now also calls `Sentry.captureException(error, {level:"fatal"})`
    next to `reportClientError`. `errorTracking.ts` is unchanged — Sentry's own global handler is
    already in the chain as `previous`.
  - `metro.config.js`: `getDefaultConfig` → `getSentryExpoConfig` (keeps `withNativeWind` +
    the monorepo `watchFolders` / `nodeModulesPaths`).
  - `app.json` `plugins`: `["@sentry/react-native/expo", { url: "https://sentry.io/",
    organization: "abonten-hub", project: "abonten-mobile" }]` — during `expo prebuild` (which
    EAS Build runs) this injects the Android Gradle + iOS Xcode source-map/debug-symbol upload
    steps. They read `SENTRY_AUTH_TOKEN` from the build env; nothing native is committed (CNG —
    `apps/mobile/android/` is gitignored).
- **Env**: web/admin — `NEXT_PUBLIC_SENTRY_DSN` + `SENTRY_DSN` (server fallback), `SENTRY_AUTH_TOKEN`
  (CI/Vercel only), optional `NEXT_PUBLIC_SENTRY_ENVIRONMENT`; documented in each `.env.example`,
  `turbo.json`'s `build` task declares the non-`NEXT_PUBLIC_` names. mobile —
  `EXPO_PUBLIC_SENTRY_DSN` (public, per EAS env) + optional `EXPO_PUBLIC_SENTRY_ENVIRONMENT`;
  `SENTRY_AUTH_TOKEN` as an **EAS secret** (sensitive, build-only, never bundled). `.gitignore`
  excludes `.env.sentry-build-plugin`.
- Verified: `turbo typecheck` (all 11) green; `next build` for web + admin green with the wrapper
  + admin hardening active, no deprecation / Sentry warnings; `expo config` + `expo export
  --platform android` green with the Sentry plugin + `getSentryExpoConfig`; biome clean. Not
  verified live —
  each app needs a deploy/build with its DSN set and a triggered test error; mobile also needs a
  dev-client / EAS build (native crash reporting is a no-op in Expo Go).

### 23.11 Mobile request-timing metrics — 2026-09-04

The `app_request_metric` table + `app_request_metric_hourly` rollup + the Admin › Monitoring ›
"Request telemetry" panel have existed since Phase 1 but nothing wrote to them. Now the **mobile
HTTP client feeds them**; web/API request performance is covered by Sentry Performance instead
(no 90-route retrofit, no duplicate signal).

- `@abonten/api-client` (`createApiClient`) gained a `metricSampleRate` option. Its internal
  `request()` times every call and, at that sample rate, fires a **fire-and-forget** beacon to
  `POST /api/mobile/observability/metric` with `{ route, method, statusCode, durationMs, ok }`.
  The route key has ids collapsed (`/events/:id/attendees`, `/x/:n`). The beacon never throws,
  is never awaited, and skips itself.
- New route `apps/web/src/app/api/mobile/observability/metric/route.ts` — Bearer-authed via
  `getMobileAuth` (the shared `OBSERVABILITY_INGEST_SECRET` can't ship in a mobile bundle), the
  identity is not stored, always answers `202`. Calls `ingestMetricCore(..., { platform:
  "mobile", ... })`. Added to the api-parity map (matched by the `METRIC_PATH` literal in
  `client.ts`).
- `apps/mobile/src/lib/api.ts` sets `metricSampleRate: __DEV__ ? 0 : 0.1` — off in dev so local
  traffic doesn't skew the panel.
- Admin Monitoring page copy updated: the panel is now titled "Request telemetry — mobile" and
  the banner points at the `abonten-web` Sentry project for web/API timing.
- Verified: `turbo typecheck` (web + mobile + api-client + admin) green; `next build` apps/web +
  apps/admin green; api-parity guard green; a rolled-back live `INSERT` into `app_request_metric`
  confirms `ingestMetricCore`'s column mapping and the hourly rollup. Not device-verified.

### 23.12 Runtime-editable role → permission matrix — 2026-09-04

`admin_role_permission` is now the **live source of truth** for what each role grants.
`@abonten/core/adminPermissions` keeps `ROLE_PERMISSIONS` only as the **seed** + the typed
`ADMIN_ROLE_KEYS` / `ADMIN_PERMISSION_KEYS` lists + a **safety fallback**.

- `resolveAdminContext()` (`packages/services/src/admin/adminContext.ts`) now reads
  `admin_role_permission` for the caller's roles and unions the grants (filtered to
  `ADMIN_PERMISSION_KEYS`). Fallbacks that make a bad edit non-fatal: on a read error → the
  compiled `effectivePermissions(roles)`; a role with **zero** rows → that role's compiled
  defaults; `super_admin` → **always** every known permission.
- Migration `20260907091600_admin_role_matrix_guard.sql` (live version `20260904031948`) adds
  `guard_super_admin_role_permissions()` — a `BEFORE INSERT/UPDATE/DELETE` trigger on
  `admin_role_permission` that raises `check_violation` for any `role_key = 'super_admin'` row.
  super_admin's grant set is immutable at the DB level; nothing can lock every admin out.
- `adminSettingsCore`: `getRoleMatrixCore(supabase, ctx)` is now async and returns the DB
  `{ roles, permissions, grants, lockedRoles }`; new `setRolePermissionCore(supabase, ctx,
  { roleKey, permissionKey, enabled })` — `settings.manage` + validates keys against the code
  lists + rejects `super_admin` + upsert/delete one cell + `admin_audit_log` (`action:
  "admin.role_matrix.set"`).
- Web action `setRolePermission` (`assertStepUpFresh` → core → `revalidatePath("/settings")`);
  schema `setRolePermissionSchema` in `@abonten/validation/adminSchemas`.
- Admin › Settings: the read-only matrix cards are replaced by `RoleMatrixEditor` — a
  permissions × roles checkbox grid; the `super_admin` column is 🔒 all-on/read-only; editing
  is gated on `settings.manage` + a fresh step-up. Each toggle is optimistic + `router.refresh()`.
- Verified: `turbo typecheck` 11/11 green; `next build` apps/web + apps/admin green; biome
  clean; `get_advisors` — no new lints (the new trigger fn sets `search_path`, isn't
  SECURITY DEFINER). Rolled-back live SQL smoke: a non-super cell toggles both ways +
  idempotently; a `super_admin` INSERT/DELETE (incl. `ON CONFLICT DO NOTHING`) is blocked by
  the trigger and `super_admin` still holds all 39 permissions.

### 23.13 Notification operations — 2026-09-04

Admin › Notifications: browse every user's in-app `notification` rows, re-send one, or broadcast
one to a segment.

- Migration `20260907091700_admin_notification_ops_permissions.sql` adds two permission keys:
  `notifications.send` (seeded to `operations`) and `notifications.broadcast` (super_admin-only —
  grantable later via the matrix editor). super_admin gets both from the `resolveAdminContext`
  hard-guarantee (its rows are immutable). Both are also added to `ADMIN_PERMISSION_KEYS` +
  `AdminPermissionKey`; `notifications.broadcast` joins `OPERATIONS_EXCLUDED` +
  `STEP_UP_PERMISSIONS`.
- `packages/services/src/admin/notifications/notificationsAdminCore.ts`:
  `listNotificationsAdminCore` (`notifications.view`, keyset paginated, filter type / recipient /
  unread / title-body search), `getNotificationAdminCore` (row + recipient name; email gated by
  `users.view_pii`), `resendNotificationCore` (`notifications.send` → re-runs
  `createNotificationCore` = fresh row + best-effort push; audited `notification.resend`),
  `broadcastNotificationCore` (`notifications.broadcast`; segments `all_users` /
  `event_attendees` (tickets `status in ('active','used')`) / `single_user`; chunked inserts of
  500; **in-app only, no push fan-out**; `BROADCAST_MAX_RECIPIENTS = 50_000`; audited
  `notification.broadcast` with the recipient count).
- Web actions `resendNotification` / `broadcastNotification` (the latter `assertStepUpFresh`);
  schemas `resendNotificationSchema` / `broadcastNotificationSchema` (discriminated union on
  segment `kind`).
- Admin app: sidebar entry (`notifications.view`), `/notifications` list + filter form +
  `BroadcastPanel` (client, step-up-gated), `/notifications/[id]` detail + `ResendButton`.
- Verified: `turbo typecheck` 11/11; `next build` apps/web + apps/admin green (`/notifications`
  + `/notifications/[id]` present); biome clean; rolled-back live SQL smoke — the resend row
  copy, an all-users broadcast insert, and the `event_attendees` resolve query all run clean.
  Not exercised end-to-end through the console UI.

### 23.14 Admin-initiated refunds & payouts — 2026-09-04

The Finance ops centre gains its first **money-path writes**. All three are `finance.refund` /
`finance.payout` (both in `STEP_UP_PERMISSIONS`), re-checked server-side, `assertStepUpFresh` in
the transport, and `admin_audit_log`ged with a required free-text reason.

- **Refund** — `refundTransactionAdminCore` is a thin wrapper over the existing `issueRefundCore`
  (the same second trust context `cancelEvent` uses: service-role client, no `expectedUserId`).
  No new money logic — `issueRefundCore` is idempotent, does the partial Paystack refund of the
  ticket revenue only (fee retained), and records the `refund_hold` + fee-adjustment via the
  tested `record_*` RPCs. UI: a `RefundPanel` on `/finance/transactions/[id]` (confirm step,
  hidden once `refunded` / `refund_pending`).
- **Payout settlement** — migration `20260907091800` adds `admin_settle_payout(p_payout_id,
  p_status, p_failure_reason)` (SECURITY DEFINER, `search_path=''`, `service_role`-only):
  `processing → completed` keeps the `payout_hold` (money is gone); `→ failed` / `→ cancelled`
  insert one `payout_release` ledger entry (`+abs(amount)`) so the reserved balance returns.
  Idempotent — only a `processing` payout moves, release written at most once. UI: `Settle…`
  row action on `/finance/payouts` (processing rows only).
- **Payout origination** — same migration adds `admin_create_payout(p_organizer_id,
  p_payout_account_id, p_amount, p_currency)` — a verbatim copy of `request_organizer_payout`'s
  body with the organizer id as a parameter instead of `auth.uid()` (re-verifies account
  ownership + recomputes available balance from the ledger with the same `is_event_settled` /
  `payout_hold` / `payout_release` filter). Support uses it when an organizer can't withdraw
  themselves. UI: `CreatePayoutPanel` on `/finance/organizers/[id]`. There is still no Paystack
  transfer integration anywhere — disbursement stays a manual bank transfer, then mark the
  payout completed.
- Schemas `adminRefundSchema` / `settlePayoutSchema` / `createPayoutSchema`; actions
  `refundTransaction` / `settlePayout` / `createPayout` in `apps/admin/src/server/actions/finance.ts` (one file per domain since §37).

#### 23.14b Automated payout transfers (Paystack Transfers) — 2026-09-06, **flag-gated OFF**

Closes the "payouts don't actually move money" gap — but disabled by default so production
behaviour is unchanged until the owner opts in.

- Migration `20260906125504_payout_transfer_tracking` (applied live via MCP) adds
  **additive nullable** columns to `payout`: `transfer_code`, `transfer_recipient_code`,
  `transfer_status` (`none`/`pending`/`success`/`failed`/`reversed`, default `none`),
  `transfer_failure_reason`, `transfer_initiated_at`; partial unique index on `transfer_code`.
- `@abonten/services/payments/gateway/paystackTransfer.ts` — `paystackTransfersEnabled()`
  (`process.env.PAYSTACK_TRANSFERS_ENABLED === "true"`), `resolvePaystackDestination()` (maps the
  `payout_account.provider` free-text to a Paystack `/bank?currency=GHS` code — throws a
  user-safe error rather than guessing), `createTransferRecipient()` (`POST /transferrecipient`),
  `initiatePaystackTransfer()` (`POST /transfer`, `source: "balance"`).
- `sendPayoutAdminCore` (`financeActionsCore.ts`) + `sendPayout` action + `sendPayoutSchema` +
  `finance.payout` permission + step-up. With the flag unset it returns `409` and does nothing.
  With it set it initiates a real transfer on a `processing` payout, stamps
  `transfer_code`/`transfer_status='pending'`, audits `finance.payout.send` — and **does not**
  touch `payout.status`.
- The Paystack webhook (`api/paystack/webhook`) now handles `transfer.success` /
  `transfer.failed` / `transfer.reversed`: look the payout up by `transfer_code` where
  `transfer_status='pending'` (idempotent), set `transfer_status`, and call `admin_settle_payout`
  (`completed` on success, `failed` otherwise) so the ledger releases/holds correctly.
- **To activate**: enable Transfers on the Paystack account (secret key with the transfer
  permission), set `PAYSTACK_TRANSFERS_ENABLED=true` on `apps/web` (webhook) + `apps/admin`
  (action), add a "Send via Paystack" button on `/finance/payouts` (server action `sendPayout`
  exists; the UI button is not built yet). **Not verified against live Paystack** —
  transfer-recipient / transfer / webhook shapes are coded to Paystack's docs, not exercised.
- Verified: `turbo typecheck` 11/11; `next build` apps/web + apps/admin green; biome clean;
  `get_advisors` — both new RPCs are `service_role`-only, `search_path`-pinned, not flagged.
  Rolled-back live SQL smokes: `admin_settle_payout` completed (status flips, hold retained) /
  failed (one `payout_release` of `+amount`) / re-settle raises; `admin_create_payout` rejects a
  foreign account, a non-positive amount, and an over-balance draw. **The refund path itself was
  NOT re-exercised live** (it calls Paystack) — the wrapper adds only the permission check +
  audit over the already-verified `issueRefundCore`.

---

### 23.15 Admin metrics, definitions and clarity — 2026-09-13

A production-grade audit of every number the console shows, then six phases of fixes. Read-only production SQL and a page-by-page trace found the money tiles disagreeing with the ledgers and with each other, and nothing on any page explaining a figure, a period or a status.

**What was wrong (fixed in phase 0, commit `35a47317`):** organizer earnings omitted `refund_adjustment` rows and "outstanding" was clamped at zero; the dashboard summed the whole charge (fee included) of refunded *and merely requested* refunds by `updated_at`; "gross ticket sales" summed both `platform_fee_entry` types and was therefore net of refunds (production showed GH₵240 where sales were GH₵1,264) while Analytics' "gross" included fee and credit; net revenue read a missing Paystack cost as zero; "organizers" and "tickets" each had three definitions; dates rendered in the server's locale; Finance still said refunds and payouts were "a later phase".

**Shared vocabulary (`@abonten/core/admin/`):** `metricDefinitions.ts` (label, definition, period, source, caveats per `MetricKey`; `docs/admin/metrics.md` is generated by `npm run docs:metrics` and a test fails on drift), `statusLabels.ts` (every enum family → label + tone + icon, readable fallback), `adminDateRange.ts` (`AdminRangeKey` today/7d/30d/90d/ytd/custom → half-open calendar-day windows in Africa/Accra with the equivalent previous window; `parseAdminRangeParams` for URLs), `computeTrend.ts` (moved from the organizer dashboard so both apps agree), `smallSample.ts` (5-person floor plus complement suppression), `describeSeries.ts` (chart summary for screen readers).

**UI kit (`apps/admin/src/components/metrics/`):** `MetricCard` (six states: ok / zero / no-data / insufficient / unavailable / error, period line, trend, secondary line, drill-down), `Trend`, `InfoTip` (dependency-free toggle-tip: hover, focus, tap, Escape, outside click, flips at the viewport edge), `StatusBadge`, `SectionHeading`, `RangePicker` + `RangeCaption` (links + a GET form, no client JS), `ChartCard` (unit, caption, legend, `role="img"` summary, sr-only table, empty/insufficient states), `charts/TimeSeriesChart` (recharts, mount-gated, previous period dashed), `charts/BreakdownBars`, `Skeleton` family and `ListLoading`; route `loading.tsx` on every list page and `(console)/error.tsx`. Tokens `--popover*` and `--chart-1..5` added to the admin theme. Dark mode stays unwired.

**SQL (service_role only, `security definer`, `search_path=''`):** `admin_dashboard_kpis(from,to,prev_from,prev_to)` (`20260913201544`, also fixes `admin_dashboard_counts.pendingPayouts`, adds eight indexes and the `purge-health-check-result` cron), `admin_platform_analytics(from,to,bucket,prev_from,prev_to)` and `admin_user_demographics(...)` (`20260913204713`), `admin_finance_overview(...)` and `admin_organizer_balance(organizer_id|null)` (`20260913211804`, corrected by `20260913213203` so "paid out" is the payout ledger). Definitions: a sale is a `fee` row and refunds are the `fee_refund_adjustment` mirror, never netted into gross; a paid ticket has a transaction and is not cancelled; an organizer has a non-draft event; net revenue counts only rows with a known cost. `admin_organizer_balance` mirrors `get_organizer_finance_overview()` (`packages/services/src/__integration__/admin-finance-overview.integration.test.ts` asserts parity under the organizer's JWT).

**Demographics, honestly:** `user_info` has no age, gender, location, language or last-active column, and `address` holds only `full_address`. Analytics therefore shows only roles, sign-in method (`auth.users`), mobile platform (push-enabled users, stated as such), account status, buyers / repeat / conversion / returning — aggregate, suppressed below five people for the person-describing breakdowns — and says what is not collected.

**Verification:** 42 new unit tests; 4 new integration files (finance parity, dashboard definitions, analytics zero-fill and suppression, RPC authorisation); full suite 50 files / 449 tests on a clean replay; production RPCs read back via MCP; every rebuilt page rendered end to end against a local stack signed in as a throwaway staff account (this caught a server→client function prop before it shipped).

**Follow-ups, same day (the deferred list closed):** `admin_transaction_refundable_amounts(uuid[])` (`20260913221216`) batches the refunds list's per-row RPC into one call with the arithmetic untouched; `admin_fieldops_commission_totals(campaign_id|null)` (`20260913221225`) sums the field commission ledger in SQL per currency — the overview had been summing rows in the browser under PostgREST's silent 1,000-row default and taking the first row's currency. Rewards › Referrals / Promoters & loyalty / Rebates moved onto the shared period control and the metric registry (`docs/admin/metrics.md` now has Rewards, Discovery and Field Ops sections); their JavaScript summaries keep a row cap but the cores report `truncated: {fetched, total}` (`packages/services/src/admin/shared/capped.ts`) and the pages show an "Incomplete figures" notice (`CapNotice`) instead of a partial sum. Discovery reads its breakdown keys through new `statusLabels` families (search mode, platform, subscription kind/source, suppress and skip reasons, delivery status) and says its window is rolling and uncompared; Field Ops › Campaign figures draws real charts and uses one word, "succeeded", for a passed onboarding. Dark mode is wired (`next-themes`, `ThemeProvider` + `ThemeToggle`, `color-scheme` on both palettes). `InfoTip` was driven in a real browser (Playwright on a local stack: Tab, Escape with focus return, click to pin, outside click) and the console was rendered against production data through the local dev server once `apps/admin/.env.local` carried current keys. `discovery-personalization.integration.test.ts` pins the generator watermark before its second run, so it passes on a re-used stack. Integration test `admin-batched-reads.integration.test.ts` asserts the two RPCs' parity with the per-row functions and refuses signed-in callers.

**Still deferred:** no region mapping of events; `test:db:up` needs `SUPABASE_TEST_PORT_OFFSET` where Hyper-V reserves the default ports.

## 24. Read-Path Caching & Optimistic Reconciliation (performance pass, 2026-09-07)

A platform-wide performance audit established the baseline below and changed
the client caching architecture. Measurements are from production
(`pg_stat_statements`, `EXPLAIN ANALYZE`) and the repo itself, not estimates.

### 24.1 Baseline: where the time actually goes

- **The database is not the bottleneck at current volume.** Production holds
  18 events, 4 places, 26 tickets, 11 messages, 24 notifications. The top
  entries in `pg_stat_statements` by total time are all infrastructure:
  pg_net's response-queue cleanup (43.3M calls), `cron.job_run_details`
  bookkeeping (80.5K runs, 232s), and `pg_timezone_names` (618 calls at a
  217ms mean).
- **`get_nearby_events` is fast, but only when warm.** First call in a backend
  costs ~142ms (1,383 shared buffer hits, PostGIS library + plpgsql plan
  load); measured warm over 20 iterations it is **0.276ms**
  (`get_nearby_places`: 0.470ms). The 69–145ms means recorded in
  `pg_stat_statements` are therefore dominated by per-connection cold-start,
  not query work. **Do not "optimise" these queries or add indexes for it** —
  the fix, if it is ever worth one, is connection reuse/pool warmth.
- **The real cost was client-side**: mobile had 127 `invalidateQueries` calls
  against 5 `setQueryData` and 2 `onMutate`. The web `QueryClient` was
  constructed with **no options at all** — library defaults meant
  `staleTime: 0` plus `refetchOnWindowFocus`, so every query refetched on
  every remount and every tab focus.

### 24.2 Inbox: targeted reconciliation instead of invalidation

`mark_conversation_read`, `mark_conversation_unread` and
`set_conversation_state` all write to `conversation_participant` **only** —
never to `conversation`. The inbox realtime channel watches `conversation`, so
it never fires for them, which means the blanket
`invalidateQueries(messagingKeys.lists())` those mutations ran was the *sole*
mechanism refreshing the inbox — and it refetched **every loaded page of every
cached (filter × roleScope × search × type × muted) view** just because a
thread was opened. On web this is always a visible refetch, because the
two-pane workspace keeps `ConversationList` mounted beside the open thread.

Replaced by pure transforms in
[packages/core/src/messagingInboxCache.ts](packages/core/src/messagingInboxCache.ts)
(11 unit tests), applied through per-app plumbing
(`apps/{mobile/src/features,web/src}/messaging/.../inboxCache.ts`):

- read / unread / mute are optimistic with snapshot rollback on failure;
- archive removes the row from the list it is leaving immediately;
- the tab/nav badge moves by the row's own unread count rather than refetching
  the count endpoint;
- realtime `conversation` UPDATEs apply the `last_message_*` payload directly
  and re-seat the row at the top — the same result a refetch produces, with no
  round-trip. Invalidation remains the fallback for the two cases a client
  genuinely cannot synthesise: a conversation not present in the cached list,
  and a brand-new one.

Every transform returns the **identical object reference** when nothing
matched, so views that do not hold the row notify no observers.

### 24.3 Render stability

`ConversationRow` and `MessageBubble` were already wrapped in `memo`, but the
memo was inert: `renderItem` built fresh inline closures for every callback on
every render, so every prop was a new reference and every visible row
re-rendered on any list state change. `renderItem` and its handlers are now
stable (`useCallback`), with the item bound inside the row component.

### 24.4 Web QueryClient defaults

`staleTime: 30_000` (matching native), `gcTime: 10min`, `refetchOnWindowFocus:
false`, and a retry predicate that does not retry terminal errors (401/403/404,
expired JWT) — those previously burned ~7s of backoff before a screen could
show its error state. Money-path freshness is unchanged and explicit: the
checkout modal keeps its own 20s ticket-availability poll, and checkout/payment
state is re-validated server-side at the write, never trusted from cache.

### 24.5 Known scalability limits (found, not changed — need a decision)

- **`get_nearby_events` builds its LATERAL aggregates before `LIMIT`.** The
  `matched` CTE computes min-price, the occurrences JSON and a `MIN(starts_at)`
  sort key for *every* event inside the radius, then takes 20. Fine at 18
  events; quadratic-feeling once a city has thousands. It also returns
  `description`, the full `location` geography and every occurrence to a feed
  that renders none of them (§12 payload reduction).
- **Rating averages are computed in JS over unbounded fetches** in
  `getEventRating`, `getPlaceRating`, `getUserRating`, `getPlaceBySlug` and
  `catalogAdminCore` (×2) — every approved rating row is transferred to
  compute a count and a mean. The reason is now confirmed: **PostgREST
  aggregate functions are disabled on this project** (a live request returns
  `PGRST123: Use of aggregate functions is not allowed`), so `.select("rating.avg()")`
  is not available. Fixing it needs either `db-aggregates-enabled` turned on or
  a `SECURITY DEFINER` aggregate RPC — both owner decisions.
- **Highlight videos are delivered untransformed.** Both
  `apps/web/src/actions/uploadHighlight.ts` and
  `apps/mobile/src/features/profile/useHighlights.ts` deliver the raw uploaded
  clip with only `so_`/`eo_` trim offsets — no `q_auto`, no width cap. A
  phone-shot 1080p/4K clip streams at full source bitrate. Adding a transform
  is a one-line change per platform but risks Cloudinary returning `423 Locked`
  while it derives the video on first request, so it wants an eager/streaming
  profile at upload time plus a device test before shipping.

---

## 25. Deferred Performance Items, Resolved (2026-09-07)

The three items 24.5 left open are now done. Everything below is measured, not
estimated; the benchmark harness ran against a **local** Supabase stack, never
production.

### 25.1 `get_nearby_events` scalability

Benchmarked by generating events in a ring around Accra on the local stack and
timing 20 warm calls per data point. The old implementation degraded linearly
with the number of candidates in the radius while always returning 20 rows:

| candidates in radius | before | after | speedup |
| --- | --- | --- | --- |
| 18 (production today) | 0.276 ms | 0.258 ms | ~1x |
| 1,093 | 7.08 ms | ~1.7 ms | ~4x |
| 9,055 | 66.29 ms | ~14 ms | ~4.5x |
| 44,454 | 375.82 ms | 94.99 ms | 4.0x |

Root cause was ordering: the old `matched` CTE ran three probes against
`event_occurrence` (a correlated `MIN`, an `EXISTS` and a `NOT EXISTS`), a
`ticket_type` aggregate and a `json_agg` of occurrences **for every event in
the radius**, then applied `ORDER BY` + `LIMIT`. Now `candidate` narrows to
`(id, sort_key)` with one index-only probe, `page` applies the cursor and the
limit, and the wide row + expensive aggregates run only for that page.

Two indexes, both justified from the plan rather than added speculatively:
`idx_event_geo_discoverable` (partial GIST over exactly the discoverable rows
— confirmed chosen by the planner for a 2 km radius) and
`idx_event_occurrence_event_ends_starts` (makes the probe index-only; it was
157k of the old plan's 247k buffers). Buffers for the candidate stage fell
247,478 → 147,175.

`description` was dropped from the returned columns — `UserPostType` does not
declare it and no card renders it, while the rows average over a kilobyte of
text. `location` was **kept**: `EventsMapView` parses it with `parseWKBHex`.

**Security is unchanged and was verified, not assumed.** Still SECURITY
INVOKER, same `search_path`, same grants, same visibility predicates. A
harness compared old vs new over **290 page-comparisons** spanning 7
geographies / radii / page sizes with full keyset pagination walks, checking
ids, ordering and payload: **0 mismatches**.

### 25.2 Rating aggregation

The audit found six JS-aggregation call sites; there were **twelve** — four
more in mobile (`useEventDetail`, `usePlaceDetail`, `usePublicProfile`,
`useProfileTabs`) and the batch one in `getUserFavoritePlaces`. `useProfileTabs`
was the worst: its two list queries embedded `place_review(rating, status)`,
pulling every review row for every place on the page.

PostgREST aggregates stay **disabled** — enabling `db-aggregates-enabled`
would let any anon caller aggregate over every readable table, which is a
materially wider surface on a public consumer app. Instead: four
purpose-specific SECURITY INVOKER RPCs (`get_event_rating`, `get_place_rating`,
`get_user_rating`, `get_place_ratings`) plus covering partial indexes, behind
one shared implementation (`@abonten/core/ratings` for the pure parts,
`@abonten/services/reviews/ratingsQuery` for the client-taking wrappers).
`apps/mobile` calls the RPCs directly, since it must not import
`@abonten/services`.

Two real defects fixed on the way:
- **No call site filtered `moderation_state`**, so a review an admin had
  hidden or removed still counted toward the average. RLS masked that for anon
  callers but *not* for the admin console's service-role client, so admin saw
  a different rating than the public did.
- The admin aggregates capped at `.limit(5000)`, which silently returns a
  **wrong** average past 5000 reviews rather than failing.

### 25.3 Highlight video delivery

Measured against this project's own Cloudinary account before designing
anything — and the measurements changed the design twice:

| source | sync derive | result |
| --- | --- | --- |
| 576x1024, 4.79 MB, 1.29 Mbps | 16,960 ms | 18.7% smaller |
| 496x480, 0.36 MB, 0.31 Mbps | 1,810 ms | 40.9% smaller (of 0.36 MB) |
| 576x576, 0.57 MB, 0.60 Mbps | 2,337 ms | **9.1% LARGER** |

1. Derivation is far too slow to block a request on (17 s for a 4.8 MB clip,
   against a 90 MB upload ceiling), so it has to be asynchronous.
2. **Blanket re-encoding is not a win.** An already-small, already-low-bitrate
   phone clip can come out bigger. So `@abonten/core/videoDelivery`
   decides per source: re-encode only when the long edge exceeds 1280 px or
   the average bitrate exceeds 2.5 Mbps — the 1080p/4K phone clips the audit
   was actually worried about. All three clips above are correctly skipped.

Pipeline: upload (unchanged) → conditional eager derivation through the
Cloudinary Admin API → `highlight.playback_url` stored beside `media_url` →
players prefer `playback_url` and fall back to `media_url` on a load error.
That fallback is what makes the `423 Locked` problem structurally impossible:
`media_url` is always the original and always immediately playable.

**The upload signature is deliberately untouched.** The 2026-09-05 incident in
§0 (an unrecognised signed param broke 100% of uploads everywhere) is exactly
why the derivation is requested separately, server-side, instead of as an
`eager` upload param.

`apps/mobile` cannot hold the Cloudinary secret and must not import
`@abonten/services`, so it calls `POST /api/mobile/highlights/playback`, which
runs the same shared service and re-checks that the `publicId` sits in the
caller's own upload folder.

**A device test caught a real bug in the first version of the fallback.**
`player.replaceAsync()` does **not** reject for a source that 404s -- expo-video
resolves the promise and ExoPlayer reports the failure asynchronously on its
own thread (`ExoPlaybackException: Source error / Response code: 404`). The
original `try/catch` around `replaceAsync` therefore never fired and the viewer
sat on a spinner forever. Verified on an Android emulator by pointing
`playback_url` at a deliberately broken URL. The fallback now lives in the
player's `statusChange` listener (`status === "error"`), which was re-tested the
same way: the 404 is still logged, the viewer swaps to `media_url`, and the
video plays. Playback straight from a real optimised rendition was then
confirmed with zero ExoPlayer errors.

---

## 26. API Latency Pass (2026-09-10)

Follow-up to the production-readiness audit's performance table (Profile
median 1,375 ms, Organizer dashboard 1,113 ms, Messages inbox 1,083 ms).
Every figure below was measured, not estimated.

**Where the time actually went.** Not the database. Every query behind the
"slow" endpoints executes in under 25 ms warm (`user_profile_details` 0.3 ms,
`list_conversations` 16 ms, the five dashboard RPCs ~76 ms combined). The cost
was geography: Supabase runs in **`eu-west-3` (Paris)** and the Vercel
functions ran in **`iad1` (Virginia)** — confirmed from the deployment's
`regions` and the `x-vercel-id` header — so every request paid a transatlantic
round trip for `auth.getUser()` and again for the handler's query, on top of
the edge hop from `cpt1` (Cape Town) to Virginia.

**Changes**

1. **Function region pinned to Paris.** `apps/web/vercel.json` and
   `apps/admin/vercel.json` set `"regions": ["cdg1"]`, the Vercel region in
   the same city as the database. Both Server Actions and the `/api/mobile`
   routes benefit. Hobby plan permits one region.

2. **Discovery RPCs re-plan ~3× cheaper.** `get_filtered_events` showed
   min 0.1 ms / mean 165 ms / max 2.5 s over 510 production calls on a table
   of 19 events — a plan-cache-miss profile under Supavisor's transaction
   pooling. The plan was expensive because the functions ran as the caller,
   so the planner inlined the RLS policy of every joined table; the
   public-read policies on `event_occurrence`, `ticket_type`, `event_review`
   and `attendance` all re-check "parent event is published", and the
   `get_filtered_events` plan carried ~85 sub-plans, mostly that lookup
   repeated. Migration **`20260910163552_discovery_plan_cost_and_dashboard_aggregate`**
   makes `get_filtered_events`, `get_nearby_events`, `get_nearby_places`,
   `get_filtered_places`, `get_active_place_promotions`,
   `get_events_in_window` and `get_similar_events` `SECURITY DEFINER`
   (`search_path` pinned; none read `auth.uid()`; each already restricts its
   top-level rows to published/non-archived/non-hidden, which is exactly the
   condition the child policies re-derived — no row RLS would hide is
   exposed) and collapses `get_filtered_events` to one lateral per table
   instead of four scans of `event_occurrence`. Measured with `DISCARD PLANS`
   before every call on the local stack (identical hardware, same data):
   `get_filtered_events` 5.3 → 1.9 ms per re-plan, `get_nearby_places`
   2.1 → 0.7, `get_similar_events` 2.2 → 0.6; warm execution on production
   5.6 → 1.0 ms. The security advisor now lists these under "anon can
   execute SECURITY DEFINER function" — expected: they are the public
   discovery endpoints and `anon` was already granted.
   **`get_similar_events` was also still returning archived events** (missed
   by `20260909130000`); fixed in the same migration and covered by a new
   integration test.

3. **`get_nearby_events` returns availability inline.** Two appended columns,
   `attendance_count bigint` and `ticket_types json` (`[{price, currency,
   quantity}]`, `quantity` = remaining stock, null = unlimited). The mobile
   Explore screen was making a second serial round trip
   (`get_event_attendance_counts` + a `ticket_type` read) for exactly this
   after every nearby fetch; `withEventAvailability` now uses the inline
   figures and only fetches for rows that lack them. The web `getNearByEvents`
   action dropped its extra attendance query the same way.

4. **Organizer dashboard: one round trip.** New `get_organizer_dashboard(
   p_start, p_end, p_prev_start, p_prev_end, p_bucket) → jsonb` runs the
   seven existing RPCs (overview ×2, timeline, performance, upcoming,
   attention, activity) inside one SQL call; `authenticated` only, `anon`
   revoked (verified: `42501`). `fetchOrganizerDashboard` in
   `organizerDashboardQuery.ts` backs `GET /api/mobile/organizer/dashboard`,
   whose payload gains `overview` (additive — `OrganizerDashboardWidgets.overview?`).
   The mobile screen reads it from the single query and falls back to the
   separate `overview()` request only when talking to an older deploy.
   `GET /api/mobile/organizer/overview` and the seven web actions are
   unchanged. 30–40 ms warm for all seven sections.

**Not changed, on purpose.** The JWT is HS256 (symmetric), so
`supabase.auth.getUser()` must stay a network call. Migrating the project to
asymmetric signing keys would let `getClaims()` verify locally and remove
one round trip from every authenticated request — but it would also mean a
revoked session's access token stays valid until it expires (up to an
hour), which today's `getUser()` catches immediately (verified: sign-out
takes 5 sessions → 0 and the next call 401s). That is the owner's trade to
make, not this pass's.

**Also verified.** `app_request_metric` was empty for 14 days because the
mobile client samples 0% in `__DEV__` and no production build has run yet —
a test beacon ingested fine (`202`, row landed). Verification: typecheck
11/11, web + admin builds clean, integration **111/111** (+4), Biome clean.

**Measured after deploy (medians, same harness, same machine):** 401 floor
372 → 307 ms; Profile 799 → **373**; Notifications 679 → 363; Messages inbox
877 → **362**; Organizer dashboard 1,453 → **391**; Organizer events 873 →
379; Checkout pending 941 → 390. The 5–6 s outliers disappeared (worst
sample 648 ms). Every authenticated route now sits within ~60–100 ms of the
unauthenticated floor; what remains is the client's own edge round trip.

### 26.1 The audit's six "reported, not changed" findings — now changed

Migration **`20260910165605_audit_deferred_findings`** (applied live; local
suite green) plus code:

1. **"Top-rated organizers" is now ranked by rating.** `get_nearby_events`
   gains `organizer_avg_rating` / `organizer_rating_count` (one pass over
   `review` for the page's distinct organizers, `get_user_rating`'s
   visibility predicate). `filterEventsByWindow(…, "top-rated-organizers")`
   in `@abonten/core` keeps events whose organizer has ≥1 visible review,
   best-rated first, ties by review count; rows that carry no rating field
   at all pass through unchanged so a stale page never blanks the slider.
   Both apps' sliders and the web "see all" page use it. 5 unit tests.
2. **A failed message survives leaving the screen.** Rows that reach
   `failed` are written per conversation to the document directory
   (`features/messaging/failedOutbox.ts`) and restored as failed rows with
   Retry on the next visit; removed on successful retry, discard, or when
   reconcile finds the server has the message after all. Still never
   auto-retried.
3. **Wizard field errors clear as you type.** Each Basics text setter clears
   its own error (`clearTextError`), so a corrected field stops being red
   immediately instead of on the next Next press.
4. **Legacy avatars can be restored.** `enforce_avatar_public_id_owner` also
   accepts a path present in the user's own `user_image_history`; new
   uploads are still forced under `user_profiles/<id>/`. The six legacy
   avatars in production were backfilled into history. Verified live: a
   history path is accepted, a foreign path still raises `23514`.
5. **`GET /messages/<id>/messages` answers 404 for a non-participant**, the
   same as the detail read. `fetchMessagesPage` checks membership
   (`is_conversation_participant`) only when a *first* page comes back
   empty, so the common path costs nothing. Integration test added; the
   web action shares the body.
6. **Place list ratings exclude hidden/removed reviews**, matching
   `get_place_rating` — `get_filtered_places`, `get_nearby_places`,
   `get_active_place_promotions`. Verified live: list and detail averages
   agree on every published place.

Unit **164/164** (+5), integration **112/112** (+1), typecheck 11/11.

### 26.2 The audit's untested flows — driven on device (2026-09-10)

Every flow the audit had marked *Partial* or *Not tested* was driven end to
end on the Android emulator against production, with server-side
verification after each step and zero JavaScript errors across the pass.
Defects found were fixed in the same pass.

- **Event drafts (save → resume → publish).** Save wrote flyer + basics;
  the drafts list showed both drafts with relative times; delete used the
  confirm dialog; resume restored flyer/title/description/category; the
  wizard then went through calendar (past days disabled), Places
  autocomplete, tickets and review to a live event that appeared in both
  discovery RPCs with `attendance_count` and `ticket_types` inline and
  rendered "0 going · 5 spots left" on the card. **Two defects:** (1) the
  draft was **left behind after publishing** — the web action sent
  `draftId` to `postEventCore` but the mobile path dropped it at all three
  hand-offs (wizard `submit`, `EventCreateBody`, the route); wired through.
  (2) "Save as draft" saved a **completely empty draft** (one sat in
  production as "Untitled draft"); the wizard now exposes `hasDraftContent`
  and the button stays disabled until something has been entered.
- **Wallet (add / set default / remove).** Mobile-money add, "Make default"
  moving the DEFAULT badge, and "Remove" via confirm all verified against
  `payment_method`. **Two defects:** momo numbers were stored as typed
  (`0241234567`) on mobile but as E.164 on web — `addPaymentMethodCore` now
  normalises through `normalizePhoneNumber`; and re-verifying the same card
  saved an identical row each time (production held two "visa ···· 4081"
  rows) — the core now returns the existing active card instead. 4 unit
  tests (`paymentMethodCore.test.ts`).
- **Payout accounts + withdrawal.** Added a mobile-money payout account,
  requested a GHS 1 withdrawal to it: `payout` row `processing`,
  `payout_hold −1.00`, available 484 → 483, `transfer_code` null (the
  transfers flag is off, so no Paystack call), history lists it. The same
  E.164 normalisation was applied to `payoutAccountCore`.
- **Card verification.** "Start card verification" opens Paystack Checkout
  ("Pay GHS 1", test mode) in a Custom Tab; abandoning it returns to the
  app with "Couldn't verify your card. Please try again." — correct.
  Completing it (Paystack's test checkout offers one-tap "Success" /
  "Declined" outcomes, then "Pay GHS 1"; the callback lands on
  abontenhub.com, close the tab to return) ended in "Card added." and — with
  the de-duplication deployed — left the active card count at two rather
  than inserting a third identical row.
- **Highlights.** Two gallery photos posted from the profile composer →
  two `highlight` rows in one group under the owner's Cloudinary folder.
- **Place creation.** Five-step wizard (cover, gallery, basics with
  autocomplete, hours, review) → published place present in both place
  RPCs, 7 opening-hours rows, correct "Closed" state at 5:58 PM against
  9–5 hours.
- **Place claiming.** Deep-linked to another user's place, submitted a
  claim with a reason and a photo → `place_claim_request` pending with the
  note, `place_claim_document` row, object present in the **private**
  bucket under `<user>/<claim>/`, detail shows "awaiting review".
- **Failed-message persistence** (§26.1 item 2) proven: two offline sends
  survived leaving and reopening the thread, retried once online, and the
  on-device file was cleared. **It exposed a scroll defect:** the sender's
  own message could land just below the viewport (`followOwnMessage`
  scrolled before the optimistic row was laid out, and
  `maintainVisibleContentPosition` held the old position). `useChatScroll`
  now pins to the bottom on content growth *only when already at the
  bottom*; verified online and offline.

Still not device-verified: completing a phone-OTP sign-in (needs a
handset), completing Google sign-in (needs real credentials), iOS.

---

## 27. Abonten Rewards (credit ledger) — Phase 1 (2026-09-10)

One unified **Abonten Credit** account per person (`user_info.id`),
whatever their role. It's a closed-loop promotional liability: never mixed
with organizer earnings, non-transferable, and **no cash withdrawals in
version 1** (owner decision 2026-09-10, along with: 1% event referral capped
at 35% of net revenue; GH₵ 3 + GH₵ 2 friend referral; 20% organizer
net-revenue rebate as promotion credit; monthly budget max(GH₵ 1,000, 25% of
trailing net revenue); credit purchases recorded as `transaction` rows;
Playwright / Maestro / Android Install Referrer approved). Full reference and
runbook: [docs/architecture/rewards-ledger.md](docs/architecture/rewards-ledger.md).

**Migrations** (applied live via MCP, files renamed to the recorded
versions, every function hash-identical to a from-scratch local replay,
advisors show only the intended additions):
- `20260910193609_credits_ledger_core`: `credit_account` (cached balances),
  `credit_ledger_account` (double-entry buckets + system accounts),
  `credit_journal` (UNIQUE idempotency key), `credit_entry` (pesewas; zero-sum
  deferred trigger), `credit_lot` (per-grant remaining / expiry / scope);
  append-only triggers; `credit_grant` / `credit_release_lot` /
  `credit_void_lot` / `credit_debit_available` / `credit_expire_due_lots`
  (pg_cron `credit-expire-lots`, daily) / `credit_set_account_status` /
  `credit_close_account`; `get_my_credit_summary` / `get_my_credit_activity`;
  `credit_reconciliation_checks`. Credit tables have **no FK to user_info**
  so history outlives a deleted user.
- `20260910193657_rewards_config_and_permissions`: `reward_program_setting`
  (everything off, audience `staff`), versioned `reward_rule` (seeded at the
  approved rates, all inactive), `reward_campaign`, `reward_budget_period`,
  `rewards_enabled_for_user`, `get_rewards_program_public`; admin permissions
  `rewards.view/review/freeze/goodwill/configure/withdrawals` (manual
  adjustments reuse the previously unused `finance.adjust`).
- `20260910193728_payment_dispute_and_credit_reconciliation`:
  `payment_dispute` + `record_payment_dispute` (**chargebacks were not
  tracked anywhere before**; the webhook now records `charge.dispute.*` and
  opens one incident per new dispute); `run_financial_reconciliation` keeps
  its four checks and adds the credit invariants.
- `20260910194315_credit_admin_operations`: `credit_adjustment_request`
  (maker-checker at ≥ GH₵ 500), `credit_grant_goodwill` (GH₵ 50 per user per
  month, enforced under the account lock), `admin_rewards_overview`.

**Security:** every credit-moving function is `service_role`-only;
`authenticated`/`anon` can't write any credit table (grants revoked, not just
RLS), and **service_role itself has SELECT only** on the ledger tables:
credit moves through the functions and nowhere else. Users read their own
account/lots under RLS and their activity through the definer RPC.

**Code:** `@abonten/core/rewards/*` (`creditAmount`, `rewardMath`,
`creditActivityCopy` + unit tests), `@abonten/types/rewards`,
`@abonten/services/rewards/{creditsQuery,rewardsProgramQuery}`,
`@abonten/services/admin/rewards/rewardsAdminCore`; web actions
`getCreditSummary` / `getCreditActivity` / `getRewardsProgram`, page
`/rewards` (404 until the program is on for the user) + a Header/SideBar
entry that only appears when enabled; mobile routes `/api/mobile/rewards/
{summary,activity,program}` + `api.rewards.*` + screen
`app/(app)/rewards/index.tsx` + an Account-tab row (enabled users only);
Admin › **Rewards** (overview with liability / flows / ledger health /
second-approver queue / rules; credit accounts list; per-account balances,
lots, full double-entry trace, adjust / goodwill / freeze; program settings
with step-up, where switches for unbuilt phases are shown locked).
`deleteAccountCore` closes the credit account before deleting the user.
Notification kind `rewards` routes to the Rewards screen.

**Verified:** 20 new unit tests; 19 new integration tests (ledger lifecycle,
authorization with strict `42501` codes, 20-way concurrent spend and 10-way
same-key grant, admin maker-checker + goodwill cap + freeze) and the full
suite **131/131**; `turbo typecheck` 11/11; `next build` web + admin clean;
API parity 107 routes; a rolled-back production SQL smoke of every function.
UI driven for real against the local stack: Admin › Rewards (second-admin
approval, freeze, settings save with a one-field audit diff), web `/rewards`
as staff, and the mobile screen on the Android emulator (signed in to a local
staff account through email OTP). Two defects found in that pass and fixed:
input widths in the admin forms, and a reversed reward shown without
strikethrough on mobile.

**Not yet built (later phases):** spending credit on tickets (P3),
referral capture + reward engine (P4, shadow mode first), friend referral
(P5), organizer/venue rebate (P6). Withdrawals are out of scope for
version 1. Production is unchanged for users: the program is off.

### 27.1 Phase 2 — paying for promotions with credit (2026-09-10)

Migration `20260910215010_credit_reservations.sql` (applied to production via
MCP; function hashes identical to a from-scratch replay):

- **`credit_reservation`** — credit held for one checkout: `reserved` →
  `captured` (spent) or `released` (given back). Holds sit on lots
  (`credit_lot.held_minor`) and in the user's `reserved` bucket. One open
  reservation per checkout; one per payment attempt. Owner SELECT only.
- **Functions (service_role only):** `credit_spendable(user, scope)` (the
  single rule for what may be spent: program + `redeem_*_enabled` switches,
  account active, not in debt, scope, unexpired lots), `credit_reserve`,
  `credit_capture_reservation` (idempotent; if the hold had lapsed it takes the
  credit again from the current balance or refuses with `23514`),
  `credit_release_reservation`, `credit_release_stale_reservations` (pg_cron
  every 5 min: releases holds whose payment failed/was replaced, or that are
  past expiry — never while a payment is `processing` or `succeeded`).
  `credit_close_account` now releases holds first. Reconciliation gains
  "stuck reservation" and "captured ≠ transaction.credit_amount" checks.
- **Columns:** `payment_attempt.credit_amount`, `credit_reservation_id`;
  `transaction.credit_amount`. `amount` keeps meaning **cash**, so the
  Paystack amount check and every existing cash total are unchanged.
  `transaction.payment_method` is `paystack`, `paystack+credit` or
  `abonten_credit`.
- **Replay fix:** `payment_attempt_target_check` restored to production's
  definition (a replay had re-created it without `event_promotion_checkout_id`,
  so event-promotion payments failed in any freshly built database).

Code: `@abonten/core/rewards/creditAllocation` (how much credit an order can
use: whole order, or leave the GH₵ 1 minimum cash charge);
`@abonten/services/rewards/creditRedemptionCore` (quote, reserve, release,
capture — prices come from the promotion **tier**, not the owner-writable
`*_promotion_checkout.total_price`); `createPromotionPaymentAttemptCore` gains
`useCredit` (part-credit = Paystack charges the cash part; credit-only =
provider `abonten_credit`, amount 0, finalized immediately);
`finalizePaystackPayment` trusts the credit reservation (never the
user-writable attempt row), refuses forged credit-only attempts, compares
Paystack's amount with the reservation's cash part, captures before
activating, and gives the credit back when the checkout lapsed. Web: new
`createPromotionPaymentAttempt` + `getPromotionCreditQuote` actions and a
`UseCreditToggle` in `PaymentMethodSelector` (the old `createPaymentAttempt`
promotion branches are no longer called). Mobile: `GET
/api/mobile/checkout/promotion-credit-quote`, `useCredit` on both
promotion-attempt routes, the switch in `PromotionPaymentSection`. Admin:
"Featuring events and places" switch in Rewards › Program settings;
`updateRewardsSettingsCore` refuses switches for unshipped features.

**Verified:** 7 new unit tests; `credits-redemption.integration.test.ts`
(9 tests: privileges, quote/reserve/overdraw, switches + frozen account,
3-way race, credit-only purchase end to end, a forged credit-only attempt,
part-credit with Paystack's amount checked both ways, the sweep, account
closure) with Paystack's HTTP call mocked; full suite **140/140**; typecheck
11/11; parity 108 routes. Driven for real on the local stack: web checkout
(part-credit amounts, switch off/on, a credit-only feature activated and shown
as "Used on a feature for …" on /rewards), the admin switch, and the Android
app (part-credit display, then a credit-only feature → "Payment successful").
Not verified against live Paystack: a part-credit order's real charge.

**Found while building this:** the promotion and transaction tables were
writable by any signed-in user through RLS — fixed in §27.2 (owner-approved).

### 27.2 Money-path lockdown: clients can no longer write payments (2026-09-10)

Owner-approved security fix. Before it, any signed-in user could — straight
from the REST API with the public anon key and their own session — create a
promotion checkout for **any** event/place and rewrite its price/status,
insert the promotion row itself (free featuring), insert/edit "successful"
`transaction` rows, insert/edit `payment_attempt` rows, rewrite their pending
`ticket_checkout` price and then issue the tickets as "free" through
`issue_tickets_for_checkout` (or open a checkout at a price of their choosing
through `create_ticket_checkout`, which stored the caller's line amounts),
and edit their own `ticket` (e.g. set a refunded ticket back to `active`).
Reproduced on a local replay before the fix: two GH₵ 50 tickets issued for
nothing, and a fake successful transaction.

Migration `lock_money_path_client_writes`:
- Drops the owner INSERT/UPDATE policies and **revokes INSERT/UPDATE/DELETE/
  TRUNCATE from `anon`/`authenticated`** on `event_promotion_checkout`,
  `place_promotion_checkout`, `event_promotion`, `place_promotion`,
  `transaction`, `payment_attempt`, `ticket_checkout`. SELECT is unchanged.
- `ticket` UPDATE is organizer-only (`ticket_organizer_update`, check-in);
  buyers no longer edit tickets.
- `create_ticket_checkout` / `issue_tickets_for_checkout`: EXECUTE for
  `service_role` only.
- `expire_stale_{ticket,event_promotion,place_promotion}_checkouts` are now
  `SECURITY DEFINER` (authenticated + service_role). Side fix: as invoker, a
  buyer-triggered sweep expired their own stale checkout but silently skipped
  the `ticket_type` / `promo_code` restock (organizer-only rows under RLS), so
  those units were lost.

Code: every write to those tables now runs on the service-role client after
the service has checked ownership and priced the order itself —
`insert{Event,Place}PromotionCheckoutCore`, `upsertPaymentAttemptForSession`,
`paystackInit` (no client parameter any more), both attempt cores,
`finalizePaystackPayment` (takes only the attempt id; verify/retry keep their
ownership check before calling it), `issueRefundCore`, `cancelUserTicketCore`,
`cancelTicketCheckoutSessionCore`, `validateCheckoutCore` (RPC), web
`generateTicket` (RPC), `deleteTicketSummaryCheckout`,
`updateTicketCheckoutQuantity`. The cash promotion path now prices from the
tier like the credit path. `activate{Event,Place}Promotion` moved from
`src/actions/` (public Server Action endpoints) to `src/utils/`, and refuse to
run without a verified payment (`promotionPaymentProof.ts`). The unused
`createPaymentAttempt` action (its promotion branches had been replaced in
§27.1; nothing called its ticket branch) is deleted. Also fixed while
verifying: the free-RSVP confirmation email never sent (web and mobile passed
no email to the helper, whose admin-API fallback needs the service role).

Verified: `money-path-lockdown.integration.test.ts` (5 tests: every table
refuses client inserts with 42501, the free-ticket route is closed at each
step, a buyer can't revive a ticket while the organizer can still check it
in, a buyer-triggered sweep restocks, the server still opens a correctly
priced checkout); existing tests moved to the service role where they used to
write as the user; full suite **145/145**. Driven on the local stack: paid
ticket checkout → quantity change → a **real Paystack test-mode MoMo charge**
→ tickets issued, organizer earning + platform fee recorded; checkout removal
restocks; free RSVP + cancel; a credit-only promotion; and a part-credit
promotion paid through a real Paystack test charge (GH₵ 281.21 cash + GH₵
18.79 credit — the part-credit path §27.1 could only test with a mock).

Still client-writable at the time, flagged: `subscription_checkout` and
`promo_code_usage` — both locked in §27.4.

### 27.3 Phase 3 — paying for tickets with credit (2026-09-11)

Migration `20260910233238_credit_ticket_redemption` (applied to production via
MCP before the code deploy — it's additive; function hashes identical to a
from-scratch replay; advisors unchanged):

- `credit_spendable` also returns the ticket-order limits
  (`max_share_bps`, `allow_full_credit`).
- `record_platform_fee` is credit-aware: service fee = (cash + credit) −
  ticket revenue; new `platform_fee_entry.credit_applied`. Credit is not
  subtracted from `net_revenue` again (it was booked as an expense when
  granted). Before this, a part-credit order would have recorded a zero fee.
- `credit_refund_redemption(transaction, amount)`: journal `redeem.refund`,
  new `refund` lots mirroring the scope/withdrawable flag of the lots used,
  idempotent per transaction; `transaction.credit_refunded_amount`.
- `cancel_event_and_release_tickets` includes orders paid entirely with
  credit (it filtered `amount > 0`, so they would never have been refunded on
  cancellation); `transaction_amount` = total paid.
- `get_user_transaction_history` counts credit in the fee/total and returns
  `credit_used` (dropped and re-created: new OUT column).
- Payout review: `payout.review_status/review_reason/review_details/
  reviewed_by/reviewed_at/review_note`; `BEFORE INSERT` trigger flags payouts
  when an event settled in the last 180 days had > 20% credit-funded ticket
  revenue; `BEFORE UPDATE` guard refuses `completed` until
  `admin_clear_payout_review`.

Code: `@abonten/core/rewards/creditAllocation.apportionCredit`,
`refundTenderSplit` (+ tests); `@abonten/services/rewards/ticketCreditCore`
(`loadTicketOrder`, `quoteTicketCredit` — own-event block);
`quoteCredit` generalized in `creditRedemptionCore`;
`createMultiCheckoutPaymentAttemptCore` gains `useCredit` (credit reserved for
the payment group, per-attempt cash/credit split, credit-only orders
finalized immediately); `finalizePaystackPayment` handles ticket groups
(reservation target = payment group, credit-only groups, lapsed-session check,
real provider in ticket metadata); `issueRefundCore` splits refunds by tender
and finishes a failed credit step on retry; `cancelUserTicketCore` refunds
credit-paid tickets; admin `clearPayoutReviewAdminCore` +
`sendPayoutAdminCore` guard; admin payout list/transaction detail/refund
panel show credit; the `redeemTicketsEnabled` / `allowFullCreditTicketOrders`
switches are unlocked. Web: the prepare step returns `credit`, the "Use
credit" switch on ticket checkout (the basket now refreshes the total after a
quantity change — it used to keep the old "Pay GHS …" label), `/transactions`
shows "incl. GH₵ X credit". Mobile: shared `CreditSwitch`, ticket
`PaymentSection` credit switch + credit-only path, transactions list credit
line; `api.checkout.attempt` takes `useCredit` / optional `paymentMethodId`,
`prepare` returns `credit`.

**Verified:** 12 new unit tests (`apportionCredit`, `splitRefundTender`);
`credits-ticket-redemption.integration.test.ts` (6: part-credit quote + min
cash + own-event refusal; credit-only order end to end incl. fee/earning
records and an instant credit refund; part-credit with Paystack's amount
checked and a split refund GH₵ 28.57 credit / GH₵ 71.43 cash, retry
idempotent; event cancellation returns credit-only orders; payout held →
settle refused → cleared → settled, cleared event not re-flagged; failed
reservation leaves no open attempt); full suite **151/151** on a fresh
replay; typecheck 11/11; web + admin builds; parity 108. Driven on the local
stack: web part-credit ticket order paid through a **real Paystack
test-mode charge** of the cash part (GH₵ 226.16 + GH₵ 25.84 credit; fee
recorded as GH₵ 12.00 with credit_applied 25.84), including a Cloudinary
failure that landed in "Retry" and then completed without charging again;
credit-only ticket order; self-cancel → "GH₵ 80.00 is back in your Abonten
Credit" (fee retained); `/transactions` and `/rewards` lines; Admin payout
held → completion refused → review cleared → completed, audit entries
written; settings save; transaction detail and refund-split copy. Android:
ticket checkout credit switch (on/off), part-credit order paid through a real
Paystack test MoMo charge, transactions list with credit lines and a
"Refund issued" credit refund.

**Not verified / known limits:** iOS; a live (not test-mode) Paystack
charge; the first-order/welcome credit scope (Phase 5). The `refund.failed`
case for mixed orders is fixed in §27.4.

### 27.4 Security follow-ups (2026-09-11)

Three items flagged at the end of §27.2 / §27.3, all fixed:

- **Admin "confirm your identity" stamp was forgeable.** `admin_stepup_at`
  held a bare timestamp, so anyone holding an admin's session cookies could
  write a fresh one and skip the step-up check for bans, refunds, payouts and
  settings. It is now `<ms>.<HMAC(user id, ms)>`
  (`@abonten/services/admin/stepUpToken.ts`, key derived from the
  service-role key by `security/signing.ts`, so no new env var; rotating that
  key just means admins confirm again). The OAuth callback signs it for the
  user the code exchange proved, `requireAdmin()` only accepts one signed for
  the current user, and the Confirm identity button always shows Google's
  account chooser. Existing unsigned cookies simply read as "not confirmed".
- **Promo codes and subscriptions were client-writable** (migration
  `20260911005153_lock_promo_subscription_writes_and_partial_refund_release`):
  `promo_code` UPDATE is organizer-only (any signed-in user could reset a
  code's `times_used` to 0 and use it past `max_uses`, or max it out);
  `promo_code_usage`, `subscription`, `subscription_checkout` and
  `subscription_plan` lose client INSERT/UPDATE/DELETE (a buyer could delete
  their own "already used" row and apply a once-per-customer code again);
  `expire_stale_subscription_checkouts` is cron-only. `promoUsage.ts` now
  writes with the service role (dead `claimPromoUsage` removed) and the basket
  actions look promo codes up per event (a code shared by two events made the
  lookup fail and the usage was never released).
- **A mixed (cash + credit) refund whose cash part Paystack later fails:**
  `record_refund_release` now gives back only the cash share of the organizer
  hold when credit was already returned, and `record_refund_hold` tops the
  hold up to the full amount on a retry instead of adding a second full hold.
  Both work from the net outstanding hold, which also fixes an older bug: a
  refund that failed twice released both earlier holds and over-credited the
  organizer by one refund. The `refund.failed` notification says when credit
  was already returned; a retried refund doesn't repeat the credit message;
  the admin refund panel says the credit share went back on an earlier
  attempt.

Deployed code first (the service-role promo writes work either way), then
the migration; production function bodies match a from-scratch replay.
Verified: step-up unit tests (7), a local admin server honouring a signed
stamp and rejecting a bare timestamp and a stamp signed for another user;
`promo-subscription-lockdown.integration.test.ts` (3) and the mixed refund
failure → retry → second failure path in `credits-ticket-redemption`
(organizer hold net −28.57 → −100 → −28.57, credit returned once).

### 27.5 Phase 4 — event referrals (2026-09-11)

Share an event → a friend buys through the link → after the event the sharer
earns 1% of the ticket price in credit (capped at 35% of that sale's net
revenue). **Ships switched off, in shadow mode.** Full design:
`docs/architecture/rewards-ledger.md` › Event referrals.

Migrations (applied to production before the code — additive; function hashes
identical to a replay; advisors: only the expected "RLS, no policy" INFO on the
new service-only tables):

- `20260911015208_referral_capture`: `referral_code` (one 7-character code per
  user, no look-alike characters; owner can read their own), `referral_touch`
  (click log with salted IP/UA hashes, 90-day purge job — a plain table, not
  partitions, at today's volume), `referral_attribution` (a signed-in
  visitor's latest touch per event), `device_install` (install/browser ids per
  user, a fraud signal only), `event_share.channel/referral_code`,
  `ticket_checkout.referrer_user_id/referral_code/referral_touched_at/
  referral_source` (immutable once stamped, by trigger),
  `reward_program_setting.referral_attribution_window_days` (7). Functions
  (service role only): `referral_ensure_code`, `referral_record_touch`,
  `stamp_checkout_referral` (re-checks everything: capture on, real code, not
  the buyer's own, not the organizer's, inside the window, referrer in good
  standing), `record_device_install`, `referral_purge_old_touches`.
- `20260911015504_rewards_engine`: `reward_event` (one decision record per
  referred checkout: amount, calculation, risk score and flags, status),
  `reward_outbox`, `risk_signal`; AFTER triggers on `ticket_checkout`,
  `ticket`, `transaction`, `event`, `payment_dispute` that queue an outbox row
  (only for referred sales); `rewards_process_outbox` (every minute, SKIP
  LOCKED, back-off, dead-letter after 8 tries + critical incident),
  `rewards_settle_due` (every 15 minutes: releases pro rata to the tickets
  still valid once the event has settled, voids refunded/cancelled sales,
  holds disputed/moderated ones), `rewards_notify_pending` (daily digest),
  `reward_review_decision`, `reward_rule_set_active`, `rewards_health`;
  `reward_program_setting.risk_weights`.
- `20260911015614_reward_event_rule_index`: covering index.

Engine rules: the `event_referral` rule must have a live version (none by
default); monthly budget ceiling enforced at accrual (over budget → deferred
to a later month, never dropped); caps per buyer per event, per referrer per
event and per month; deterministic risk score (blocking: self, organizer,
same email/phone/card or wallet; weighted: same device, new buyer account,
referrer refund rate, event concentration, velocity, open dispute; a
check-in lowers it) → pass / hold for review / reject; live credit only
unlocks for a referrer with a verified phone. **Shadow:** while
`shadow_mode` is on (default), or the referrer isn't in the program's
audience, every decision is recorded but no credit is posted and nobody is
notified. Orders paid entirely with credit earn no referral reward (no cash
revenue; the fee entry has no net revenue).

Code: `@abonten/core/rewards/referralCode`, `referralAttribution` (last touch
wins, window, the capped keyed store shared by cookie and app), `riskScore`
(+ 15 tests); `@abonten/services/rewards/referralCookie` (signed `abn_ref`
cookie, + tests), `referralCore` (link/code, touch logging, checkout
stamping, event-share logging, device sightings — honours
`REWARDS_KILL_SWITCH`); `validateCheckoutCore` stamps the winning touch after
opening a checkout (never blocks it); admin `referralAdminCore` (decision
list, shadow projection, held-reward decisions, rule versions with the
second-admin rule for cost increases; unbuilt rules can't be made live);
health check `rewards`. Web: `proxy.ts` stores `?ref=` in the signed httpOnly
`abn_ref` cookie and sets a random `abn_did` browser id (no database work);
`ReferralTouchLogger` logs the visit; the validate action reads only its own
signed cookie; share buttons add `?ref=` for signed-in users and log
`event_share`; /rewards shows the code. Mobile: `+native-intent` captures
`?ref=` into SecureStore (30 days) and logs the touch (signed out too); the
checkout sends the stored hint; an install id header on every API call;
share links carry the code; the Rewards screen shows it. Admin: Referrals
(projection, flags, top referrers, decision list), Review queue, Reward rules
(versions, make live / switch off, publish a new version), and the capture /
shadow / window settings are unlocked.

**Verified:** full integration suite **163/163** on a fresh replay (new:
`rewards-event-referral` 9 — stamping, accrual → settlement → release, refund
void, own/organizer/stale links refused, held → approved → released, same
card rejected, shadow posts nothing, rule off does nothing, clients locked
out); typecheck 11/11; parity 110; unit tests core 214 + services 35. Local
stack, real UI: admin made the rule live through the Rules page (a
self-published 2% version was refused activation by the same admin); web
share link carried `?ref=`; a second account opened it (signed cookie +
touch + attribution recorded), paid through a **real Paystack test-mode MoMo
charge**, the pg_cron job evaluated the sale within a minute (live pending
GH₵ 1.00), settlement released it, the referrer's /rewards and in-app
notification updated; Android: `https://abontenhub.com/events/…?ref=` opened
in the app signed out (touch logged with the install id), sign-in, checkout
stamped from the device-stored hint, event share sheet carried the user's
code and logged the share.

**Not verified / known limits:** iOS (universal links still wait on the Apple
Team ID); the real production cron run (the schedule is live but nothing is
stamped while capture is off); push for reward notifications (they are
in-app only, written by the engine in SQL, like the review-posted ones);
the daily stats rollup from the blueprint isn't built (the Referrals page
aggregates on the fly). Friend referrals, invite links and the Android
install referrer are Phase 5.

### 27.6 Phase 5 — friend invites (2026-09-11)

Invite a friend → they join with your link or code → when they first buy a
ticket of GH₵ 30 or more (or their own event sells to 10 verified buyers, or
an admin approves their place claim) you earn GH₵ 3 once it has settled;
they get GH₵ 2 welcome credit for that first order once their phone is
verified. **Ships switched off and in shadow mode** (both friend rules have
no live version; capture is off). Full design:
`docs/architecture/rewards-ledger.md` › Friend invites.

Migration `20260911032237_friend_referrals` (applied to production before
the code — additive, plus function replacements that keep every existing
call working; all 24 function hashes and grants identical to a replay;
advisors: nothing new):

- `user_referral` (one inviter per person for life: first bind wins; status
  bound → qualified → rewarded, or rejected / expired; the friend can read
  their own row). `reward_event.source_type` gains `user_referral`, `event`,
  `place_claim`; `reward_outbox` gains `claim_changed`.
- `referral_bind` (capture on + inviter rule live; refuses own code,
  unknown/disabled codes, accounts older than 7 days or that have bought,
  published or had a claim approved, circles up to 3 levels, restricted
  inviters), `referral_stats` (counts, earnings, recent friends as first
  name + initial, "invited by", whether a code can still be entered),
  `referral_resolve_code` (the invite page), all service-role only.
- Welcome credit: `_reward_grant_welcome` — a `reward_event` released at
  once through a new `immediate` branch in `_reward_accrue` (budget-gated,
  `welcome` lot, scope `first_order`, 30 days); needs a verified phone
  (`rewards_settle_due` sweeps for friends who verify later); refused if the
  friend already bought or shares the inviter's email/device.
- `first_order` credit is now spendable: `credit_spendable` takes the order
  total (new optional 3rd argument; the 2-argument version was replaced) and
  `credit_reserve` uses the same scopes — welcome credit counts only on a
  first ticket order of at least GH₵ 30 by someone with no paid order that
  still stands, and is spent before general credit.
- Inviter reward: `_reward_friend_decide` + the three qualification paths
  (`_reward_friend_qualify_order` / `_organizer` / `_claim`), triggered from
  the outbox (paid checkouts of a bound friend or of an event a bound friend
  organizes; claim status changes). Caps: 10 per inviter per month, review
  flag past 50 lifetime; risk as for event referrals plus "many friends
  joined within an hour" and the organizer block (a friend buying the
  inviter's own tickets is rejected). `_reward_settle_one` now handles the
  new sources (all-or-nothing release; the organizer path recounts buyers at
  settlement; the claim path checks the place is still theirs) and waits for
  the friend's phone too. A voided reward puts the friend back to `bound`
  so a later order can still qualify.
- Hardening: `place_claim_request` inserts must be `pending` with no
  reviewer (the policy only checked the claimant, so a user could file an
  already-"approved" claim row; ownership itself was never at risk).

Code: `@abonten/core/rewards/invite` (invite/Play Store links, install
referrer parsing, the cookie invite entry, result wording, + tests);
`@abonten/services/rewards/inviteCore` (`bindReferralCodeCore` — rate
limited 5/hour; `getReferralInviteCore`; `resolveReferralCodeCore` — 20/min
per IP; `invitesLiveCore`), `referralCookie` invite helpers (+ tests),
`getSpendableCredit(…, orderTotalMinor)`; admin `referralAdminCore`
(friend rules can be made live; friend stats on the Referrals summary),
`rewardsAdminCore` (referral graph on the account page,
`setReferralCodeDisabledCore`). Web: `proxy.ts` stores `/invite/CODE` (and
`?ref=` on pages that aren't events/places) in the signed cookie plus a
readable `abn_inv` flag; `InviteBinder` binds after sign-in; public
`/invite/[code]` page with Open Graph tags; "Have an invite code?" on
sign-in; /rewards Invite friends panel (link, WhatsApp share, stats, enter
a code) and a welcome-credit line. Mobile: `/invite/CODE` and
`abonten://invite/CODE` deep links, the Play install referrer
(`expo-application`, already in the dev/production build via
expo-notifications — now a direct dependency), a SecureStore pending
invite bound by `useInviteBinding` after sign-in, the invite screen,
Rewards › Invite friends (QR code via `qrcode` + react-native-svg, WhatsApp
share with a share-sheet fallback), the sign-in invite field. Routes:
`GET /api/mobile/rewards/invite`, `POST /rewards/referral/bind`,
`GET /rewards/referral/resolve` (public). Admin: friend rules on the Rules
page, friend stats on Referrals, labels in the decision table, referral
card + disable/enable code on the account page.

**Verified:** integration suite **174/174** on a fresh replay (new
`rewards-friend-referral` 11: link/offer/resolve, bind rules — own code,
circle, 8-day-old account, organizer, unknown/invalid — welcome only after
phone verification and only on a first order of GH₵ 30+, first order →
pending → released with the welcome credit spent on it, refund voids and a
later order re-qualifies, the inviter's-own-event block, organizer path
(2 buyers on a test rule) and approved place claim (release in 14 days),
monthly cap, shadow mode, same-device welcome refused, invites off, clients
locked out, a forged "approved" claim insert refused); unit tests core 220
+ services 36; typecheck 11/11; parity 113. Local stack, real UI: admin made
both friend rules live on the Rules page; web invite page (OG title "Ama M.
invited you to Abonten"), signed-out → sign-up by email with the invite
field prefilled → bound with a toast, cookie cleared; phone verified →
welcome credit on /rewards; checkout offered the GH₵ 2 on the first order,
a credit-only first order spent the welcome lot first and (correctly) did
not qualify the inviter; admin Referrals/account pages, disabling a code
made its invite page invalid. Android: `abonten://invite/CODE` signed out →
invite screen → sign-in with the code prefilled → email sign-up → bound
(device install recorded); Rewards showed the welcome credit; Invite
friends screen rendered the QR code and the WhatsApp share fell back to the
share sheet with the right message.

**Not verified / known limits:** the Play install referrer end to end (it
needs an install from the Play Store; the app isn't listed yet —
`ANDROID_APP_LISTED` in `@abonten/core/rewards/invite` hides the store link
until it is); `https://abontenhub.com/invite/…` opening the Android app
needs a new build (the `/invite` intent filter is added in `app.json`); iOS
(Team ID); a cash-paid qualifying first order through real Paystack
(covered by the integration test with Paystack mocked); push for the new
notifications (in-app only, like Phase 4).

### 27.7 Security: staff-only columns (2026-09-11)

Found while building Phase 6 and fixed straight away (migration
`20260911080616_staff_managed_column_guards`, applied to production first):

- **Any signed-in user could make themselves a platform admin** (or lift
  their own suspension/ban). `protect_user_info_privileged_columns()`
  (20260903231755) let a write through when `current_user` was `postgres`
  -- but the function was `SECURITY DEFINER`, and inside a definer function
  `current_user` is always the owner, so the guard passed for everyone.
  Reproduced on the local stack (`update user_info set is_admin = true
  where id = auth.uid()` succeeded as an ordinary user). Now `SECURITY
  INVOKER`: a browser session is `authenticated` and refused; the service
  role, migrations and `sync_is_admin_from_admin_user` still pass.
  Production had no abuse: the only `is_admin` user is the owner (also an
  active `admin_user`), nobody is suspended or banned.
- **Owners could undo moderation and self-verify places.** The owner UPDATE
  policies on `event` / `place` / `highlight` / `review` / `event_review` /
  `place_review` only checked ownership and `authenticated` could update
  every column, so an organizer could un-hide a removed event and a place
  owner could set `verified` / `claimed` (also on INSERT). New trigger
  `guard_staff_managed_columns()` refuses those changes from direct client
  writes unless `is_admin()`; staff paths (service role, an admin's session
  in `approve_place_claim`, `apply_moderation_action`) are unaffected.
  Production: no place verified/claimed and nothing moderated yet, so
  nothing to repair. Covered by `rewards-rebates.integration.test.ts`.

### 27.8 Phase 6 — organizer and venue rebates (2026-09-11)

Each month (pg_cron `rewards-monthly-rebates`, 03:00 on the 3rd, for the
previous month) `rewards_run_monthly_rebates(period)` looks at every event
that settled in the month (last end + 48 h) and decides, once per event:

- **Organizer rebate** (`organizer_rebate`, launch rate 20%) — a share of the
  **cash net revenue** Abonten kept on the event's standing sales: each paid
  checkout's share of `platform_fee_entry.net_revenue` (service fee minus
  Paystack), pro rata to tickets still valid and to the part paid in cash.
  Buyers who are the organizer or look like the same person (email, phone,
  device, the card they pay with) and disputed payments are left out.
- **Venue rebate** (`venue_rebate`, 5%) — the same basis, to the owner of the
  **verified** place the event was held at, only for other organizers'
  events; a venue owner who shares a device with the organizer is held for
  review, same email/phone rejected.
- **Organizer milestone** (`organizer_milestone`, GH₵ 20, once per
  organizer per threshold) — the first event that sells to 50 unique
  verified, unlinked buyers.

All three are **promotion credit** (lot kind `promotion`, scope
`promotions`, 180 days): it pays for featuring events and places only —
never tickets, never withdrawn. Gates (recorded as rejected): event
cancelled or removed, refund rate ≥ 10% (`max_event_refund_rate_bps`),
organizer account under 30 days old when the event settled
(`min_account_age_days`), no net revenue. A rebate at or above the
second-approver threshold (GH₵ 500) is held for review (`large_rebate`).
Budget-gated like every reward; released in the same run once the
beneficiary's phone is verified (otherwise `rewards_settle_due` releases it
later). **Shadow mode** records under a separate `:shadow` key, so a month
can be run in shadow and then again for real; a live decision is final and
re-runs skip decided events. One notification per person per run
(`promotion_credit_earned`, `milestone_reached`, in-app).

Migration `20260911083155_monthly_rebates` (additive + replaces
`_reward_settle_one` / `_reward_accrue` / `_reward_risk_weight` /
`get_rewards_program_public`; all 10 function hashes and grants identical to
a replay; advisors: only the expected "RLS, no policy" INFO for the new
service-role table `reward_rebate_run`). Nothing runs until a rebate rule is
live (all ship inactive).

Code: `@abonten/services/rewards/promotionCreditCore`
(`getPromotionCreditCore` — spendable-on-promotions, promotion-only
balance, rebate history via `rebate_stats`, live terms), web action
`getPromotionCredit` + `GET /api/mobile/rewards/promotion-credit`
(`api.rewards.promotionCredit()`); admin `rebateAdminCore`
(`getRebateSummaryCore`, `runMonthlyRebatesCore` — `rewards.configure` +
step-up + audit). UI: web Finances › Promotion credit card ("Feature an
event"), mobile Organizer › Finances card, "How to earn" copy on both Rewards
pages; admin Rewards › Rebates (rule status, run a month, runs, cost, top
earners, why events got nothing, decisions), the three rules can be made
live on Reward rules, rebate labels in the decision table.

**Verified:** integration suite **180/180** on a fresh replay (new
`rewards-rebates` 6: nothing while rules are off; shadow first then live for
the same month, 20% of cash net revenue with the organizer's own purchase —
paid without a card fingerprint — left out, promotion lot, promotion-only
spend, notifications, idempotent re-run, milestone once; young account and
refund-rate gates; venue 5% on a verified place, nothing on an unverified
one, held when the venue owner shares the organizer's device; waits for the
organizer's phone then releases; clients can't run it, read it, self-verify
a place, undo moderation or make themselves admin). Unit tests core 220 +
services 36; typecheck 11/11; parity 114; web + admin production builds.
Local stack, real UI: admin made the three rules live, ran the month in
shadow, turned shadow off in Program settings and ran it again (organizer
GH₵ 3.54 + milestone GH₵ 20, venue GH₵ 0.88, notifications, audit rows,
reconciliation clean); web Finances card showed GH₵ 23.54 and "Feature an
event" → featured a new event for 24 h paid fully with the promotion credit;
Android Organizer › Finances card rendered and its button opened My Events.

**Not verified / known limits:** a real month-end cron run in production
(first one on the 3rd after a rule is made live); a chargeback on a counted
sale after a rebate is released isn't clawed back (a rebate is ~0.6% of
ticket value; disputes open at run time are excluded); rebates go to the
place's owner at run time; push/email for the new notifications (in-app
only); iOS.

### 27.9 Phase 8 — loyalty, promoter commissions, place visits (2026-09-11)

Phase 7 (cash withdrawals) is skipped: the owner ruled cash out of version 1.
Owner decisions for Phase 8 (2026-09-11): promoters are paid their
organizer-funded commission in **Abonten Credit**, not cash; **anyone who
shares** can earn it (the existing `?ref` links, the organizer only sets the
rate); the loyalty reward is the **service fee back as credit**, not a fee
waiver at checkout. Migration `20260911104206_rewards_p8_loyalty_promoters_visits`
(all 26 new/replaced function hashes and grants identical to a fresh replay;
advisors: only INFO items — `place_visit_key` has RLS and no policy by
design, `event_promoter_commission.updated_by` has no index). All three
rules ship **inactive**; everything respects shadow mode.

- **Loyalty fee rebate** (`loyalty_fee_rebate`, Abonten-funded, budget-gated):
  every 5th paid ticket order of GH₵ 20+ on a **different** event within 90
  days gets the service fee it paid **in cash** back as reward credit
  (100%, max GH₵ 10), pending until that event settles; tickets to your own
  events don't count; a reward starts a new count; refunded / cancelled
  orders drop out (the reward is voided and the next order can earn it).
  Evaluated on `checkout_paid` (`_reward_loyalty_evaluate`; the outbox
  trigger now emits every paid order while the rule is live). Progress:
  `loyalty_progress(user)` → `getLoyaltyProgressCore`, web action
  `getLoyaltyProgress`, `GET /api/mobile/rewards/loyalty`; a "Service fee
  back" card on both Rewards pages.
- **Promoter commission** (`promoter_commission`, **organizer-funded**,
  outside the reward budget): the organizer offers 1–30% on an event
  (`event_promoter_commission`, public read, service-only write via
  `setEventPromoterCommissionCore`); a paid checkout stamped with someone's
  referral code earns that promoter rate × ticket price as reward credit
  after the event. The same amount is **charged to the organizer at once** as
  a negative `organizer_ledger_entry` of type `promoter_commission` (so it is
  pending with the event's earnings and can never be paid out first) and
  given back as `promoter_commission_reversal` when the sale is refunded,
  cancelled, rejected in review or charged back, pro rata for cancelled
  tickets. Same risk checks as event referrals (self / organizer / same
  email, phone, card rejected; shared device held). Stacks with the 1% event
  referral (different payer). The four organizer balance functions
  (`get_organizer_finance_overview`, `get_organizer_pending_earnings`,
  `request_organizer_payout`, `admin_create_payout`) and
  `get_organizer_ledger_transactions` include the new types; admin finance
  and the event finance summary show "Promoter commissions". Offered only
  while referral capture is on. UI: web Manage event › Promotion tab and the
  app's Event Insights ("Promoter commission" card: rate, stop, sales and
  commission figures); "share and earn X%" under an event's share button
  (web) / on the event screen (app) for signed-in sharers.
- **Place visits** (`place_visits`, Abonten-funded, monthly): the owner shows
  a QR code that **changes every 30 seconds** (`place_visit_code`, HMAC of
  the place and the 30-second window with a per-place secret in
  `place_visit_key`; the previous code is still accepted). It opens
  `/places/<slug>?visit=CODE`; the visitor checks in on the web (browser
  location) or in the app (App Link, or the in-app scanner) —
  `place_visit_record` accepts it within 150 m (+ up to 100 m of reported GPS
  accuracy), not for the owner, not from a mocked location (Android), once
  per person per place per day (`place_visit`). Once a month is over, the
  monthly run pays the owner of a **verified** place GH₵ 0.50 promotion
  credit per different visitor with a verified phone, older than a day, not
  looking like the owner (max 40 a month). Owner panel: web Manage place ›
  Insights (QR, "Show on a screen", today / this month / last month /
  credit) and the app's Place insights › Visitor check-in code. Admin:
  decided on Rewards › Rebates with the other monthly rewards.

Admin: the three rules on Reward rules; new Rewards › **Promoters &
loyalty** page (live rules, events offering a commission, promoter sales,
commission charged to organizers, loyalty rebates, shadow projections, top
promoters, decisions); place visits on Rebates.

**Verified:** integration suite **187/187** on a fresh replay (new
`rewards-p8` 7: loyalty on the 5th different event only, own events and
repeat orders don't count, reset after a reward, released after the event,
voided on refund; commission charged to the organizer at once (pending
balance 90 of 100), half released and half returned for a cancelled ticket,
full return on refund, nothing charged in shadow, no stamp for the
promoter's own purchase, stop = later sales earn nothing, only the organizer
can set it and only within the bounds; check-in accepted only with the
current code, at the place, not mocked, once a day, not the owner; monthly
visits reward 3 of 5 visitors counted (no phone / owner's device left out),
shadow then live, current month not decided; clients can't read the new
figures, write the tables or call the functions). Unit tests core 223 +
services 36; typecheck 11/11; parity 118; web + admin production builds.
Local stack, real UI: admin made the rules live; organizer offered 10% on
web; the sharer saw "the organizer pays promoters 10%"; a sale through the
link → organizer Finances pending GHS 390 = sales − GHS 10 commission, a
"Promoter commission −GHS 10, pending" ledger line and the Promotion-tab
figures; the promoter's Rewards activity showed GH₵ 10 pending; the loyalty
buyer's 5th order → GH₵ 5 pending, count back to 0; owner's rotating QR (new
image every 30 s, full-screen view); web check-in refused when 4 km away,
accepted at the place, "already checked in" on a repeat; admin ran last
month from Rebates → Osu Courtyard GH₵ 1.50 (3 of 3 visitors). Android:
Event Insights commission card (changed to 12%), finance summary and ledger
lines, check-in from the `?visit=` link at the place (recorded, 35 m),
in-app scanner sheet opened, owner's check-in QR screen (today 2, last
month 3, GH₵ 1.50), Rewards loyalty card and "how to earn", "share this
event and earn 12%" on the event screen.

**Not verified / known limits:** scanning a real QR with a phone camera (the
link it opens and the in-app sheet were tested separately); a live cron run
in production; iOS; push/email for the new notifications (in-app only). A
refund an admin makes **after** an event settled doesn't take back a
commission already paid (only chargebacks do) — the organizer keeps the
deduction for that sale. A commission held for review or waiting for the
promoter's phone keeps the organizer's deduction until it's released or
voided (at most 90 days). Test-card purchases never earn (shared card
fingerprint), same as Phase 6.

### 27.10 Push and email for reward notices; shadow data switched on (2026-09-11)

Every reward notice is written in SQL by `_reward_notify`, so until now none
of them reached a phone or an inbox (in-app only — createNotificationCore's
push never ran for them). Migration
`20260911152213_reward_notification_delivery` adds a delivery queue:

- `_reward_notify` also inserts `notification_delivery` rows: a **push** for
  every reward notice, and an **email** for the three about credit someone
  can use now (`reward_available`, `welcome_credit`,
  `promotion_credit_earned`). Pending / reversed / "friend joined" notices
  are push-only.
- The `notification-delivery` pg_cron job (every minute,
  `run_notification_delivery`) re-queues claims older than 5 minutes, drops
  stale rows (push > 1 day, email > 7 days) and — only when something is
  due and `notification_delivery_config.dispatch_url` is set — makes one
  `net.http_post` to `POST /api/notifications/deliver` with the config
  row's random token in `x-delivery-token` (no env var needed; the route
  reads the row with the service role and compares in constant time).
- The route runs `@abonten/services/notifications/deliveryCore`:
  `notification_delivery_claim` (skip-locked), one Expo push per person
  (several notices → "N Abonten Rewards updates"), one email per person
  (React email `RewardUpdateEmailTemplate`, sent by
  `apps/web/src/utils/sendRewardUpdateEmail.ts` from
  `rewards@abontenhub.com`), then `notification_delivery_finish`
  (sent / skipped no_device, no_email, channel_off / back in the queue,
  failed after 5 tries). `sendPushToUser` now returns what happened
  (`sent` / `no_devices` / `failed`); its other callers ignore it.
- **When:** pushes wait out the night (21:00–08:00 Accra); at most one
  reward email per person per 12 hours (later notices go in the next one).
  Phone-only accounts have no email and get the push only.
- **Switches:** `reward_program_setting.notify_push_enabled` /
  `notify_email_enabled` (both on), Admin › Rewards › Program settings ›
  Notifications, which also shows the last 7 days' sent / waiting / skipped
  / failed counts. Nothing is sent in shadow mode (no notices are written).
- `proxy.ts` excludes `api/notifications` (the cron call carries no cookie).
- Production `dispatch_url` = `https://www.abontenhub.com/api/notifications/deliver`
  (set after the deploy; NULL in the migration so a local replay never
  calls production).

**Shadow data switched on in production (owner's request, 2026-09-11):**
Referral capture on and all nine v1 rules live, shadow mode still on,
program visibility unchanged (off, staff) — decisions are recorded, no
credit is posted, nobody is notified. Done in SQL with ten
`admin_audit_log` rows (actor NULL, `request_meta.source = claude-code`).
August 2026 was run in shadow at once: 2 events decided, both rejected (a
50% refund rate; the only buyer was linked to the organizer), cost GH₵ 0 —
production has had almost no real ticket sales yet. Side effect: the
sign-in screen's "Have an invite code?" field now shows for everyone
(invites are "live" = capture on + inviter rule live); only staff can see
their own code, and a bound friend's welcome credit is recorded in shadow,
not paid.

**Verified:** integration suite **192/192** on a fresh replay (new
`rewards-notification-delivery` 5: welcome credit queues push + email and
the inviter's notice is push-only; delivered once with the notice's text
and the person's name; no device → skipped; failed email retried and failed
for good after 5 tries; switched-off channels skipped; only the config
token accepted; clients can't read the queue or call the functions). psql
checks on the local stack: the 12-hour email wait, stale push dropped,
expired claim re-queued, one HTTP call queued only when something is due.
End to end on the local stack: pg_cron → pg_net → the local web route → a
real Expo push on the Android emulator ("Your credit is ready"; tapping it
opened Rewards) and two real Resend emails to Resend's test inboxes (one
carrying two notices, subject "Abonten Rewards: 2 updates"). Admin switch
saved and audited. All 5 function hashes and grants identical in
production; advisors: only INFO (the two new tables have RLS and no
policy by design; new index unused yet). Types regenerated from production.

**Not verified:** a production delivery (no reward is paid live yet); iOS
push; email in real inboxes (Gmail/Outlook rendering). No per-person opt-out
for reward emails (they are account notices about credit); the other
SQL-written notifications (review posted, event cancelled) still don't push.
(All three followed up in §27.11. Production delivery was confirmed the same
day with a labelled test notice to the owner: push accepted by Expo, email
delivered by Resend.)

### 27.11 Reward email opt-out, review / cancellation pushes, email client check (2026-09-11)

Migration `20260911163306_notification_preferences_and_app_push`:

- **Stop reward emails, per person.** `notification_preference`
  (`reward_emails`, default on; RLS on, no client grants — written by
  `@abonten/services/notifications/rewardEmailPreferenceCore` with the
  service role). Three ways: the "Email me when credit is ready" switch on
  the Rewards page (web `getRewardEmailPreference` / `setRewardEmailPreference`;
  app `RewardEmailCard` → `GET/PUT /api/mobile/notifications/reward-emails`),
  the footer link in every reward email (`/unsubscribe/rewards?u=&t=`, public
  page — added to the middleware's public routes — that asks before changing
  anything and offers to turn them back on; `setRewardEmailsByLink`, web
  only), and one-click `List-Unsubscribe` / `List-Unsubscribe-Post` headers
  (`POST /api/notifications/unsubscribe`, POST only so link scanners can't
  unsubscribe anyone). The link carries the user id and
  `HMAC(deriveSigningKey("reward-email-unsubscribe:v1"), userId)` — no sign-in,
  no expiry, no new env var; rotating the service-role key invalidates old
  links. `notification_delivery_claim` skips a queued email for someone who
  opted out (`opted_out`). Phone-only accounts see the switch off and
  disabled (no address).
- **"New review" and "Event cancelled" now push.** An AFTER INSERT trigger on
  `notification` (`_notification_queue_app_push`, only for types
  `review_received` / `event_cancelled` — both written in SQL, neither by
  `createNotificationCore`, so nothing pushes twice) queues a push with
  `source = 'app'`. A cancellation is `urgent` (no night wait); a review
  waits for 08:00 like reward pushes. A BEFORE INSERT trigger gives the
  cancellation `data = {kind: 'ticket', ticketsSection: 'refunds' |
  'cancelled'}`, so a tap opens the app's Tickets tab on that section
  (`tickets.tsx` reads `?section=`); it used to open nothing. Several of
  these for one person are sent one by one (each opens its own screen); the
  program's push/email switches and the admin counts cover reward notices
  only (`source = 'rewards'`).
- **Email clients.** `RewardUpdateEmailTemplate` rewritten for Gmail and
  Outlook after a caniemail check (`@jsx-email/doiuse-email`, run outside the
  repo): plain inline styles, a Helvetica/Arial font stack (Outlook for
  Windows falls back to Times New Roman on `ui-sans-serif`), react-email
  `<Button>` (Outlook ignores padding on a plain link), no `<style>` block,
  class selectors or `display:none` logo swap (Gmail's mobile web client and
  Outlook drop them — the old template would have shown two logos there),
  and the logo on a white tile (`ABONTEN_LOGO_EMAIL_TILE_URL`) so it stays
  readable when a mail app darkens the email. What's left in the report is
  cosmetic: square button corners in Outlook for Windows, and react-email's
  standard hidden preview text. (The ticket-purchase and event-cancellation
  emails were moved onto the same parts right after — see below.)

**Verified:** integration suite on a fresh replay (3 new tests in
`rewards-notification-delivery`: opted-out email skipped while the push
still goes; the signed link works without sign-in and refuses another
person's / a tampered token; a review and a cancellation each queue their
own push, the cancellation urgent and routed to Tickets › Cancelled,
unaffected by the reward switches; clients can't read or write
`notification_preference`). Local stack, real UI: web Rewards page switch
(saved, toast); signed-out unsubscribe page (Unsubscribe → "You're
unsubscribed" → Turn them back on; a tampered link → "This link isn't
valid"); one-click POST → off, GET → 405. Android emulator: the Rewards
card switch (saved, toast); a real review → "New review" push → tap opened
the event's Reviews screen; a real cancellation → "Event cancelled" push →
tap opened Tickets › Cancelled. A real reward email through the local
pipeline to Resend's test inbox (footer link and Outlook button markup
present). Rendered screenshots at 640 px, 375 px and a forced-dark
approximation.

**Not verified:** Outlook for Windows and the Gmail apps themselves (no
access to those clients here — the owner can open the next reward email in
Gmail); iOS push.

**All emails on one client-safe layout (2026-09-11, code only).** The three
emails (`TicketPurchaseEmailTemplate`, `EventCancellationEmailTemplate`,
`RewardUpdateEmailTemplate`) are now built from shared parts in
`apps/web/src/components/organisms/EmailParts.tsx` (`EmailShell` with the
tiled logo and heading, `EmailIntro`, `EmailDetailRow`, `EmailButton`,
`EmailFooter`, …), so the Gmail / Outlook / dark-mode rules above live in one
place. Same wording and data as before; the purchase email's label / value
rows are a fixed two-column table that wraps on a phone instead of a media
query that stacked them, and ticket codes use a Courier stack. The white
logo (`ABONTEN_LOGO_EMAIL_DARK_URL`) was removed — nothing uses it now; the
ticket PDF keeps the plain logo. doiuse-email before → after for the
purchase email: `display:none` ×3, class selectors, `@media` and the
`ui-sans-serif` / `ui-monospace` stacks → only react-email's hidden preview
text and the button's rounded corners in Outlook for Windows. Checked:
rendered HTML of all three at 640 px, 375 px and forced dark; web typecheck
and production build. Not sent through a real purchase or cancellation.


---

## 28. Field Ops — regional promotion & field operations programme, Phases 0–8 (2026-09-11/12)

A modular, switchable programme: a ~12-person regional team (team lead,
content creator, offline + online members) is assigned to the towns of one
region, onboards businesses and organizers, and earns a configurable
commission per successful onboarding (GH₵ 5 at launch). Design reference and
runbook: [docs/architecture/field-ops.md](docs/architecture/field-ops.md);
the approved 23-section plan (9 phases) lives with the owner. Owner
decisions 2026-09-11: workers/leads use the **web app** (`/field`, Phase 1;
Expo section optional later); ownership is proven by an **OTP the business
owner enters** (Phase 2); a commission needs the **team lead's review + a
7-day holding period re-checked by a sweep** (Phase 3); payouts are **weekly
manual MoMo batches** approved by a second admin (Phase 4).

**Naming:** everything is prefixed `fieldops` (`fieldops_*` tables and
functions, `fieldops.*` permissions, role `field_ops_manager`, `/field-ops`
in the console, `fieldOps/` folders, `FIELD_OPS_KILL_SWITCH`) so the module
can be found, switched off and removed as one unit; "promotion", "campaign"
and "commission" already mean paid featuring, `reward_campaign` and
`event_promoter_commission`.

**Phase 0 (migration `20260911174652_fieldops_core`, applied to production
via MCP, replays cleanly locally; ships OFF — `program_enabled = false`, 8
seeded rule versions all inactive, no campaign):**
- `fieldops_program_setting` (singleton: master switch, verification
  defaults, duplicate-detection thresholds, housekeeping, push switch; the
  worker-UI / commission-generation / payout switches exist but are refused
  by the service until their phases ship), `fieldops_region`,
  `fieldops_territory` (PostGIS point + radius, optional polygon that wins;
  generated `centre_lat/lng` + `boundary_geojson` so PostgREST reads plain
  values; `fieldops_territory_contains` is the one containment rule),
  `fieldops_campaign` (draft → active → paused → winding_down → completed →
  archived via `fieldops_set_campaign_status`; one live campaign per region;
  activation needs an active territory + an active team lead),
  `fieldops_team` + `fieldops_team_member` (roles team_lead /
  content_creator / offline_member / online_member; invited / active /
  suspended / left; phone invitations bind through
  `fieldops_bind_invited_memberships`; payout MoMo columns column-level
  revoked from clients), `fieldops_commission_rule` (versioned, immutable
  by trigger, programme default or per-campaign override, one live per key
  via `fieldops_commission_rule_set_active`).
- **Access:** team leads and workers are ordinary accounts — never
  `admin_user` rows (`addTeamMemberCore` refuses admins, because an
  `admin_user` row flips `user_info.is_admin` and the staff bypasses with
  it). Clients have SELECT only, scoped by the self-only helpers
  `fieldops_is_member` / `fieldops_is_lead_of_team`; no client
  INSERT/UPDATE/DELETE on any `fieldops_` table. Admin permissions
  `fieldops.view / manage / rules / verify / commissions.approve /
  commissions.pay` (manage, rules, approve, pay need step-up); role
  `field_ops_manager`; `operations` gets view/manage/verify, `finance_admin`
  view/approve/pay, `analyst` view. A costlier self-published rule version
  needs another admin to activate it; nothing can be made live until the
  phase that pays it ships (`SHIPPED_ACTIVITIES`).
- **Code:** `@abonten/types/fieldOps`, `@abonten/core/fieldOps/
  {campaignLifecycle,territory}` (pure, unit-tested),
  `@abonten/validation/fieldOpsSchemas`, `@abonten/services/fieldOps/shared/
  {fieldOpsContext,killSwitch}` (`resolveFieldOpsContext` = the member/lead
  authorization primitive, mirrors `resolveAdminContext`),
  `@abonten/services/admin/fieldOps/*` (settings, regions/territories +
  optional Google geocoding, campaigns, team, rules, overview — every fn
  re-checks its permission and audits), Admin › **Field Ops** (Overview,
  Campaigns + detail with status controls and team management, Regions &
  territories, Commission rules, Settings), 11 server actions.
- **Verified:** core unit tests 18; integration `fieldops-rbac` (10: every
  client write refused with 42501, scoped reads, payout columns and
  rules/settings unreadable, stranger sees nothing, self-only helpers,
  permission checks, admin-as-member refused, one lead per team, immutable
  rules + one live per key + second-approver rule) and `fieldops-lifecycle`
  (4: activation guards, full state walk incl. invalid moves refused by TS
  and SQL, one live campaign per region, polygon-over-radius containment,
  phone invitation binding) — all green on a fresh local replay; services +
  admin typecheck; admin production build; `get_advisors` shows only the
  expected authenticated-executable WARNs for the four self-only helpers
  (same class as `is_staff`). CI gained a `unit-tests` job (core + services
  vitest + `check:api-parity`), which were not in CI before.
**Phase 1 — field shell (migration `20260911181444_fieldops_assignments`,
applied to production via MCP; still inert until an admin switches the
programme on and activates a campaign):**
- `fieldops_assignment` — one member × one territory × a date range
  (`starts_on = ends_on` for a day); `assigned → started → completed |
  cancelled`; reassignment is cancel + a new row; one open assignment per
  member per territory (partial unique); offline members check in with the
  device's GPS (`start_location`, generated `start_lat/lng`,
  `start_accuracy_m`, `start_distance_m` from the territory centre —
  informational, shown to the lead, never refused on). The
  `fieldops_assignment_check` trigger enforces member ∈ team ∈ campaign,
  `member_user_id` = the membership's user, active offline/online member,
  mode matches role, territory active and in the campaign's region.
  `fieldops_prospect` — a business/organizer a member identified in a
  territory (`identified → contacted → interested | declined | converted`,
  `contact_attempts` jsonb appended by the member, optional
  `matched_place_id` for "already on Abonten"); the same integrity trigger.
  RLS on both: SELECT own rows (`member_user_id = auth.uid()`) or
  `fieldops_is_lead_of_team(team_id)`; no client writes.
- **Services** (`packages/services/src/fieldOps/`): `shared/fieldOpsRows`
  (row mappers, `pointWkt/polygonWkt`, `notifyFieldOps` → in-app + push via
  `createNotificationCore`, honouring the programme's push switch);
  `member/{myFieldOpsQuery,assignmentsCore,prospectsCore}` and
  `lead/{leadDashboardQuery,leadTerritoriesCore,leadAssignmentsCore,
  leadTeamCore,announceCore}` — every core `(serviceClient, userId, input)`
  re-derives the caller's membership with `resolveFieldOpsContext` +
  `requireMembership(role)` and gates on the campaign status (plan §6:
  planning in draft/active, starting only while active, prospects while
  active/winding_down, team changes in draft/active/paused). A lead never
  reads payout details, never appoints another lead, never edits their own
  row; suspending/removing a member cancels their open assignments.
  `getMyFieldOpsCore` also binds pending phone invitations
  (`fieldops_bind_invited_memberships`) and honours the
  `worker_ui_enabled` switch (now editable in Admin › Field Ops › Settings).
- **Transports:** 18 web Server Actions in `apps/web/src/actions/fieldOps/`
  (shared plumbing `apps/web/src/utils/fieldOpsAction.ts`: cookie session →
  zod → service-role client → core) and 15 `/api/mobile/field-ops/**` route
  handlers built on one `fieldOpsRoute` helper
  (`api/mobile/field-ops/_lib/handler.ts`), typed as `api.fieldOps.*` /
  `api.fieldOps.lead.*` in `@abonten/api-client` (parity: 134 routes).
- **Web UI** (`apps/web/src/app/(pages)/field/**`, components in
  `apps/web/src/fieldOps/{atoms,molecules,organisms}`): the layout 404s
  unless the programme + worker UI are on and the visitor holds a membership
  (`loadFieldOpsMe` = request-cached `getMyFieldOps`). Members: `/field`
  Today (campaign banner, today's assignments with Start [GPS check-in for
  offline] / Complete, quick stats), `/field/assignments`,
  `/field/territory/[id]` (territory, own assignments, "Add a business",
  prospects with contact logging). Team lead: `/field/lead` (coverage board
  covered / completed / uncovered + coverage %, today's assignments, team
  headcount), `/field/lead/territories` (add/edit with "Find on the map" via
  the existing `/api/geocode` proxy, mark completed / reopen),
  `/field/lead/assignments` (day picker, create member × territory × dates,
  cancel with reason), `/field/lead/team` (invite by phone, suspend /
  reactivate / remove), `/field/lead/announce`. A "Field work" link
  (`FieldOpsNavLink`, `useFieldOpsMe`) appears in the header and side menu
  only for people with a membership while the programme is on. English
  only for now (same as Rewards; the i18n namespace is deferred).
- **Notifications:** `fieldops_assignment_created`,
  `fieldops_assignment_changed`, `fieldops_membership_added`,
  `fieldops_announcement` with `data.kind = "fieldops"` + `fieldOpsRoute`
  (new `NotificationEntityKind`; mobile's `notificationTarget()` falls
  through to `link` until Phase 9).
- **Verified:** integration `fieldops-assignments` (10: lead-only planning
  and cross-campaign refusal, one open assignment per member/territory +
  reassignment history, wrong role / past date / foreign territory refused
  by the trigger, RLS self-or-lead reads with no client writes, GPS start →
  distance recorded → second start refused → complete, paused campaign
  blocks starting, prospects need an open assignment + contact attempts
  move status + phone masked for the lead, coverage board + lead territory
  scope, phone invites + lead-appointment refused + suspension cancels open
  work + self-edit refused, announcements reach every active member but the
  sender) plus the Phase 0 suites and the full integration run on a fresh
  local replay; core / services unit tests; services, admin, web and
  api-client typecheck; web production build; `check:api-parity`. The
  `/field` pages are not yet exercised in a browser.
**Phase 2 — place onboarding wizard, owner OTP, evidence, lead review
(migration `20260911215206_fieldops_onboarding`, applied to production via
MCP):**
- **Model.** `fieldops_onboarding` is the activity record from wizard
  start to the lead's decision: member/team/campaign/assignment/territory/
  prospect links, `mode`, `kind`, `activity_key`, the business and its
  owner (`owner_phone_e164`, OTP-resolved `owner_user_id`, prior place/
  event counts), the real entity (`place_id` FK on delete set null;
  `client_request_id` is the one handed to `create_place`, so a retried
  submission finds the same place), the member's position at submission
  (`submission_location`, `submission_distance_m` to the pin,
  `inside_territory`), the duplicate-search snapshot (`similar_matches`,
  `duplicate_acknowledged`), and the lifecycle `draft → submitted →
  verified | needs_changes | rejected` (`needs_changes → submitted`,
  `verified → succeeded | flagged | rejected` reserved for the Phase 3
  sweep, `withdrawn` from draft/submitted/needs_changes). CHECKs:
  owner ≠ member, reviewer ≠ member; partial uniques: a place/event is
  onboarded once programme-wide, one live onboarding per owner per campaign
  unless an admin waives it. `fieldops_onboarding_evidence` (private
  bucket `fieldops-evidence`, key `<campaign>/<onboarding>/<uuid>.<ext>`,
  captured GPS + accuracy, `uploaded_at` set when the service sees the
  object) and the append-only `fieldops_onboarding_event` timeline
  (trigger refuses UPDATE/DELETE; service_role has only SELECT/INSERT).
  `fieldops_prospect.onboarding_id` links a prospect to the onboarding it
  became (`converted` on submission). `phone_otp_state.purpose` gained
  `fieldops-owner`.
- **Functions (service_role only):** `fieldops_transition_onboarding` —
  the one way a status changes (row lock, lifecycle table, owner-verified
  guard for `submitted`, self-review guard, timestamp stamping, timeline
  row); `fieldops_find_similar_places` — pg_trgm name similarity within a
  radius OR exact phone/WhatsApp digits match anywhere, ordered by phone
  match → similarity → distance; `fieldops_phone_belongs_to_member` — is
  this phone any team member's (invited phone or `auth.users.phone`).
  RLS: members SELECT their own onboardings (owner phone/user columns are
  column-level excluded — the number is masked in every client view and
  only an admin with `users.view_pii` sees it), leads their team's;
  evidence/timeline follow the onboarding; no client writes.
- **Owner OTP** (`fieldOps/member/ownerOtpCore`): the code goes to the
  OWNER's phone through Hubtel with its own purpose; refused outright when
  the number is the member's own or any team member's; rate-limited per
  member (`consume_rate_limit`, 20/hour) and per phone (60 s cooldown, 5
  attempts, 5-minute TTL from `phoneOtpStore`). Verifying runs the same
  `findOrCreateUserByPhone` as phone sign-in (now exported from
  `phoneAuthCore`) — the owner's account exists from that moment with a
  confirmed phone and no session — then `attachOwnerCore` pins it (owner
  ≠ member, owner not a team member, prior counts). Online members get a
  **consent link** `/consent/field/<token>` (HMAC token from
  `deriveSigningKey("fieldops-consent")`, 30-minute TTL) the owner opens
  on their own phone; the public page is token-authorised and per-IP
  rate-limited.
- **Submission** (`submitOnboardingCore`): needs the owner verified, an
  active campaign (winding_down only for fixes to returned work), the
  daily cap (`daily_submission_cap` counts submissions per member per UTC
  day), photos uploaded under the member's own signed Cloudinary folder,
  the member's GPS position for offline work, storefront + interior
  evidence for offline work (confirmed against the bucket), and a
  server-side duplicate re-check (a strong match must be acknowledged; a
  same-phone match is refused outright pending claim assistance in P5).
  It then calls the existing **`postPlaceCore`** with the OWNER's user id
  on the service role (so `place.owner_id` is the owner from the first
  instant; the gallery rows are inserted directly because
  `addPlacePhotoCore` checks the folder against the owner), records
  distance / territory containment (`fieldops_territory_contains`),
  snapshots the matches, transitions to `submitted`, marks the prospect
  converted and notifies the active team lead
  (`fieldops_submission_received`).
- **Review** (`fieldOps/lead/reviewCore`): the lead's queue (submitted
  first) and decision; a note is required unless verifying; `verified`
  snapshots the rule in force (`rule_id`: campaign override, else
  programme default) and `holding_until` (campaign override → rule
  `holding_days` → programme default); the member is notified
  (`fieldops_submission_reviewed`). Admin › Field Ops › Onboardings lists
  everything (status / campaign filters), the detail shows evidence
  (signed URLs), timeline, similar listings and the **eligibility
  checklist**, and `fieldops.verify` can decide a submitted onboarding in
  the lead's place (recorded as an override, audited
  `fieldops.onboarding.<decision>`).
- **Pure logic** (`@abonten/core/fieldOps`): `duplicateScore` (phone match
  decisive; name similarity discounted by distance; "strong" needs ≥ 0.6
  similarity inside the radius) and `eligibility` (`evaluateEligibility`
  = plan §8.2 as hard/soft/info checks; the TS copy drives the checklist,
  the Phase 3 SQL sweep will be the authority) — 11 unit tests.
- **Web UI:** `/field/onboard/[id]` five-step wizard (business + pin +
  duplicate check → owner code / consent link → details with the existing
  category picker and opening-hours editor → cover + gallery via the
  existing signed Cloudinary upload and evidence via
  `storage.uploadToSignedUrl` → review & submit), state kept in
  `sessionStorage` per onboarding; `/field/submissions` + `[id]`;
  `/field/lead/review` + `[id]` with the decision form; "Onboard this
  business" on the territory page and on each place prospect;
  `/consent/field/[token]` public owner page. 15 new web actions, 12 new
  `/api/mobile/field-ops/**` routes (`api.fieldOps.*onboarding*`,
  `api.fieldOps.lead.review/decide`; parity 146).
- **Verified:** integration `fieldops-onboarding` (11: assigned-territory
  gate + idempotent start, own/team phone refused as owner + cooldown,
  wrong code / consumed code, owner ≠ member at service and CHECK level,
  consent token round-trip + expiry, GPS/evidence/photo-folder gates then
  a place owned by the owner with the onboarding's client_request_id,
  similarity by name and by phone + same-owner/same-place refused by the
  partial uniques, RLS self-or-lead with the owner phone column
  unreadable and the timeline append-only, self-review refused →
  needs_changes → resubmit (one place still) → verified with holding,
  admin decision with/without `fieldops.verify` + audit row, prospect
  conversion), plus the P0/P1 suites; core/services unit tests; services,
  admin, web and api-client typecheck; web + admin builds; parity.
  Hubtel is faked in the suite (`sendOtp`/`verifyOtp` deps); the real SMS
  path and the wizard in a browser are not yet exercised.
**Phase 3 — commission ledger + eligibility sweep (migrations
`20260911223818_fieldops_commissions`, `20260911223847_fieldops_reconciliation`
and `20260911230537_fieldops_sweep_array_fix`, all applied to production via
MCP, advisor-clean, replay from scratch; branch `feat/field-ops-p3`).**

- **Ledger.** `fieldops_commission` — minor units, currency, the
  `rule_id`/`rule_version`/`amount_minor` frozen at verification, statuses
  `pending → approved → in_payout → paid` plus `rejected` / `reversed`,
  `idempotency_key` unique (`onboarding:<id>`, `reverse:<id>`), a partial
  unique so one onboarding earns once, and CHECKs that an earning is never
  negative and an offset never positive. `fieldops_commission_guard` allows
  **only** the status and its stamps to change and only along that
  lifecycle; there is **no DELETE grant at all**, not even for
  `service_role` (the money-path posture, one step stricter). Append-only
  `fieldops_commission_event`; `fieldops_job_run` records every sweep and
  housekeeping run. Clients SELECT their own rows (a lead the team's) with
  the payout plumbing columns revoked, and write nothing.
- **The sweep.** `fieldops_run_eligibility_sweep(limit)` on pg_cron every 15
  minutes (`fieldops-eligibility-sweep`), a no-op unless `program_enabled`
  **and** `commission_generation_enabled`. It takes `verified` onboardings
  whose `holding_until` has passed (`for update skip locked`), calls
  `fieldops_evaluate_onboarding` — the SQL authority for plan §8.2, mirrored
  in TypeScript by `@abonten/core/fieldOps/eligibility` for the review
  checklist — and then: all checks pass → `succeeded` + commission
  `approved`; a **hard** failure (listing gone, unpublished, moderated away,
  owner changed, or not the place this onboarding created) → `rejected` with
  the failed keys in `flags` and the commission `rejected`; a **soft**
  failure or a `spot_check_bps` sample → `flagged` for an admin with the
  money left `pending`; over `budget_cap_minor` → stays `verified` with
  `budget_exhausted`; a rule that pays on `event_started` / `claim_approved`
  → parked with `awaiting_release_policy` until P5/P6. A per-row exception
  handler keeps one bad row from stopping a run. `fieldops_run_housekeeping`
  (daily 02:25) closes reviews left open past a completed campaign's grace
  period. `fieldops_decide_flag` resolves a flag (approve → payable with the
  admin as approver; the admin who verified a row may not decide its flag);
  `fieldops_reverse_commission` never edits the original — a **paid** one
  gains a negative offset beside it so the money that left stays on record.
- **Observability.** `fieldops_health()` (sweep lag and failures, overdue
  holding periods, stuck reviews, stale flags, successful onboardings with
  no commission, payable commissions with no rule, pending/approved totals)
  is check key `fieldops` on Admin › Monitoring — a switched-off programme
  reads healthy rather than lagging. `run_financial_reconciliation` gains
  two Field Ops invariants (every `succeeded` onboarding has exactly one
  live commission; nothing payable without a rule behind it).
- **Surfaces.** Member `/field/earnings` (four money buckets, per-commission
  lines with reversals struck through, the live rate, next release date) +
  `GET /api/mobile/field-ops/earnings` / `api.fieldOps.earnings` (parity
  147). Admin gains **Review queue** (`/field-ops/review`, each flag
  explained in plain words, approve/reject inline) and **Commissions**
  (`/field-ops/commissions` + `[id]`, per-status totals, full history,
  reversal behind `fieldops.commissions.approve` + step-up); the Overview
  adds "waiting on a lead / on an admin / in holding / ready to pay".
  `commissionGenerationEnabled` is now editable in Settings and
  `SHIPPED_ACTIVITIES` admits the two place-onboarding activities, so a
  rule can finally be made live.
- **Verified:** integration `fieldops-sweep` (26: pending at verification
  with the rule frozen, nothing touched before the holding period, the
  approve / hard-reject / owner-changed / soft-flag / spot-check / budget
  branches, a rate rise mid-flight leaving the earned amount at 500, a
  second sweep adding no second row, the programme switch, `fieldops_job_run`,
  the admin flag queue + approve/reject + audit, ledger immutability
  [amount, illegal status move, DELETE, append-only events], reversal of an
  approved and of a paid commission with the offset netting to zero, RLS
  self/lead/stranger + client writes refused, health and reconciliation),
  full suite **35 files / 256 tests** on a stack replayed from scratch;
  core 252 + services 36 unit tests; `turbo typecheck` 11/11; web and admin
  `next build` clean with `/field/earnings`, `/field-ops/review`,
  `/field-ops/commissions` present; parity 147; Biome clean on touched
  files. The sweep has **never run against production data** — the
  programme is still switched off there.
- **Caught in testing:** the first cut of the sweep appended flag strings to
  a `text[]` with `flags || 'literal'`, which Postgres resolves to
  `anyarray || anyarray` and fails as `malformed array literal`. The per-row
  exception handler swallowed it, so every flagged and rejected branch
  silently left rows `verified`. `array_append` throughout is the fix
  (`20260911230537`); the integration suite is what exposed it.
**Phase 4 — manual MoMo payouts (migration `20260912000042_fieldops_payouts`,
applied to production via MCP, advisor-clean, replays from scratch; branch
`feat/field-ops-p4`).**

- **Model.** `fieldops_payout_batch` (`draft → approved → paid`, or
  `cancelled`) with a DB CHECK that `approved_by <> created_by` — the
  second-admin rule is a constraint, not a convention — and only one open
  batch per campaign so two admins can never split the same commissions.
  `fieldops_payout_item` is one member's share, carrying the destination as
  it stood when the batch was built (masked in the snapshot; the full number
  stays on the team-member row). Both tables have immutability guards that
  allow only the lifecycle columns to move, no client writes at all, and no
  batch DELETE even for `service_role`. The Phase 3 `payout_item_id` column
  finally gets its FK.
- **Flow.** `fieldops_build_payout_batch` sums every `approved` commission
  per member and moves them to `in_payout`; anyone without a mobile-money
  number is left out and their money waits for the next batch.
  `fieldops_mark_payout_item` records one transfer — **paid** (reference
  required) pays its commissions and pushes `fieldops_commission_paid` to
  the member; **failed** (reason required) returns them to `approved`
  immediately, so nothing is ever stranded in `in_payout`. The batch closes
  itself once nothing is pending. `fieldops_cancel_payout_batch` unwinds a
  batch that has paid nobody.
- **Surfaces.** Admin › Field Ops › **Payouts**: a preview of the next batch
  (including who is left out and why), build, second-admin approval,
  per-item paid/failed recording, cancel, and a finance CSV behind
  `fieldops.commissions.pay` **plus** `users.view_pii` — the one place a
  full number leaves the console, built in the browser from the action's
  reply rather than served as a URL, and audited. Members get a payout
  form and a payment history on `/field/earnings` (+ the
  `/api/mobile/field-ops/payout-destination` twin; parity 148). A member
  cannot change their number while a payment to the old one is in flight.
  `payoutsEnabled` is now editable, so `UNSHIPPED_SETTINGS` is empty.
- **Books.** `fieldops_payout_reconciliation` and three new
  `fieldops_health()` keys: what the ledger says was paid must equal what
  the payout items say was sent, nothing may sit in `in_payout` without a
  live batch, and nothing may be marked paid without a reference.
- **Bug found and fixed in the Phase 3 ledger:** reversing a commission that
  had **already been paid** was doing two things at once — moving the
  original to `reversed` *and* adding a negative offset — which took the
  money off the member's balance twice. A payment that really happened now
  keeps its `paid` row (that is what the payout item says) and the offset
  alone records the claw-back; only money that had not left yet becomes
  `reversed`. A second reversal of the same commission is refused. Caught
  by the new reconciliation check, before the programme was ever switched
  on.
- **Verified:** integration `fieldops-payouts` (22: destination masking and
  the in-flight lock, cross-campaign refusal, column-level revocation,
  preview + who is left out, grouping, the one-open-batch rule, the
  second-admin rule from both sides, PII gating, paid → commissions paid +
  notification + batch self-close, double-pay refused, failed → money
  straight back, cancel + rebuild, cancel refused after a payment, the
  member's history and own-row-only RLS, client writes refused, the CSV
  gate, and the books balancing after a post-payment reversal), full suite
  **36 files / 278 tests**; `turbo typecheck` 11/11; web and admin builds
  clean with `/field-ops/payouts[/id]` present; parity 148; Biome clean.
**Phase 5 — events and claim assistance (migrations
`20260912003951_fieldops_events_claims` and
`20260912005814_fieldops_notify_never_blocks`, both applied to production via
MCP, advisor-clean, replay from scratch; branch `feat/field-ops-p5`).**

- **Events.** The wizard gets an event branch (`EventOnboardingWizard`:
  organiser → the event → flyer) sharing one extracted
  `OwnerVerificationStep` with the business wizard. `submitEventOnboardingCore`
  creates the event through the ordinary `postEventCore` / `create_event`
  path under the **organiser**, with the onboarding's `client_request_id`, so
  the sweep can prove the team really listed it. The flyer must come from
  the member's own signed Cloudinary folder (new
  `getEventFlyerUploadSignature`), and an event that starts in the past is
  refused outright.
- **Claim assistance.** When the duplicate check finds the business already
  listed, the member can now help its owner claim it rather than withdraw.
  `submitClaimAssistCore` verifies the real owner by OTP and files a
  `place_claim_request` with `claimant_id = owner_user_id` — the member is
  never the claimant, can never claim their own listing, cannot claim one the
  owner already holds, and a second member filing the same claim gets a clean
  409 from the existing partial unique.
- **Real release gates.** The Phase 3 `awaiting_release_policy` parking is
  replaced: `event_started` waits for `starts_at` to pass (and rejects a
  cancelled or moderated event — note `event.status` spells it `canceled`,
  unlike every other status column in the schema); `claim_approved` waits for
  an admin and rejects when the claim is rejected. A row that is not due is
  left alone with no flag and counted as `waiting_on_release`;
  `due_not_swept` only counts gates that have actually opened.
  `fieldops_evaluate_onboarding` now branches per activity — a claim assist
  is not checked for photos, opening hours or a pin of the team's own.
- **Dispute flag.** `fieldops_flag_on_claim` (trigger on
  `place_claim_request`) flags any onboarding whose listing someone else
  later tries to claim. `SHIPPED_ACTIVITIES` now admits all five onboarding
  activities.
- **Bug found and fixed — a notification could undo a payment.**
  `_fieldops_notify` inserted straight into `notification`, whose `user_id`
  has a FK to `auth.users`. A recipient whose account had been deleted made
  that insert throw, and the error propagated out of the sweep's per-row
  work, **rolling back the status transition and the commission approval
  with it** — the row then sat `verified` forever and the member was never
  paid (the same hazard applied to `fieldops_mark_payout_item`). Notices are
  now best-effort: a missing recipient is skipped and any other write failure
  is swallowed with a warning. Caught by the integration suite, where a
  previous run's deleted test user reproduced it exactly.
- **Verified:** integration `fieldops-events-claims` (15), full suite **37
  files / 293 tests** on a stack replayed from scratch, and the same suite
  re-run against an already-dirty database to prove the sweep never errors;
  `turbo typecheck` 11/11; web and admin builds clean; parity 150; Biome
  clean.
**Phase 6 — the content creator (migration `20260912012308_fieldops_content`,
applied to production via MCP, advisor-clean, replays from scratch; branch
`feat/field-ops-p6`).**

- **Model.** `fieldops_content_brief` (what the campaign wants made; readable
  by everyone on the campaign) and `fieldops_content_submission` (platform,
  link, caption, the creator's **self-reported** figures). A trigger refuses
  anyone but the active content creator, a partial unique on `lower(url)`
  refuses the same post twice from anyone, and a CHECK refuses a self-review.
  The Phase 3 `content_submission_id` column finally gets its FK.
- **Same shape as an onboarding.** `fieldops_review_content` snapshots the
  live `content_deliverable` rule, starts a holding period and records a
  **pending** commission; `fieldops_sweep_content` (added to the same
  15-minute cron job) confirms it afterwards. Nothing about a post on
  someone else's platform is checkable from here, so the holding period is
  really a window for a human to retract; a creator who leaves the team
  mid-holding is not paid. Engagement numbers are never used to decide
  anything and are labelled self-reported in all three UIs.
- **Stipends.** `fieldops_run_monthly_stipends` is authorised by an admin
  (`fieldops.commissions.approve` + step-up, audited) and creates `approved`
  commissions for each active lead and creator at the live stipend rules —
  a stipend is payroll, not per-item work. Idempotent per member per month
  (`stipend:<member>:<yyyy-mm>`).
- **Surfaces.** `/field/content` for the creator (briefs, a submit form that
  says plainly that figures are not paid on, their own history) and
  `/field/lead/content` for the lead (write briefs, review the queue).
  Admin › Field Ops › **Content** lists everything across campaigns, can
  decide in the lead's place, and runs a month's stipends. Four new mobile
  twins (parity 154). `SHIPPED_ACTIVITIES` now admits all eight activities,
  so every rule the programme defines can finally be made live.
- **Bug found and fixed:** the submission URL CHECK used
  `url ~ '^https?://.{5,500}$'` — Postgres caps a bounded regex repetition
  at 255, so every insert failed with `invalid repetition count(s)`. The
  length is now its own check.
- **Verified:** integration `fieldops-content` (24), full suite **38 files /
  317 tests**; `turbo typecheck` 11/11; web and admin builds clean with
  `/field/content`, `/field/lead/content` and `/field-ops/content` present;
  parity 154; Biome clean.
**Phase 7 — the figures (migration `20260912014434_fieldops_analytics`,
applied to production via MCP, advisor-clean, replays from scratch; branch
`feat/field-ops-p7`).**

- **Four read-only SQL functions**, all computed live from records the team
  cannot edit: `fieldops_campaign_stats` (members, coverage, the prospect
  funnel, onboardings by status and kind, content, money by status, and cost
  per success — `null` rather than zero while nothing has succeeded),
  `fieldops_member_stats` (per member, including the median hours their work
  waits for a review), `fieldops_territory_stats` (the per-town funnel), and
  `fieldops_daily_series` (every day in the window, **including the empty
  ones**, so a chart cannot draw a straight line through a gap). No rollup
  table: a dozen people produce low thousands of rows per campaign, and a
  live figure cannot go stale.
- **Surfaces.** Admin › Field Ops › Campaigns › **Figures**
  (`/field-ops/campaigns/[id]/analytics`) with the same plain-CSS bars the
  Analytics module already uses — recharts is in `package.json` but unused
  anywhere in admin, so adding a chart library here would have been the
  odd choice — plus a team CSV export. `/field/lead/performance` gives the
  lead the same data for their own campaign (+ the mobile twin; parity 155).
  Counts read "3 of 4" rather than "75%" where the denominator is small.
- **Verified:** integration `fieldops-analytics` (10: coverage counted from
  real assignments rather than a column, the funnel, per-member totals
  including a member who did nothing, the null-vs-zero cost case, every day
  in the window, the lead's scoped copy and its refusal for a non-lead, the
  permission gate, and the CSV), full suite **39 files / 327 tests**;
  `turbo typecheck` 11/11; web and admin builds clean; parity 155; Biome
  clean.
- **Not yet built:** nothing — P8 closed the programme out (below).

### 28.9 Phase 8 — hardening & pilot readiness (2026-09-12)

- **Schema replay proven.** A from-scratch local replay and production have
  identical fingerprints: 175 tables, 175 with RLS, 197 policies, 266
  functions, 1854 columns, matching table/function/column digests. The two
  replay defects §7.6 item 10 records as fixed on 2026-09-08 (a
  `place_promotion` RLS gap in a replay, a stale `get_filtered_events`
  overload) were **re-checked here and do not reproduce** — the fixes hold.
  `supabase db push`
  remains forbidden here (~40 local migrations have no remote ledger row).
- **Sweep load.** 7,000 verified onboardings swept with zero failures —
  ~1,156 rows/s on the cheap rejection path, ~250–360 rows/s through the
  full evaluator (trigram + PostGIS duplicate search per row). The cron's
  200 per tick every 15 minutes has a wide margin.
- **Job timing fixed** (`20260912030106_fieldops_job_timing`): `now()` is
  transaction time, so `fieldops_job_run` recorded every run as 0.000
  seconds — the one number that would reveal a slowing sweep. A
  `before insert or update` trigger now stamps `clock_timestamp()` on the
  table itself (so any later job inherits it) and `fieldops_health()` gained
  `sweep_seconds`. Applied via MCP; no new advisor findings.
- **Whole chain driven in a real browser** against a local stack with a
  pilot-shaped campaign: assignment → GPS check-in → territory → prospect →
  wizard (duplicate search, owner OTP, details, private-bucket evidence,
  Cloudinary cover) → submission → **the listing created under the owner's
  account, not the worker's** → lead review with checklist and signed
  evidence URLs → verify → pending → holding → sweep → approved → member
  saves a payout number → admin builds a batch → a **second** admin
  approves → reference recorded → paid. `fieldops_health()` and
  `run_financial_reconciliation` clean; the commission timeline reads
  `pending → approved → in_payout → paid` with the right actor per step.
  The SMS leg is the one part not exercised for real (Hubtel owns the code;
  the run used the same faked client the integration suite does).
- **Defects the run found and fixed.** (1) A worker typing a number the
  normal Ghanaian way (`024…`) produced `+024…`; the submission was refused
  at the last step, after the uploads, by a message that never said which
  field was wrong. The draft now carries the region's dial code
  (`FieldOpsOnboardingDraft.dialCode`) and the wizard uses the app's shared
  `normalizePhoneNumber`, with the error next to the field. (2) The
  eligibility checklist showed a red ✗ on "Team lead verified" for a
  submission nobody had reviewed yet — `reviewVerified` is now
  `boolean | null`, and a pending **hard** check no longer counts toward a
  pass (it previously could, e.g. an onboarding with no listing at all).
  (3) The commission-generation and payout kill switches — which the
  shutdown plan depends on — were still shown as "not available yet" and
  could not be changed; they are real switches now. (4) The Content tab was
  offered to members who cannot submit. (5) Check-in distances read "0 km"
  for a worker standing on the spot. (6) Several screens still promised
  phases that had shipped.
- **Verified:** full integration suite **39 files / 327 tests**; unit 254
  (core) + 36 (services); `turbo typecheck` 11/11; parity 155; web + admin
  production builds clean; Biome clean on every touched file; no new
  Supabase advisors.

### 28.10 More events with one code (2026-12-05)

For 30 days after an owner enters their consent code, the same member can
add that owner's other **events** without a new code (founder's request: a
busy organizer reached once is hard to reach again). `startFollowUpOnboardingCore`
opens an event onboarding naming `consent_from_onboarding_id` (migration
`20261205120000`; the owner-once-per-campaign unique index leaves these rows
out, a CHECK keeps them events with a verified owner). The owner is texted
the link on submission (`fieldOps/shared/ownerListingText.ts`); the lead's
review gives these rows no rule, so they earn **no commission**. Rule:
`@abonten/core/fieldOps/followUp`. Web: "Add another event for <name>" on
the member's submission page; mobile API `POST /api/mobile/field-ops/onboardings/:id/follow-up`.
Detail: [docs/architecture/field-ops.md](docs/architecture/field-ops.md).

---

*This document reflects only what was directly verified by reading the repository's code, configuration, and git history. Sections marked "Needs Investigation" should be confirmed with the project owner or by deeper runtime/schema inspection before being relied upon.*

---

## 29. Documentation, legal, compliance and security programme (2026-09-12)

A repository-wide documentation system was added on branch
`docs/enterprise-documentation-programme` (see `docs/changelog/README.md`
for the itemised list). Facts, not summaries, live in the documents; this
section only records where things are and the code that changed.

- **Two homes.** Internal documentation is `docs/` (hub `docs/INDEX.md`,
  standard `docs/DOCUMENTATION_STANDARD.md`, registers
  `docs/LEGAL_REVIEW_REQUIRED.md` and `docs/OPERATIONAL_DECISIONS_REQUIRED.md`,
  coverage `docs/documentation-audit-matrix.md` and
  `docs/documentation-coverage-matrix.md`, gated specifications
  `docs/specifications/`). **Public** documents — Terms
  and Conditions, Privacy Policy, Cookie Policy, Security overview, and a
  26-page help centre — are Markdown in `apps/web/src/content/{legal,help}`
  and are rendered statically at `/legal/*` and `/help/*`. They were written
  from verified behaviour (fee model §22, 30-minute hold, refund rules §21/§22,
  the exact cookie set, account-deletion cascade, provider list) and are
  marked **Review required** with no effective date; every legal or policy
  unknown is a row in a register rather than invented text.
- **Code.** `@abonten/core/markdown/parseMarkdown` (dependency-free parser,
  14 unit tests) + `apps/web/src/components/organisms/MarkdownDocument.tsx`;
  `apps/web/src/utils/publicContent.ts` reads the content at build time;
  routes `(pages)/legal/page.tsx`, `legal/[slug]/page.tsx`, `help/page.tsx`,
  `help/[section]/[slug]/page.tsx` (all `force-static`, prerendered);
  `ContactSupportCard.tsx` opens the existing support conversation; `/legal`
  and `/help` added to the proxy public allowlist; redirects `/terms`,
  `/privacy`, `/cookies`. `@abonten/core/brand/socialLinks` is the single
  source for the public origin, legal/help paths and the official X /
  Instagram / TikTok accounts; `SocialLinks.tsx` feeds both footers (the
  Facebook and LinkedIn icons, which had no accounts, were removed); the
  mobile drawer, sign-in screen (previously `abonten.com/terms`, a route that
  never existed) and Settings hub use `apps/mobile/src/lib/legalLinks.ts`
  (in-app browser). Web sign-in gained the consent line
  (`auth.consentNotice`, six locales); Settings gained `nav.help`/`nav.legal`.
- **Validation.** `scripts/check-docs.mjs` (`npm run check:docs`, CI job
  `docs`): required files, metadata block, internal links, backticked code
  paths exist, placeholder/dead links, official social URLs, secret patterns,
  public/internal separation (no repo paths, env names, table names or
  permission keys in public content), terminology; `--external` probes links.
- **Not done / decisions.** No cookie banner, no age gate, no data export,
  no appeals workflow, no support email, retention periods without jobs —
  all recorded as decisions or legal-review items, not built.

---

## 30. Trust & Verification — places and organizers (2026-09-12)

Full design, state machine and storage model: [docs/architecture/trust-and-verification.md](docs/architecture/trust-and-verification.md). Reviewer handbook: [docs/admin/verification.md](docs/admin/verification.md).

**What it is.** A place owner, or an event organizer, asks Abonten to review documents supporting their business and its link to their account. An admin decides. A Verified badge follows. Migration `20260912120000_trust_verification.sql`, applied to production via the Supabase MCP and replayed clean from a wiped volume locally.

**Why.** Before this, `place.verified` was a bare boolean set only as a side effect of `approve_place_claim`. An owner-created place could never be verified; a web claim needed no documents yet produced a badge; and Rewards already paid money on the flag (venue rebate, place-visit credit) with no evidence trail. Organizers had no trust signal at all.

**§30.1 Model.** `verification_case` (typed subject: `place_id` XOR `organizer_user_id`, matching `subject_type`; `subject_id` is a stored generated column over the two; partial unique indexes give one open and one approved case per subject) · `verification_evidence` (metadata; bytes live in the bucket) · `verification_event` (append-only, trigger-enforced) · `verification_program_setting` (one row of switches) · `verification_evidence_type` (categories; a new one is an INSERT, not a code change). Cached flags: `place.verified` / `verified_at` / `verification_case_id`, `user_info.organizer_verified` / `organizer_verified_at` / `organizer_verification_case_id`. Internal reviewer notes go to the existing immutable `admin_note` with `target_type = 'verification_case'` — never to a table a requester can reach.

**§30.2 State machine.** `draft → pending_review → approved | rejected | needs_info`, `needs_info → pending_review | rejected`, any open state → `withdrawn`, `approved → revoked`. **`verification_transition()` is the only thing that moves a case** — `SECURITY DEFINER`, `service_role` only. It locks **subject first, then case** (so it cannot deadlock with `approve_place_claim`, which locks claim → place → case through the trigger), validates `(status, action, actor_kind)`, re-checks ownership and eligibility at submit and approve, requires evidence to submit and a reason to reject / ask / revoke, applies the cached flags and writes the history row. `packages/core/src/verification/stateMachine.ts` mirrors the same table so the UI only ever offers transitions the database will accept.

**§30.3 Claims decoupled.** `approve_place_claim` no longer sets `verified` — it transfers ownership and sets `claimed`. `approve_place_claim_and_verify()` does both in one transaction for a reviewer who judged the claim's documents sufficient (`verification.review` on top of `claims.review`; audited as `claim.approve_and_verify`). Existing verified places were backfilled as `source = 'legacy_claim'` cases.

**§30.4 Evidence storage.** Private bucket `verification-evidence`, 10 MB, images + PDF, **no `storage.objects` policies** (the Field Ops pattern): uploads use a service-issued signed upload URL minted only after the ownership check; reads use 5-minute signed URLs minted only for an admin holding `verification.evidence`. A document URL never reaches the applicant and is never logged. `purge_verification_evidence()` runs nightly at 03:30 (pg_cron): withdraws stale drafts, purges past-retention evidence, removes orphaned objects and clears unused tickets.

**§30.5 Access model.** The four tables carry **no anon/authenticated privileges** and a deny-all policy — not even a requester can read their own case. That is deliberate: the case row carries `reviewed_by` / `revoked_by` and the history carries admin `actor_id`, so an owner-scoped policy would hand a requester the identity of the staff member who judged them. Every read goes through `@abonten/services/verification`, which checks ownership and strips those fields. Mobile therefore uses `/api/mobile/verification/**` rather than reading Supabase directly, unlike place claims.

**§30.6 Permissions.** `verification.view` (queue + metadata) · `verification.evidence` (open documents) · `verification.review` (approve / reject / request info) · `verification.revoke` (in `STEP_UP_PERMISSIONS`). Seeded: operations all four; moderator view + evidence + review; support_admin / analyst / field_ops_manager view.

**§30.7 Automatic behaviour.** Owner change → system revoke + open cases withdrawn. Organizer ban → system revoke. Suspension → badge hidden, case untouched. Name / address / location / category edit on a verified place → `subject_changed` event only (no automatic action, decision V4). Archive or unpublish → verification kept, badge invisible, new requests blocked.

**§30.8 Rollout.** Ships **off**: both switches false, `audience = 'staff'`, plus a `VERIFICATION_KILL_SWITCH` env flag that wins over the table. The programme resolver fails closed. Places already verified keep their badge — the switches gate new requests, not existing badges. Open items: **V1–V6** (operational) and **H1–H4** (legal), both registers.

**§30.9 Verification performed.** 349 unit tests and 358 integration tests pass, the latter including 31 new cases covering client-write denial (42501 on all four tables), the impossibility of any client read, refused RPC execution, storage unreachable from a client session, bucket MIME enforcement, IDOR across all five owner actions, per-permission admin gating, evidence hidden without `verification.evidence`, both revocation triggers, and four races (double start, double approve, approve-after-withdraw, approve-after-archive). Migration replays clean from scratch. Monorepo typecheck, `check:api-parity` (163 routes), `check:docs` and Biome all pass. **Not yet verified:** the mobile screens are SOURCE VERIFIED only — no EAS build or device run (open item M2).

**§30.10 Device pass (2026-09-12, Android emulator, against production).** M2 closed. A local debug dev client was built (`npx expo run:android`) because the installed APK was a pre-verification EAS build serving its own embedded bundle — the deep link never reached Metro, so nothing on the device was running current code. The programme was switched on for `audience = 'staff'` (the only active `admin_user` is the founder, so nothing was exposed publicly) and the whole lifecycle was driven on the device: organizer request started with a type picked → PDF added through the document picker → submitted; place request started → photo added from the gallery → submitted; the admin console (production) showed both in the queue, served the evidence over a 5-minute signed URL (200 `image/jpeg`, real bytes) while the unsigned and public paths both returned 400; "ask for more" with a reason came back to the device word for word as **We need more information** with the CTA changed to **Send again for review**; a second document was added and resubmitted; both cases were approved; the badge and its explanation appeared. **Two gaps were found and fixed in the same pass** — the mobile Verified pill was a plain `View` with no way to learn what the badge means (web has `VerifiedBadgePopover`), and there was **no organizer badge on mobile at all**, so organizer verification produced nothing a mobile user could see. New `apps/mobile/src/components/verification/VerifiedPill.tsx` renders both badges and opens `BADGE_EXPLANATION` on tap, wired into the place hero, the event organizer card (`useEventDetail` now selects `organizer_verified, status_id`) and the profile header (`usePublicProfile` reads those two columns from `user_info`, since `user_profile_details` predates them). **Still not carried over from web:** the per-place and organizer-nav status chips (`VERIFICATION_CHIP_LABEL` is unused on mobile outside the verification screen) and a mobile place-setup checklist; both are cosmetic and need an API call per subject.

---

## 31. Discovery — unified search, `@organizer` search and opt-in recommendation notices (2026-09-13)

Design and ranking: [docs/architecture/discovery-search-and-recommendations.md](docs/architecture/discovery-search-and-recommendations.md). Operator handbook: [docs/admin/discovery.md](docs/admin/discovery.md). Measurements: [docs/architecture/perf/discovery-2026-09.md](docs/architecture/perf/discovery-2026-09.md). Branch `feat/discovery-search-and-recommendations`.

**What it is.** One ranked search across events, places and organizers with an `@handle` mode; a private "Notify me" on organizers and places (no follower counts); explicit opt-in prompts after a ticket, an RSVP, a favorite, a review or a second check-in; capped recommendation digests (push + in-app only, never email); a For you list; Settings › Notifications on web and mobile; Admin › Discovery. **Ships switched off**: `discovery_program_setting.search_v2_enabled = false`, `recommendations_enabled = false`, `recommendations_shadow_mode = true`, `prompts_enabled = false`, audiences `staff`, plus `SEARCH_V2_KILL_SWITCH` / `RECOMMENDATIONS_KILL_SWITCH` web env flags. Resolver: `packages/services/src/search/discoveryProgram.ts` (fails closed, 15 s cache).

**§31.1 Database** (ten migrations `20260913090000`–`20260913090900`, applied to production via the Supabase MCP; function bodies hash-identical to the local replay). Generated `search_tsv` (`simple` config) on `event`, `place`, `user_info` with partial GIN indexes matching the visibility rule, trigram indexes, a `lower(username)` prefix index. `_search_*_pool` candidate functions (precise match first, trigram fallback only under five hits, ORs as UNIONs so each branch uses its index) feed `search_events` / `search_places` / `search_organizers` / `search_suggest` (anon-executable `SECURITY DEFINER`, public columns only, keyset paging on score with pinned `as_of`). `search_query_log` (no user/device/IP; 90-day purge). `notification_subscription`, `notification_prompt_state` (owner SELECT only), new `notification_preference` columns (`recommendations_push`, `organizer_alerts_push`, `place_updates_push`, `social_push`, `paused_until`; `*_email` columns exist, unused). `event/place.published_at` + trigger; `recommendation`, `recommendation_digest`, `recommendation_digest_skip` (service-role only); `recommendations_generate`, `recommendations_build_digest`, `recommendation_dismiss`, `recommendations_for_user`, `recommendations_purge`, `admin_search_insights`, `admin_recommendation_metrics`. `notification_delivery.source` gains `recommendations` (never urgent); `notification_delivery_claim` skips them as `channel_off` / `opted_out` at send time. Crons: `search-log-purge` 03:35, `recommendations-generate` */15, `recommendations-digest` */10 (acts in the 18:00 Accra hour, resumes where the last run stopped), `recommendations-purge` 03:40. Permissions `discovery.view` (operations, analyst), `discovery.configure` (operations, step-up).

**§31.2 Code.** Services: `packages/services/src/search/{searchCore,discoveryProgram}.ts`, `packages/services/src/notifications/{preferencesCore,subscriptionCore,promptCore,recommendationsCore}.ts`, `packages/services/src/admin/discovery/discoveryAdminCore.ts`; `createNotificationCore` respects `social_push` for messages, reviews, replies and booking updates (`packages/core/src/notifications/categories.ts`). Core: `packages/core/src/search/parseSearchQuery.ts`. Validation: `packages/validation/src/discoverySchemas.ts`. Web: Server Actions in `apps/web/src/actions/discovery/`, `/search` (unified when on, redirects to the old slug search when off), `/for-you`, `/settings/notifications`, `apps/web/src/discovery/**`. Mobile API: `/api/mobile/search`, `search/click`, `discovery/program`, `notifications/{preferences,subscriptions,subscriptions/status,subscriptions/[id],prompt,prompt/shown,prompt/respond}`, `recommendations{,/dismiss,/opened}` (api-client namespaces `search`, `discovery`, `alerts`, `recommendations`). Mobile: `UnifiedSearch` (type-ahead and submitted searches both use the API since 2026-09-15, §31.6), alerts components, `/(app)/settings/notifications`, `/(app)/for-you`, push taps mark the notice read. Admin: `apps/admin/src/app/(console)/discovery/`.

**§31.3 Pre-existing bugs fixed on the way.** Production cron `refresh_search` failed every 15 minutes (the `event_search` matview never existed; five docs described it). `get_event_suggestions` / `get_place_suggestions` returned hidden, removed and archived rows. `/search` multiplied distance by 1,000 and dropped free events whenever the price filter was at "Any". `address->>'name'` never matched (the key is `full_address`). A duplicate `place_visit` index (advisor). The digest job as first written would have starved everyone after the first 5,000 people.

**§31.4 Verification performed.** Unit: core 305, services 67. Integration: 42 files / 384 tests on the replayed local stack, including 26 Discovery cases (ranking, new-vs-popular, visibility, `@handle` incl. display-name word starts, hostile input, paging, logging without identifiers, programme switches, prompt rules, subscriptions, generate/suppress/digest/caps/shadow/opt-out at send time/batched digests/dismissal pause, social push gate). Monorepo typecheck, `check:api-parity` (176 routes), `check:docs`, scoped Biome, `next build` for web and admin (no warnings). Performance harness `scripts/perf/` on 100k events / 20k places / 50k accounts: result pages p95 ≤ 31 ms, suggestions p95 ≤ 56 ms except a misspelling of a very common word at 68 ms; generate 132,844 picks in 4.4 s; digest for 10,000 people 11.2 s. **End-to-end**: web and admin driven in a real browser against a local stack (search, `@` mode, organizer bell, RSVP prompt, place prompt and "Not now", preference centre, pause/resume, engine run → bell → For you → dismiss, admin overview, settings save with step-up and audit, step-up required); Android emulator against the same stack (type-ahead, results tabs, `@` search, email-code sign-in, preference centre toggles and Stop, organizer bell, inbox → For you, free RSVP → prompt → accept). E2E found and fixed: every web search returning 400 (null filter list) shown as "No results"; RSVP and favorite prompts never appearing (mutation callbacks read the optimistic state); alerts hidden after sign-in (programme cache not keyed by user, web and mobile); an admin hydration error; a misleading "Not interested" rate. **Not verified**: the paid-ticket prompt (needs a real Paystack payment), iOS, real push delivery of a recommendation digest to a device, production latency.

**§31.6 Limitation fixes (2026-09-15).** Four migrations `20260915100000`–`20260915100300`. (1) **Place services searchable**: generated `place_service.search_tsv` + GIN; `_search_place_pool` gains a services branch (ranked below name and category matches) — result pages and type-ahead both use it. (2) **Type-ahead rate-limited and logged**: mobile type-ahead now goes through `GET /api/mobile/search/suggest` (180/min, programme switches) instead of the anon RPC (the earlier hybrid decision reversed by the owner); both platforms log `surface = 'suggest'` rows and attribute the opened suggestion; `admin_search_insights` adds a separate `suggestions` block; Admin › Discovery shows three type-ahead tiles. Pre-change app builds still call the RPC until they update. (3) **Expo push receipts**: `push_receipt` holds accepted tickets; `run_notification_delivery` wakes `/api/notifications/deliver` when one is due; `pushReceiptsCore` prunes `DeviceNotRegistered` tokens and logs provider errors. (4) **Web push**: `web_push_subscription` (push-service host allowlist, ≤10 per person), `webPushCore` + `web-push` dependency, `apps/web/public/push-sw.js`, `useWebPush` + Settings › Notifications › Browser notifications, `/notifications/open` click landing (marks read, same-site redirect), sign-out releases the browser, account deletion removes subscriptions; needs `WEB_PUSH_VAPID_PUBLIC_KEY` / `WEB_PUSH_VAPID_PRIVATE_KEY` / `WEB_PUSH_SUBJECT`. (5) **Recommendation email, locked off (legal G1)**: `discovery_program_setting.recommendations_email_enabled` (false), `notification_consent_event`, per-channel reason switches, email queued beside the push by `recommendations_build_digest`, channel-aware claim, two-channel outcome trigger, `recommendation_digest_email_items()`, `RecommendationDigestEmailTemplate` + `sendRecommendationDigestEmail`, `/unsubscribe/recommendations` + one-click `topic=recommendations`, opt-in switch on web and mobile shown only when allowed, admin toggle that requires `confirmLegalG1`, `RECOMMENDATION_EMAIL_KILL_SWITCH`. Verified: integration suite 53 files (new `discovery-limitations` file, 12 cases), perf harness with 100,000 services. Not verified: real browser push services, a real recommendation email through Resend, the mobile type-ahead route on a device (needs an EAS build).

**§31.5 Open.** Rollout is the founder's call (N1); caps, prompt frequency and retention are working defaults (N2–N4); legal **G3** (promotional push consent, keeping the opt-in record) before shadow mode is turned off for anyone outside staff. Mobile changes reach devices only with a new EAS build or update.

## 32. Abonten Weekly — editorial weekly editions of events and places (2026-09-13)

Design: [docs/architecture/weekly-highlights.md](docs/architecture/weekly-highlights.md). Operator handbook: [docs/admin/weekly.md](docs/admin/weekly.md). Branch `feat/weekly-highlights`.

**What it is.** A weekly edition of events and places worth discovering, for Ghana and later for regional areas, curated by staff in Admin › Abonten Weekly and shown at `/weekly`, in an Explore teaser and in the app. Editions reference live listings; nothing is copied. **Ships switched off**: `weekly_program_setting.enabled = false`, audience `staff`, plus the `WEEKLY_KILL_SWITCH` web env flag. Resolver: `packages/services/src/weekly/weeklyProgram.ts` (fails closed, 15 s cache).

**§32.1 Database** (migration `20260913120000_weekly_core.sql`, applied to production via the Supabase MCP as `20260913135624 weekly_core`; all 16 function bodies hash-identical to the local replay; security advisors show only the expected "RLS enabled, no policy" notices for the five new tables). Tables `weekly_program_setting`, `weekly_scope` (Ghana seeded; one national scope per country; reserved slugs), `weekly_edition` (`unique (scope_id, week_start)`, Monday check, `version`), `weekly_section` and `weekly_item` (deferred unique positions). Functions (all `SECURITY DEFINER`, `search_path = ''`, service role only): `weekly_subject_validity`, `weekly_edition_document` (two set-based reads, public form strips internal fields), `weekly_edition_view` (exact week, or this scope → Ghana → last week's scope → last week's Ghana, with flags), `weekly_resolve_scope`, `weekly_claim_edit`, `weekly_edition_create` (with copy), `weekly_sections_reorder`, `weekly_items_reorder`, `weekly_item_move`, `weekly_edition_validation`, `weekly_edition_transition` (writes `admin_audit_log`), `weekly_publish_due` (opens an `incident`, component `weekly`, on failure), `weekly_housekeeping`, `weekly_health`. Crons `weekly-publish-due` */5 and `weekly-housekeeping` 02:45. Permissions `weekly.view`, `weekly.edit`, `weekly.publish`, `weekly.configure` (last two step-up).

**§32.2 Code.** Shared: `packages/types/src/weeklyType.ts`, `packages/core/src/weekly/` (week maths, section kinds, icons, editorial text sanitising, copy), `packages/validation/src/weeklySchemas.ts`. Services: `packages/services/src/weekly/` (programme, document mapping, edition and teaser reads, signed 30-minute preview tokens) and `packages/services/src/admin/weekly/` (editions, sections, listings, lifecycle, listing picker, preview link, settings, areas). Admin: `apps/admin/src/app/(console)/weekly/` and Server Actions in `apps/admin/src/server/actions.ts`; health probe in `runHealthChecksCore.ts`. Web: routes in `apps/web/src/app/(pages)/weekly/`, components in `apps/web/src/weekly/`, actions in `apps/web/src/actions/weekly/`, Explore teaser, sidebar link, `/weekly` on the middleware public allowlist, mobile API `/api/mobile/weekly`, `weekly/teaser`, `weekly/program` (api-client namespace `weekly`). Mobile: `app/(app)/weekly/`, `src/components/weekly/`, `src/features/weekly/useWeekly.ts`, Explore teaser, drawer row, deep links in `app/+native-intent.ts` and the `/weekly` App Link prefix in `app.json`.

**§32.3 Verification performed.** Unit: core 334, services 77. Integration: 44 files / 416 tests on the replayed local stack, including 32 Abonten Weekly cases (client access refused, programme and audience gates, fallback order, validity drops, public field allow-list, lifecycle, concurrency conflicts, reorders that do not burn a version, scheduler and incidents, housekeeping). Monorepo typecheck, `check:api-parity` (179 routes), `check:docs`, scoped Biome, `next build` for web and admin. **End-to-end** against a local stack: admin in a real browser (create, editorial note, picker by name, link and code, headline, reorder, conflict with reload, preview link and a tampered link refused, publish, settings with step-up, audit rows); web (staff client path, non-staff fallback, anonymous HTML carrying no edition and `noindex`, audience Everyone server-rendered with canonical and Open Graph tags, cache MISS then HIT, 404 for unknown areas and weeks, Explore teaser, 390 px layout, a cancelled event leaving a published edition, mobile API status codes and cache headers); Android emulator (teaser, edition screen, place navigation, unknown-area deep link, drawer row). **Not verified**: iOS; the `/weekly` Android App Link (needs a native build); production pages (the programme is off).

**§32.4 Deliberate limits.** Editions are manual: no suggestions, personalisation, weekly notice or engagement analytics yet (designed in the architecture doc §11). No archive pages. English copy only. Admin reordering uses buttons, not drag and drop.

**§32.5 Open.** Rollout and areas are the founder's call (K1, K2); warning thresholds and retention are working defaults (K3, K4). Mobile changes reach devices only with a new EAS build or update. Noticed on the way and not changed: `/events/[eventCode]` and `/places/[slug]` set `revalidate = 60` without `generateStaticParams`, so Next.js renders them on every request.

## 33. Holistic platform audit — hardening pass (2026-09-13)

Report: [docs/audit/03-holistic-audit-2026-09-13.md](docs/audit/03-holistic-audit-2026-09-13.md). Branch `feat/holistic-audit-hardening`. Four migrations, all applied to production via the Supabase MCP the same day and replayed by the integration suite.

**§33.1 Account deletion preserves the financial record** (`20260913200100`). The live foreign keys cascade from `auth.users → user_info` into `transaction`, `ticket`, `payment_attempt`, `organizer_ledger_entry`, `payout`, `payout_account`, `platform_fee_entry` (via `transaction`) and `event` (with every attendee's ticket). The old `deleteAccountCore` hard-deleted the Auth user, so one "Delete account" tap erased all of that. Now: `account_deletion_blockers()` refuses (409) while the person has upcoming events with attendees, a payout in `processing`, unpaid earnings or admin roles; `credit_close_account()`; `anonymize_deleted_account()` (profile → "Deleted user" / `deleted_<id>`, status 4, personal rows deleted, cards and payout accounts scrubbed to shells because attempts/payouts reference them, places unclaimed, empty upcoming events cancelled, other events archived, verification cases withdrawn/revoked, pending claims removed with their documents queued for purge); then `auth.admin.deleteUser(id, shouldSoftDelete = true)` — sessions, identities, email and phone go, the row stays, nothing cascades. `user_status` 4 = Deleted; proxy, `getMobileAuth` and the admin Users module treat it. Web now signs out and leaves the page after a successful deletion.

**§33.2 Storage purge queue** (`20260913200000`). `purge-reviewed-claim-documents` and `purge-verification-evidence` deleted from `storage.objects` directly; Supabase's `storage.protect_delete()` refuses that (`cron.job_run_details` showed both failing on every run since they were scheduled), and even before the guard it never removed the underlying files. Retention SQL now enqueues `(bucket, path)` into `storage_purge_queue`; the `storage-purge-dispatch` cron (*/10) pokes `POST /api/maintenance/storage-purge` (token in `storage_purge_config`, same pattern as notification delivery), and `@abonten/services/platform/storagePurgeCore` deletes through the Storage API with claim/finish semantics (8 attempts → `failed`). Account deletion uses the same queue.

**§33.3 Refund request race** (`20260913200200`). `issueRefundCore` asked Paystack for the (partial) refund before `record_refund_hold` moved the transaction to `refund_pending`, so two concurrent callers could both pass the status check and both request a refund — and Paystack accepts several partial refunds up to the charge. `claim_transaction_refund()` (service role, CAS on the new `refund_claimed_at` column; released on failure, expires after 2 minutes; migration `20260913200300`) now gates the Paystack call; `cancelUserTicketCore` flips the ticket with a CAS so a double tap cannot release a seat twice.

**§33.4 Day-before event reminders** (`20260913200200`). `event_reminders_enqueue()` (hourly at :07) writes `event_reminder` notices for active ticket holders of a session 23–25 h away, once per person per session (`event_reminder_sent`), skipping accounts that are not active and people with their own app reminder (`event_reminder`); the app-push trigger now includes the type, so it also goes out through the delivery queue (non-urgent: waits out the night). Mobile routes it to the ticket (`data.kind = 'ticket'`).

**§33.5 Web hardening and SEO.** `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS on web and admin (no CSP yet — Paystack inline + Maps need an allow-list). `/robots.txt` (keeps crawlers out of everything signed-in), `/sitemap.xml` (published events ending within 30 days, published places, static pages; hourly), schema.org `Event` / `LocalBusiness` JSON-LD on the listing pages, `metadataBase`. Superseded in part by §68 (2026-10-25): structured data moved to `@abonten/core/seo`, lower-case canonical event addresses, city pages and host profiles in the sitemap. Both metadata routes and `/api/maintenance` are excluded from the session proxy.

**§33.6 Verification.** Unit: services 83 / core 339. Integration: three new suites (account deletion, refund claim + reminders, storage purge; 14 tests) and the full suite on the replayed stack (47 files, 430 tests, all passing). Typecheck for services, web and admin; scoped Biome; `check:docs`; `check:api-parity` (179 routes); `next build` for web. Production: migrations applied, cron jobs present, the two purge functions run clean by hand. **Not verified**: a real deletion in production, the storage purge route end to end against a real bucket object (unit-level with a stubbed Storage call only), the reminder push on a device, iOS anything.

**§33.7 Deferred (in the report).** Content-Security-Policy; Postgres minor upgrade and leaked-password protection (dashboard actions); Cloudinary purge for deleted accounts; product analytics; web push; supply-side growth work; unindexed FK indexes.

## 34. Spotlight & Stories — short video, 24-hour Stories, follows and promoted Spotlights (2026-09-16)

Design: [docs/architecture/spotlight-and-stories.md](docs/architecture/spotlight-and-stories.md). Operator handbook: [docs/admin/spotlight.md](docs/admin/spotlight.md). Pre-implementation audit: [docs/audit/spotlight-stories-pre-implementation-report.md](docs/audit/spotlight-stories-pre-implementation-report.md). Branch `feat/spotlight-stories-platform`.

**What it is.** Spotlight: a ranked feed of short vertical videos and photos (For you, Following, Nearby, Happening soon, Trending) posted by organizers, place owners and staff, each able to link an event or place. Stories: posts that expire after `story_ttl_hours` (24), shown as a row at the top of Messages. Follow: a public follow of an organizer or place (separate from the private alert bell). Promoted Spotlights: fixed-price plans, paid in cash through Paystack, reviewed before they run, labelled "Sponsored". **Ships switched off**: `content_program_setting` Spotlight, Stories and promotions false, audiences `staff`, plus `SPOTLIGHT_KILL_SWITCH` / `STORIES_KILL_SWITCH`. Resolver `packages/services/src/content/contentProgram.ts` (fails closed, 15 s cache).

**§34.1 Database** (migrations `20260916120000_content_platform_core`, `…120100_feed_and_engagement`, `…120200_campaigns`, `…120300_function_grants`, `…120400_moderation_targets`, `…120500_content_campaign_resume_guard`; all applied to production via the Supabase MCP; advisors show only the intentionally public `follow_counts` and the usual RLS-no-policy notices). One `content_post` table for both kinds with `content_media`; engagement, telemetry and rollup tables; campaign tables with an append-only ledger. No client write grants anywhere; RLS lets clients read live posts and their own rows. Key functions (service role only, `SECURITY DEFINER`, `search_path = ''`): `content_post_is_public`, `content_publisher_eligible`, `content_post_publish`, `content_post_documents`, `content_feed`, `content_sponsored_candidates`, `content_story_tray`, `content_view_ingest`, `content_click_ingest`, `content_rollup_stats`, `content_trending_refresh`, `search_spotlight`, `content_housekeeping`, `content_campaign_transition`, `content_campaign_activate_from_checkout`, `content_campaign_accrue`, `content_campaign_refundable_minor`, `content_campaign_record_refund`, `content_campaign_tick`, `content_attribute_conversions`, `content_campaign_reconcile`, `content_admin_overview`, `content_post_insights`. `report` and `moderation_action` accept `spotlight`, `story`, `content_comment`; `payment_attempt.content_campaign_checkout_id` is the fifth payment target. Seven cron jobs (see `docs/operations/scheduled-jobs.md`). Permissions `spotlight.view`, `spotlight.campaigns.review` (step-up), `spotlight.configure` (step-up).

**§34.2 Code.** Shared: `packages/types/src/contentType.ts`, `packages/core/src/content/` (copy, reactions, story expiry, hashtags, sponsored merge, campaign state machine and money, view tracking, limits, links), `packages/validation/src/contentSchemas.ts`. Services: `packages/services/src/content/` (programme, media via the Cloudinary Admin API, posts, feed, stories, engagement, notifications, telemetry, follows, attachable events, campaigns and the `activateContentCampaign` fulfilment step) and `packages/services/src/admin/content/`. Web: Server Actions `apps/web/src/actions/content/`, `/api/mobile/content/**` and `/api/mobile/checkout/spotlight-promotion-attempt`, UI `apps/web/src/spotlight/`, routes `/spotlight`, `/spotlight/[postId]`, `/stories/[postId]` (public in the session middleware), `/manage/spotlight/**`, `/user/[username]/spotlight`, checkout type `spotlight-promotion`, Stories row in `ConversationList`, Follow on profiles and places, nav links gated by the programme. Admin: `apps/admin/src/app/(console)/spotlight/` (overview, posts, post detail, comments, promotions, promotion detail with review and refund, settings). Mobile: `app/(app)/spotlight/` (feed with one shared player, post, composer, manage, post insights, promote, campaign), `app/(app)/story/[id].tsx`, `src/components/content/`, `src/features/content/`, Stories row in the Messages tab, drawer rows, Follow and Spotlight strip on profiles and places, `PromotionPaymentSection kind="spotlight"`, deep links (`+native-intent.ts`, `app.json` App Links, web `apple-app-site-association`), notification routing for kinds `spotlight`, `story`, `follow`, `content_campaign`.

**§34.3 Verification performed.** New integration suite `content-platform.integration.test.ts` (16 tests). Full integration regression on the replayed stack: 53 files, 483 tests passing. Unit: core 434, services 115. Typecheck: services, web, admin, mobile. `check:api-parity` (214 routes), `check:docs`, scoped Biome. The suite found and fixed: the feed sent `undefined` RPC arguments (no feed could load); `moderation_action` refused the new targets and also `message` / `conversation` (staff moderation of messages had been failing in production); an advertiser could resume a staff-paused promotion, or resume on a hidden post. A browser run of web and admin against the local stack (feed, Stories, comments, creator hub, promote, checkout, cancel, admin review and approval) found and fixed four more: the campaign checkout embed was ambiguous; **promotion checkout cancel failed for event, place and Spotlight promotions** (client update rights were removed by the 2026-09-10 lockdown — `cancelPromotionCheckout` now writes with the service role after the owner check); the Story ring refreshed before the last view was sent; the feed pane overflowed. **Not verified**: the mobile app on a device; real Cloudinary uploads and renditions; a sponsored slot on screen (rules unit-tested); a real Paystack promotion payment and refund; iOS; Android App Links for the new paths (need a native build).

**§34.4 Deliberate limits.** No hashtag pages, audio library, duets, live streaming, creator payouts, auction pricing, interest targeting or automated classification. Comments one level deep. Unused promotion budget (cancelled or under-delivered) is refunded by staff, not automatically (decision S3).

**§34.5 Pre-merge audit and the reach-based promotion model (2026-09-16).** Promotions are now sold by budget: `content_promotion_pricing` (versioned, admin-editable, audited) prices a budget into an impression goal at a cost per 1,000 sponsored impressions; `@abonten/core/content/promotionEstimate` turns it plus `content_audience_snapshot` (nightly measured audience, `content-audience-refresh`) into an **estimated** reach range and refuses budgets the audience cannot take; the campaign snapshots its price. Spend is recognised per valid, de-duplicated delivered sponsored impression (never beyond paid; all of it once the goal is delivered); campaigns stop at goal delivered or run end (`end_reason`), and `content_campaign_metrics` keeps reach, impressions, meaningful views, completions, taps, follows and conversions apart. Sponsored delivery has its own switch (`sponsored_delivery_enabled`) and kill switch (`SPOTLIGHT_PROMOTIONS_KILL_SWITCH`), pacing, least-delivered-first rotation, no repeats within a session, never the advertiser's own post or a restricted publisher; For you / Trending send a rough location only when already allowed. Migrations `20260916130000_content_promotion_reach_model`, `…131000_cloudinary_cleanup_queue_lockdown`, `…132000_content_event_state_in_documents`. The audit also fixed: any signed-in user could insert into (and so have the drain destroy) `draft_asset_cleanup_queue`, which is now server-only and drained by the storage-purge route with a daily sweep for never-registered uploads; video length was never read from Cloudinary (limits unenforced); refused uploads stayed on Cloudinary; content upload signatures went to anyone signed in; cancelling an unpaid promotion left its checkout payable; comments ignored the programme and blocks; signed-out shares were unlimited per address; the CTA ignored sold-out and hidden events; and on mobile the status bar, poster letterbox, per-card follow requests, upload progress over 100 %, a zero-length trim bar, a missing pay-later path and plurals; on web the keyboard paging scrolled the window. Verified with real Cloudinary uploads, Paystack test-mode payments, webhooks and a refund, the Android emulator, and browser runs of web and admin (details in `docs/architecture/spotlight-and-stories.md` §13).

**§34.6 Pre-merge follow-up (2026-09-17).** Spotlight / Story uploads are filed under `content_media/<environment>/<user id>` (`VERCEL_ENV`: production, preview or development), and the daily sweep for never-registered uploads lists only its own environment's folder — the Cloudinary account is shared, so the sweep could otherwise have destroyed another environment's uploads. `run_storage_purge_dispatch` calls the maintenance route for the sweep at most once every 20 hours (it had been calling every 10 minutes until the new route recorded a sweep; migration `20260917090000`). The reach estimate uses one audience share per selectable radius (`content_promotion_pricing.location_audience_share_by_radius`, replacing `location_audience_share_bps`; migration `20260917090100`). The promotions lists show people reached; the mobile feed's tab row fades at its edges and keeps the chosen tab in view; `abonten://spotlight/campaign|post|promote/<id>` and `…/manage` deep links open their screens; the white status bar over media screens uses the native-stack option on Android and `expo-status-bar` on iOS (`MediaStatusBar`). `scripts/perf/promotion-delivery-simulation.sql` simulates a week of delivery; results in `docs/architecture/perf/promotion-delivery-2026-09.md`.

**§34.7 Mobile interaction pass (2026-09-17, branch `feat/mobile-spotlight-stories-ux`).** Spotlight is a **bottom tab** (`app/(app)/(tabs)/spotlight.tsx`, dark tab bar) in the slot Tickets had; the tab is hidden while the programme is off for the person. Tickets is a pushed screen `app/(app)/tickets.tsx` (Account › My Tickets, the menu, payment success via `dismissAll` + push, "Event cancelled" notices); the menu no longer lists Spotlight. The feed shows a page's video only after the shared player has loaded that page's source (`loadedPostId`) and keeps the poster on top until the first frame — the old code mounted the view on the previous source, which flashed the last Spotlight on every swipe. Spotlight card: avatar and name open the profile, inline Follow beside the name (optimistic, rolled back on failure), one action rail (like, comment, share, save with count, Insights on your own post, More), full-width event/place CTA (`contentDestinationCta` — no "View profile" button), redesigned More sheet (tiles, creator tools, Report/Delete apart). Comments open **in place**: the video shrinks to the top (a transform; TextureView on Android so the video follows it) and a panel rises under it; the composer rides the keyboard (`useKeyboardLift`, Reanimated keyboard). Hardware volume: local native module `apps/mobile/modules/volume-observer` (Android `VOLUME_CHANGED_ACTION` and media volume keys while observed; iOS KVO on output volume) — volume up unmutes, volume to zero mutes; needs a native build. Stories: the viewer is a screen (`story/play?queue=…&start=`, and `story/[id]`), not a Modal; a reply bar and reaction row send **private messages** via `POST /api/mobile/content/stories/reply` → `sendStoryReplyCore` → `send_story_reply` (migration `20260917120000`, applied to production): place Stories reuse the place conversation, organizer Stories use one `direct` conversation per pair (the first writer of that type), the message carries `system_data.story_reply` (post, kind, thumbnail snapshot, expiry) shown above the bubble by `StoryReplyContext`; a reaction is also recorded as the Story reaction. Story comments are no longer offered on mobile. Rings are 62 px and the Stories row leads the inbox under the search field. Profile: the first tab is an Events ⌄ / Places selector, then **Spotlights** (Published / Saved / Drafts on your own profile, the published grid on anyone else's — `@abonten/core/content/profileContent`); the profile-header Spotlight strip is gone. The Insights screen adds watch time, average watch, completion rate, profile visits and a Promote / promotion-status card. Shared: `Sheet` animates its keyboard lift; chat bubbles that arrive while a thread is open rise in. Tests: core `storyReply.test.ts`, `profileContent.test.ts`; integration `story-replies.integration.test.ts`.

**§34.5 Open.** Rollout, prices, cancellation refunds and limits are decisions S1–S4; legal F5 (user content) and G4 (promoted content) before opening to Everyone or switching promotions on. Mobile changes reach devices only with a new EAS build or update.

## 35. Holistic production-readiness audit — hardening pass (2026-09-18)

Report: [docs/audit/04-holistic-audit-2026-09-18.md](docs/audit/04-holistic-audit-2026-09-18.md). Branch `audit/holistic-hardening-2026-09-18`. One migration, applied to production via the Supabase MCP and replayed by the integration suite.

**§35.1 Paystack webhook acknowledgement.** `POST /api/paystack/webhook` answered 200 for every `charge.success` once the signature was valid, on the reasoning that `finalizePaystackPayment`'s lock made retries safe. Retries being safe is not the same as retries happening: a transient failure inside finalize (Paystack's verify endpoint timing out, a database error between the lock and ticket issuance) left the attempt in a retryable state and told Paystack the delivery was done, so nothing ever retried it — the customer had paid, no ticket existed, and the only recovery was the person tapping "Check again". `@abonten/services/payments/webhookAck.ts` now decides the status from the finalize outcome: **200** for `succeeded` / `failed` / `not_found` (settled), **503** for `pending` / `fulfillment_failed` / `already_processing` (Paystack redelivers with back-off; every redelivery is one idempotent finalize call). The refund and transfer branches answer 503 on a database error for the same reason; a reference no attempt owns still gets 200. Unit-tested.

**§35.2 One keyboard architecture on mobile.** React Native's `KeyboardAvoidingView` is no longer used anywhere in `apps/mobile`. `@abonten/ui-native` owns the keyboard signal: `useKeyboardLift()` (Reanimated `useAnimatedKeyboard`, moved here from `apps/mobile/src/lib`; no `is*TranslucentAndroid` flags — they are ignored under react-native-edge-to-edge and logged a warning) and `<KeyboardInsetView>` (an `Animated.View` whose `paddingBottom` is the keyboard's overlap frame by frame on the UI thread, minus the view's own measured distance from the window's bottom edge — the same accounting `KeyboardAvoidingView` did, without its one-beat-late `keyboardDidShow` jump on Android). Consumers: the chat thread (`messages/[conversationId].tsx` — no more `useKeyboardVisible` → `scrollToBottom`; an inverted list at offset 0 stays on the newest message when its viewport shrinks), the Android branch of `KeyboardAwareScrollView`, `BottomBar` (its safe-area inset now collapses continuously from the same value instead of snapping when the keyboard lands), `Sheet`, the Spotlight comments panel and the Story reply bar. `EmojiPickerSheet` is now the app's `<Sheet>` (was an RN `Modal` + `KeyboardAvoidingView` + a 120 ms focus timer). Emulator-verified: sign-in form, chat composer (single and three-line draft, send), emoji picker (lift, rejection state, back-twice dismissal) and the Edit-message sheet (footer + input, previously unverified). iOS unverified.

**§35.3 Database.** `20260918100000_audit_fk_indexes_and_constraint_dedupe.sql`: 14 covering indexes for foreign keys the app actually looks up by (content engagement `user_id`s, `content_not_interested.post_id`, `content_campaign.checkout_id`, `content_post.cover_media_id`, `event_reminder_sent.event_id`, `verification_case.place_id` / `organizer_user_id`, the three `credit_reservation` journal columns, `story.user_id`, `wallet.user_id`). The advisor's unindexed-FK list went from 36 to 17; the remainder are `*_by` admin audit columns and were left alone on purpose. The duplicated CHECK constraints on `ticket_type` and `promo_code` (two identical rules under different names) were reduced to one each.

**§35.4 Documentation drift corrected.** §7.2, §7.6 #4–#5, §16 13b and §17 said `ticket.ticket_code` had no uniqueness guarantee and `ticket_type` / `promo_code` no range checks; all three have existed since `20260904131325_phase2_ticketing_constraints.sql` (confirmed live). `docs/mobile/guide/ios-vs-android.md` keyboard row rewritten.

**§35.5 Verification.** `npm run typecheck` (11/11), services unit (118 → 121 with the new `webhookAck` test), core unit (463), the full integration suite on the replayed local stack (56 files), scoped Biome, `check:api-parity` (216 routes), `check:docs`, `npm run build` (see the report for the exact result), Android emulator session on the production API as the founder's account (test message sent and deleted afterwards). **Not verified**: iOS, a live Paystack redelivery against the 503 (the mapping is unit-tested; Paystack's retry schedule is theirs).

**§35.6 Deferred, with reasons.** `multiple_permissive_policies` on `content_comment` / `content_media` / `content_post` SELECT (a policy merge — needs a deliberate decision, no measurable cost at current volume); Postgres minor upgrade and leaked-password protection (Supabase dashboard, founder); the nine Expo patch-version bumps `expo-doctor` reports (`npx expo install --fix`) belong with the next native build, not with a dev client that predates them; the `disableHierarchicalLookup` and `app.json`-alongside-`app.config.js` warnings from `expo-doctor` are documented, intentional choices (`metro.config.js`, `app.config.js`); realtime `postgres_changes` per open thread is correct today and becomes the first thing to replace (broadcast from a trigger) once concurrent open threads number in the thousands.

**§35.7 Verification pass (2026-09-18, same day).** A regression sweep over the audit's changes. Found and fixed one regression the audit itself introduced: the message action overlay (`ContextualActionOverlay`) was still an RN `Modal`; it dismisses the keyboard as it opens, and a Modal window appearing while the keyboard is still sliding away takes over the platform's inset animation, so `useKeyboardLift`'s value on the chat screen froze part-way (composer left 122 dp above an empty bottom edge, reproduced on a clean bundle). The overlay now renders through `@gorhom/portal` with a `BackHandler`, and the rule "no RN Modal on screen while the keyboard moves" is written into `useKeyboardLift.ts`. Also: the `<Sheet>` footer inset moved from a JS `keyboardDidShow` flip to the UI-thread value (BottomBar's formula); the unused `useKeyboardVisible` export was removed; a new integration suite (`webhook-redelivery.integration.test.ts`, 4 tests) proves that concurrent duplicate deliveries, a fulfilment failure followed by a redelivery, a verify outage followed by a redelivery, and a direct second `issue_tickets_for_checkout` call all end with exactly one ticket set, one transaction, one organizer earning and one fee entry. Static sweep: `KeyboardAvoidingView` has no usages; the only `Keyboard.addListener` calls are `useKeyboardHeight` (JS decisions: Back handling, reveal maths) and StoryViewer's "keyboard hidden → stop replying"; every layout-moving value reads `useKeyboardLift`. Database: the 14 audit indexes exist in production, none duplicates an existing index (checked by column set), migration version `20260918093600`. Emulator (clean bundle): overlay → close, normal open/close and four rapid focus/dismiss cycles each end pixel-identical to the untouched thread; scrolling with the keyboard up, leaving with Back while it is up and returning, sending a one- and three-line message all correct. Live Paystack redelivery remains externally unverified.

**§35.8 Deferred items completed (2026-09-18, same day).**
- **Messaging realtime moved off `postgres_changes`** (`20260918120100_messaging_realtime_broadcast_from_database.sql`, applied to production). Triggers on `message`, `message_reaction`, `conversation` and `conversation_participant` call `realtime.send()`; the events and topics are listed in the Realtime note above and typed in `@abonten/core/messagingRealtime` (`MESSAGING_BROADCAST_EVENTS`, `MESSAGING_INBOX_EVENTS`). Why: `postgres_changes` evaluates table RLS per subscriber per change on the Realtime server; a broadcast is authorised once per join. Both apps now hold one private channel per open thread and one `inbox:<me>` channel; mobile mounts the inbox subscription at the app stack host (it used to live in the tabs layout, which a thread opened from a notification may never mount). `realtimeTopic.ts` (the unique-suffix workaround) is deleted. Integration tests prove delivery on the local Realtime server: ids only on the thread, a last-message bump on the inbox, the reaction shape, and an inbox readable only by its owner. **Finding while testing**: the header-only test client authorises only its first private channel (supabase-js refreshes the socket token from the session before each join and falls back to `anon`); the apps hold real sessions, so the suite now uses `createSessionClient` from `setupClient.ts`. **Remaining step**: once the web deploy is live and the mobile update has shipped, remove the four tables from the `supabase_realtime` publication and return them to the default replica identity (a follow-up migration; until then clients on the old build keep working).
- **`get_transaction_refundable_amount` is service-role only** (`20260918120000`): EXECUTE had been re-granted to `authenticated` after the 2026-09-04 revoke, and PUBLIC's default grant was never removed. `issueRefundCore` now calls it with the service-role client after it has authorised the refund. Regression test in `money-path-lockdown`.
- **One SELECT policy per content table** (`20260918120000`): `content_post_select`, `content_media_select`, `content_comment_select` replace the public + author pairs with the identical OR; the performance advisor no longer reports multiple permissive policies. The drafts test now also covers signed-out readers and media.
- **Anchored menus measure after the keyboard has gone** (`useAnchorMeasure`): when the keyboard is up, the long-press dismisses it, waits for the platform's "keyboard hidden" event and one frame, and then measures, so the lifted copy lands exactly over the item's resting position. The header's anchored menu, still an RN `Modal`, therefore also never opens while the keyboard moves.
- **Postgres upgrade unblocked, not run**: the only path the Management API offers is 15 → 17, and it was refused because of the `pgjwt` extension. Nothing used it (no dependent objects, no callers in any application schema); `20260918120200_drop_unused_pgjwt.sql` removes it and the project is now eligible (target `supabase-postgres-17.6.1.166`, GA, estimated up to one hour). The upgrade itself is a major-version change with downtime and no downgrade: the founder schedules it.
- **Leaked-password protection**: requires the Pro plan (the organization is on Free), and it protects nothing here — end users never choose passwords (Google, phone and email one-time codes). Recorded as not applicable.
- **Expo SDK 57 patch versions** applied (`expo install --fix`: expo, expo-image-manipulator, expo-image-picker, expo-location, expo-notifications, expo-router, expo-sharing, expo-updates, expo-constants via the lockfile). `expo-doctor` 19/21; the two remaining checks are the documented intentional ones.

**§35.9 Follow-up fixes (2026-09-18).** (1) Inbox ordering: a last-message update that moves a conversation's time backwards (its latest message deleted) no longer re-seats the row at the top; `bumpConversationInPages` places it by the server's order. (2) Unread counting: `20260918140000` adds `advanced` to the inbox `conversation_update`; the shared `inboxUpdateEffect` (`@abonten/core/messagingRealtime`) raises the badge only for an advanced update from someone else in a thread that is not open, and refetches the inbox for a rollback. Found on device: the badge climbed with each rollback. (3) `getRelativeTime` clamps a future time (device clock behind the server) to now, so a just-arrived message no longer reads "in less than a minute". (4) Realtime rejoin: realtime-js rejoins after a transport failure (measured on device: CHANNEL_ERROR then SUBSCRIBED after a 45-second network drop) but not after a refused join; both apps reopen a channel that is not joined on foreground / tab visible and on TOKEN_REFRESHED (`channelNeedsRejoin`). Verified on the Android emulator against production: a new reply raises the badge by one, a rollback returns the row to its place and the badge to zero, time labels read "less than a minute ago". **Not reproduced on demand**: the stale-token refusal itself (it needs a token to expire while the app is backgrounded); the guard is unit-tested and its trigger paths were exercised.


## 36. Mobile overhaul — offline cache, Spotlight playback, live comments, search relevance and filters, follower counts (2026-09-19)

Design: [docs/architecture/mobile-offline-media-and-sync.md](docs/architecture/mobile-offline-media-and-sync.md). Branch `feat/mobile-spotlight-offline-search-overhaul` (not merged). Four migrations, applied to production via the Supabase MCP and replayed by the integration suite.

**§36.1 Offline-first query cache.** React Query is persisted per account to one JSON file in the OS cache directory (`queryPersistence.tsx`, `@tanstack/react-query-persist-client` — the only new dependency, JS-only). An allowlist with per-kind caps (`queryPersistPolicy.ts`, selection logic in `@abonten/core/query/persistPolicy`) keeps profiles, event/place details, Explore, the Spotlight feed's first page, feature switches, notifications and active promotions; tickets, payments, wallet, finance, verification, messages, comments and search results are never written. Buster = cache version + native version + OTA id; 3 MB / 7-day ceilings. Offline with an expired access token, `SessionProvider` keeps the person signed in on the stored session (supabase-js answers "no session" when the refresh cannot reach the server) and invalidates everything on the first `TOKEN_REFRESHED`; cache files are deleted only on `SIGNED_OUT` or a different account. Programme / own-profile / rewards hooks throw on 401/429/5xx so a transient failure keeps the last good answer. Detail screens render cached data when a refresh fails. The offline pill now actually shows (it sat at opacity 0).

**§36.2 Spotlight playback.** Each feed page owns its `expo-video` player (active / preload / idle — at most three decoders); the single shared, re-sourced player it replaces played the previous clip's audio over the next and left frozen frames. One audio owner (`playbackOwner`), an app-wide persisted mute preference (default muted), ordered teardown (pause → unload → unmount; unmounting a TextureView mid-decode crashed natively), buffer caps (active 12 s / 12 MB, neighbours 3 s / 3 MB; the defaults exhausted the Java heap after ~30 swipes), disk caching, poster until first frame, delayed spinner, retry / "You're offline" state with automatic retry on reconnect. The feed never refetches in the background; a tab re-press scrolls to top then refreshes, pull-to-refresh loads a fresh first page and joins one in flight. Upload screen: explained preview / checking / publishing / error states instead of a black view.

**§36.3 Comments and likes.** Comment lists and likes live in the React Query cache and change only through pure transforms (`@abonten/core/content/commentCache`, `latestIntentToggle`, `postCache`): optimistic "sending" rows reconciled by client id (Retry / Remove on failure), rapid taps coalesced into one final request, post engagement written into every cached copy. `20260919090000_content_comment_realtime_broadcast.sql`: triggers broadcast `comment_insert` (ids only), `comment_update` and `post_counts` to the private topic `content_post:<id>` (join policy `content_realtime_post_read` via `content_realtime_can_join`); an open comment sheet folds new comments in without touching loaded pages. Sheet: 44 pt like column, gutters, the drag drives the video transition on the UI thread.

**§36.4 Search.** `20260919091000_search_relevance_concepts_and_dates.sql`: a `search_concept` vocabulary table (data, service-role only, 51 seeded Ghana-focused concepts) widens each query word to its alternatives while still requiring every word; month names and today / tonight / tomorrow / weekend become an Africa/Accra date window; multi-word queries fall back to any-word / run-together ("afro wave" → "afrowave"); tiers are scored so a literal match always wins; Spotlight search uses the same vocabulary. Mobile search regained a filter button with its own model (`@abonten/core/search/searchFilters`, `SearchFilterSheet`): when, distance, price, event / place category, open now, rating — per-tab applicability, chips, params mirrored into the route, and a Spotlights tab.

**§36.5 Follower counts and profile.** `20260919092000_follow_counts_and_public_profile.sql`: `follow_count` maintained by a trigger on `follow` (backfilled, public read), `viewer_follows` (definer, answers only for `auth.uid()`), and `get_public_profile(username)` — profile, rating, verification, follower count and follow state in one SECURITY INVOKER call (three sequential reads before). `20260919093000` switches `follow_counts` to SECURITY INVOKER (it now reads only the public table). Followers show on every profile including your own; a follow moves the count optimistically.

**§36.6 Settings › Overview promotions and Account entries.** `@abonten/services/promotions/activePromotionsCore` (service role, owner-filtered) lists featured events / places and promoted Spotlights for the web Settings card (the action is now a thin wrapper) and `GET /api/mobile/account/promotions`; labels from `@abonten/core/promotionSummary`. Account gains "Your Spotlights & Stories" and "Saved Spotlights".

**§36.7 Also fixed.** Profile tab crash (`rotate` built from a `withTiming` object). The web build failed to prerender `/weekly` whenever the fallback listed events: `useRequireAuth` called `useSearchParams()` during render, forcing a client-side bailout for every static page holding `EventCard`; it now reads the query string at click time (pre-existing on `main`).

**§36.8 Verification.** Typecheck, core and services unit suites, the full integration suite on the replayed local stack (new: search relevance, comment realtime delivery and join policy, follower counts under concurrency, active promotions), scoped Biome, `check:api-parity`, `check:docs`, web production build. Android emulator against the local stack: one audio track across swipes / tab switches / background, mute persisting across a cold start, heap flat over repeated fast-swipe rounds, live comments and likes between two accounts, rapid-like coalescing, offline cold start showing cached Home / event / profile / Spotlight (a watched clip plays from the disk cache), search filters and relevance queries, overview promotions, follower count. **Not verified**: iOS; mobile needs an EAS build / OTA to reach devices. (Release-build performance, a real Cloudinary upload and the token-refresh window were closed in §36.9.)

**§36.9 Follow-ups closed (2026-09-19, same day).**
- **Signed-in requests never go out anonymous.** With an expired token and an unreachable auth server, `api.ts` sent no token, so routes that also serve signed-out callers answered with the signed-out answer, and it was cached for the signed-in person (Spotlight vanished from the tab bar until stale). The client now sends the stored token (`src/auth/storedSession.ts`). Programme hooks treat a 401 as "keep the last answer". `SessionProvider` refetches everything on the first working token after that happened. Reproduced and verified on the emulator with the auth port blocked and the clock moved 2 h (old client: `/profile` 401, tab gone; new: 200, tab kept, full refetch on reconnect).
- **Search vocabulary tuning loop** (`20260919100000`, applied to production): Admin › Discovery › Search vocabulary shows the searches that found nothing or were never opened, with whether the vocabulary knows their words. It previews what a term would match, and adds, edits, switches off or removes terms (`discovery.configure` + step-up, reason, optimistic concurrency, audit `discovery.vocabulary.*`). It also adds 34 starter terms for the app's own event and place categories (85 in total). Production has too few searches to tune from yet (6 logged, all staff); this is the tool for when it does. Integration suite `search-vocabulary-admin` (4 tests).
- **Release build measured** (emulator, local stack): cold start 1.6–1.8 s. Memory levels off (about 495 MB total, Java heap 38–58 MB) over 160 swipes. Home frame times sit at the emulator's own baseline. Spotlight is heavier, and a Perfetto trace puts that on render-thread TextureView layer work, not app code (numbers in the architecture doc §2). A deferred-neighbour-player change was measured, made no difference, and was not kept.
- **Real Cloudinary uploads** through the new upload screens on the release build: a 0.8 MB clip (no optimised copy needed), and a 9 MB clip that failed once on a network error, recovered with Try again, got its optimised copy (0.93 MB), and played. Both assets deleted.

## 37. Enterprise hardening pass — holistic audit (2026-09-19)

Report: [docs/audit/05-holistic-audit-2026-09-19.md](docs/audit/05-holistic-audit-2026-09-19.md). Branch `audit/enterprise-hardening-2026-09-19`. Two migrations, applied to production via the Supabase MCP and replayed by the integration suite. No table, column, policy or trigger changed.

**§37.1 Every outbound call has a deadline.** `@abonten/core/http/fetchWithTimeout` (`fetchWithTimeout`, `withDeadline`, `HTTP_TIMEOUTS`, `FetchTimeoutError`) is used by every Paystack call (`paystackService.ts`, `paystackTransfer.ts`), Hubtel OTP, Expo push, Google Geocoding (route + server util) and the Cloudinary playback probe. `apps/web/src/lib/email/sendEmail.ts` is the one Resend sender (single instance, 15 s deadline, `emailIsConfigured()`); `packages/services/src/media/cloudinaryClient.ts` is the one configured Cloudinary SDK instance (`destroyAsset()` applies the SDK timeout its typings omit) — the twelve `cloudinary.config()` copies are gone. A Paystack verify that times out still maps to `pending` (retryable), as before.

**§37.2 Typed read path.** `@abonten/services/supabase/publicClient` is created with the `Database` generic. The comment "no generated Supabase types exist in this repo" was stale in ~30 files since `packages/types/src/database.types.ts` landed; every `any` it justified is gone. `@abonten/core/eventAddress` (`readEventAddress`, `readOccurrences`, `normalizeEventRow`) proves the JSON `address`/`occurrences` and geography `location` shapes once at the RPC boundary. `UserPostType.starts_at`/`ends_at` are `string | Date | null`, `capacity` nullable, `Occurrence.id` optional (the synthesised single-date pseudo-occurrence). New row types: `@abonten/types/reviewType` (six list shapes), `eventAnalytics` (the organizer RPC rows), `managedEventType`; `AttendanceRow` and the `EventInsights` result types are real types. RPC calls pass `undefined` only where the SQL parameter is `DEFAULT NULL`; `get_filtered_events` (nullable parameters without defaults) sends nulls through one documented boundary. Nullable columns are honoured (username, tier `type`/`price`/`currency`, event `starts_at`); a registration with no ticket cannot be "checked in"; an unknown payout account type is refused before Paystack; a repeated `?category=` is no longer sent as an array. **Rule**: never re-introduce an untyped Supabase client; when the compiler disagrees with a domain type, the schema is right — fix the type or normalise at the boundary.

**§37.3 Content-Security-Policy and route protection.** `@abonten/core/security/contentSecurityPolicy` (`buildWebCsp`, `buildAdminCsp`, `sentryCspEndpoints`; unit-tested) — set per request in `apps/web/src/proxy.ts` and `apps/admin/src/proxy.ts`. Web: scripts from self + `js.paystack.co` + Google Maps; frames Paystack only; `connect-src` Supabase (https + wss), `api.cloudinary.com`, Maps, Paystack, the Sentry ingest origin (`ipapi.co` removed 2026-10-01, see §58); `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`, `upgrade-insecure-requests`, `report-uri` to Sentry's security endpoint (derived from the DSN). Dev adds `'unsafe-eval'` and the HMR socket; Vercel previews add `vercel.live`. `'unsafe-inline'` stays for scripts (Next.js's bootstrap is inline; a nonce policy would make every prerendered page dynamic). Admin allows no third-party script or frame. The session proxy (`src/config/supabase/middleware.ts`) now protects an explicit `PROTECTED_PREFIXES` list (admin, checkout, consent, field, finances, for-you, manage, messages, notifications, plans, rewards, settings, transactions, user-account, wallet); everything else is served, so an unknown URL is the 404 page and `/api/geocode` works before sign-in. **Rule**: a new private section is added to `PROTECTED_PREFIXES` and gets a `robots: noindex` layout; its pages still re-check `auth.getUser()`.

**§37.4 Web pages.** `(pages)/error.tsx` (segment retry, chrome kept), `app/not-found.tsx` + `(pages)/not-found.tsx` sharing `PageNotFound`; a missing event or place is decided in the segment layout (`events/[eventCode]/layout.tsx`, `places/[slug]/layout.tsx`, one indexed lookup): the route has a `loading.tsx`, so a `notFound()` from the page body — or from `generateMetadata`, which Next streams for JavaScript-capable crawlers too — only arrives after a 200 shell; a layout renders before the shell is flushed, so the response is a real 404; root `title.template` "%s | Abonten Hub" and thirteen hand-written suffixes removed; noindex layout metadata for Settings, Finances, Transactions, Manage, Checkout, Auth, Admin, Consent, Field Ops; `generateMetadata` + canonical for `/explore/[location]`, `/events/location/[location]` (+ `explore/[type]`), public profiles; one `<main>` (the root layout and three group layouts no longer nest their own); `Header` is a `<header>`; the stub `/around-you` page and the dead `/api/user-profile` route removed.

**§37.5 Accessibility tokens.** New `--primary-text` token (light: `171 70% 27%`, the mint darkened to at least 4.5:1 on white and background; dark: the mint) in web `globals.css`, mobile `global.css` and `@abonten/ui-tokens/palette`; `theme.extend.textColor.primary` in both Tailwind configs resolves `text-primary` to it while `bg-`/`border-`/`ring-primary` keep the mint (`text-primary-fill` opts back in; `text-primary-foreground` unchanged). `--muted-foreground` light 46 % → 42 % (4.35:1 → AA on `--muted`). `MaskIcon` with an empty `alt` is `aria-hidden` (was an unnamed `role="img"`). Mobile: `PressableScale` defaults `accessibilityRole="button"`; 123 raw `<Pressable>`s that handle a press carry the role (codemod; backdrops/gesture hosts untouched). The axe scan of the public web surface passes at the serious/critical level.

**§37.6 Configuration at boot, structured logs, admin modules.** `@abonten/core/env/checkEnv` (`checkEnv`, `enforceEnv`) + `instrumentation.ts` in web and admin: required variables verified once per process, throw when `VERCEL_ENV=production`, log names otherwise (values never printed); admin requires a non-empty `ADMIN_EMAIL_ALLOWLIST`. `@abonten/core/logger` emits one JSON line per entry on a production server (`formatStructured`, unit-tested); consoles elsewhere unchanged. `apps/admin/src/server/actions.ts` (2,157 lines, 87 actions) is now sixteen domain modules under `src/server/actions/` + `_shared.ts`.

**§37.7 Browser suite.** `apps/web/e2e/` (Playwright + `@axe-core/playwright`; `npx playwright test` in `apps/web` after a build; CI job `build-and-e2e-web` replaces `build-web`): headers (CSP, XFO, HSTS), `robots.txt`/`sitemap.xml`, sign-in redirect with `next`, noindex on private vs public pages, mobile API 401, webhook 401, unknown-URL and missing-event 404s, canonical URL and title on a location page, Open Graph + JSON-LD on a live event and place page, axe on `/`, `/explore/accra`, `/help`, `/legal/terms`, `/weekly` and a live event/place. Its first run found §37.3's redirect-to-sign-in, §37.4's soft 404 and §37.5's contrast failures.

**§37.8 Database.** `20260919110000_audit_grants_and_realtime_publication`: five trigger functions no longer executable by client roles; `message`, `conversation`, `conversation_participant`, `message_reaction` out of `supabase_realtime`, replica identity default (the trigger-broadcast cut-over of §35 is complete — no store build of the mobile app existed, the web build with broadcasts was live). `20260919120000_restore_checkout_sweep_grants`: the same audit migration had revoked the three `expire_stale_*_checkouts` sweeps from `authenticated`; the integration suite showed fourteen call sites run them on demand with the caller's session as a self-heal, so the grant was restored (SECURITY DEFINER, idempotent, only rows past expiry). The revoke was live for about fifty minutes with the cron sweep running throughout.

**§37.9 Repository.** Root `.gitattributes` pins LF (Biome writes LF; on Windows a formatting pass showed 138 spurious CRLF modifications). `twilio` removed (never imported); `@playwright/test` and `@axe-core/playwright` added as web dev dependencies.

**§37.10 Verification.** See the report §5 for the commands and counts; every suite named there was run on the final tree. Not verified: iOS; a CSP violation report arriving in Sentry; mobile screen readers on a device.

**§37.11 Adversarial pre-merge pass (same day).** Report §8. Six more defects: three introduced by this pass, one pre-existing bug its own typing exposed, one measured scalability defect, one wrong claim in the report.

- **`/api/geocode` was left open.** Inverting route protection (§37.3) removed the incidental guard on a proxy to a **billed** Google API. A route-by-route diff of old versus new protection across every page and API route found it to be the only route whose protection changed. The route now authenticates itself (`auth.getUser()` → 401 JSON, never a 307 to HTML — an API route owes a caller a status, not a sign-in page) and rate-limits per account. Its only caller is the Field Ops lead territory form, which is behind `/field`; the "used before login" comment was wrong. **Rule**: `PROTECTED_PREFIXES` guards page sections; an API route under the proxy matcher must check `auth.getUser()` itself.
- **A deadline that became a page crash.** `geocodeAddress` threw `FetchTimeoutError` into the render of `/explore/[location]`, `/events/location/[location]`, `explore/[type]` and the event detail page, none of which catch — a slow Google would have taken those pages to the error boundary where previously they waited. It now returns `{ lat: null, lng: null, error }`, the shape it already used for an unresolvable address.
- **Null coordinates reached the discovery RPCs** (pre-existing; the honest return type surfaced it). `get_nearby_events` / `get_events_in_window` / `get_similar_events` take `double precision`, so a failed geocode queried with nulls and rendered as an empty city. The two location pages now render `LocationUnavailable` (with the location picker still on screen); similar-events and the event page skip the nearby query.
- **Admin › Monitoring scanned the largest table.** `order by checked_at desc limit 300` then de-duplicating per check in JavaScript could not use `(check_key, checked_at DESC)`: `EXPLAIN (ANALYZE, BUFFERS)` on production gave a parallel sequential scan plus a top-N heapsort, **895 ms / 2,207 buffers** over 127,462 rows (29 MB, 30-day retention, ~9,360 rows a day). Replaced by one indexed lookup per key from the exported `HEALTH_CHECK_KEYS`, issued together: **0.114 ms / 4 buffers** each. Same semantics, deterministic order.
- **One dependency advisory is runtime, not build tooling.** `expo-router@57 → query-string@7 → decode-uri-component@0.2.2` is reachable from incoming deep links. Moderate denial of service via malformed percent-encoding: a crafted link freezes the app, no data exposure. *(Superseded by §38, which fixed it. Two details here were wrong: the call site is `build/react-navigation/core/getStateFromPath.js`, not `build/fork/getStateFromPath.js`, and "not fixable here" was wrong — it is fixable without an npm override. The other two advisories named here, `metro` → `image-size` and `@expo/config-plugins` → `xcode` → `uuid`, are genuinely build-time; `image-size` has since cleared.)*

**New guards, each proved to fail before it was trusted.**
- `packages/services/src/__integration__/function-grants.integration.test.ts`: thirteen session-callable RPCs must stay callable, seven service-role-only ones must stay refused. Re-running the incident on the local stack (revoke → test fails with the exact diagnosis → grant → passes) proved it. The refusal half calls each function as the service role first, so `PGRST202` can only mean "invisible to this role", never "wrong arguments".
- `apps/web/e2e/route-protection.spec.ts`: all fifteen private prefixes redirect to sign-in, ten public paths do not, and `/api/geocode` answers 401 JSON.
- `apps/web/e2e/csp-reporting.spec.ts`: intercepts the configured `report-uri`, injects a script from a disallowed origin, and asserts the browser posts a real `csp-report` naming `script-src` and the blocked origin — verified against a server started with a DSN. It also asserts the policy refuses nothing of the app's own. Skips, with the reason, where no DSN is configured.
- `scripts/check-mobile-a11y.mjs` (`npm run check:mobile-a11y`, in CI): fails if any `<Pressable>` with an `onPress` carries no accessibility role, keeping §37.5's codemod from rotting. Proved by planting a violating component.

**Grant incident, root cause.** The migration read "pg_cron job" as "scheduler only"; the application also runs those sweeps with the caller's session as a self-heal. Nothing in TypeScript, review or the build can see a grant — only a live `42501` can. All 215 RPC names in the codebase were cross-referenced against `has_function_privilege('authenticated', …)` on production: seventeen are not executable by `authenticated`, and every one was traced to a `ServiceRoleClient` call site (two have no call site at all). **No other latent grant bug exists.**

**Verified on the final tree**: typecheck 11/11; core 561, services 121; integration 63 files / 568 tests on the replayed stack (the grant guard is the new file); `check:api-parity` 217; `check:mobile-a11y`; `check:docs`; web and admin production builds; Playwright 44 passed / 1 skipped (the report-uri test, which passes when a DSN is present — proved separately). **Not verified**: iOS; VoiceOver and TalkBack announcement quality; Sentry's own rendering of a CSP report.

## 38. Expo SDK and mobile dependency migration (2026-09-19)

Branch `chore/expo-sdk-57-dependency-migration`. Full report: `docs/audit/06-expo-dependency-migration-2026-09-19.md`. Prompted by the `decode-uri-component` advisory §37.11 recorded as unfixable. Both halves of that framing turned out to be wrong: no SDK upgrade was appropriate, and the advisory was fixable.

**38.1 The target SDK is the one already in use.** `expo@57.0.24` is npm's `latest`; `expo install --check` reports the project up to date; every native module matches Expo's SDK 57 pin. SDK 58 exists only as `58.0.0-preview.3`, is built on **React Native 0.88.0-rc.0**, and has no published changelog. Decisively, **`expo-router@58.0.4` still declares `query-string: ^7.1.3`** — so SDK 58 would put a production app on an RN release candidate *and* still ship the vulnerable package. **Rule**: check `bundledNativeModules.json` and `api.expo.dev/v2/versions/latest` before proposing an SDK move; "newer exists" is not a reason.

**38.2 `@sentry/react-native` stays at 7.11.0, deliberately.** 7.x is unmaintained upstream (last release 7.13.0, 2026-02-12), but Expo pins `~7.11.0` in SDK 56, 57 **and** the 58 preview, and Sentry 8's breaking changes are native (Sentry AGP 6, Sentry CLI 3, iOS 15+). Moving would leave the supported set and fail `expo-doctor` for no security gain — `npm audit` flags Sentry only through the `expo → @expo/config-plugins → xcode → uuid` build-time chain. Move it when Expo moves its pin.

**38.3 `decode-uri-component`, fixed without an override.** Metro resolves the module to `apps/mobile/vendor/decode-uri-component.js`, the same mechanism `metro.config.js` already used to pin `color-string` to v1. The npm graph is untouched, so expo-router's Node and web builds keep the package they declare, and **`npm audit` stays at 18 moderate — which is correct**: the package is still in the tree, just not in the app. Proved against the shipping artifact: `decodeComponents` (the bisecting function) is present in the bundle before and absent after; `decodePass` / `decodeUriComponent` are absent before and present after. The replacement keeps the original's quirks on purpose, including the lossy tokeniser that drops a bare `%`; three attempts were needed before the differential test agreed. Measured cost of the original: **6,115 ms for a 1,352-character link**, versus 8.8 ms.

**38.4 How exposed it really was.** A grep for importers of the module that calls `queryString.parse` finds none, which is misleading — react-navigation's core barrel re-exports it and `useLinking.native` / `useLinkBuilder` name it as their default. But that default is never taken: `ExpoRoot` renders `fork/NavigationContainer` with `linking={store.linking}` → `LinkingContext.options` → and `getLinkingConfig()` always defines `getStateFromPath`, which delegates to `fork/getStateFromPath`, a fork that uses `expo.parseQueryParams` and never imports `query-string`. Sending the payload to a device, with and without the fix, showed no difference. **So this closed a latent risk, not an exploit in flight** — and §37.11's "runs on every deep link" was too strong, with the wrong call site named. **Rule**: liveness is not reachability; check whether a default parameter is ever actually taken.

**38.5 Guard.** `npm run check:deep-link-decoder`, in CI: fails if the Metro alias goes, if the replacement disagrees with the original on any of **3,033** corpus inputs, if it stops being linear, or if **`expo-router`'s `getLinkingConfig` stops defining `getStateFromPath`** — the one fact that keeps the vulnerable path unused. Every failure mode was proved by causing it.

**38.6 Config corrections.** `app.config.js` now takes the config Expo passes in rather than re-reading `app.json` (`expo-doctor` 19/21 → 20/21; the resolved `expo config --type prebuild` is identical, Maps key included). The `disableHierarchicalLookup` comment credited the flag with fixing EAS entry resolution, which is false on SDK 57 — Gradle resolves the entry via `expo/scripts/resolveAppEntry`, which never reads the Metro config. What it actually buys, measured: **851 KB** of duplicate nested modules (10,224,011 vs 11,075,409 bytes). Kept, with the real reason. That is the one remaining `expo-doctor` finding and it is deliberate.

**38.7 Nothing else changed.** `react-native-url-polyfill`, `@gorhom/portal`, `react-dom` and `react-native-web` were each checked for removal and are all genuinely used. No dependency added, removed or pinned; `package-lock.json` untouched.

**38.8 Release candidate.** The EAS cloud build was **blocked**: the account's free-plan Android builds are exhausted until 2026-10-01, and `eas build --local` needs macOS/Linux. Built through Gradle instead (`expo run:android --variant release`) — same clean prebuild, all five config plugins verified applied, same Metro bundle including the alias, R8 on; signed with the debug keystore, so emulator-valid and not Play-valid. Verified on Android 17 / API 37, release build (no `DEBUGGABLE` flag): cold start 3360/2443/2496/2315 ms; Sentry initialises with the right DSN and native integrations; email OTP sign-in end to end (and the OTP rate limiter fires correctly); push permission → a new `ExponentPushToken` row in `device_token` at the moment of granting; deep links `/events/<code>`, `/weekly`, `/spotlight`; a 1,391-character malformed link with no ANR; all five tabs; search type-ahead and full search; **messages — send reached the database and a server-side insert appeared in the open chat with no refresh, confirming the build does not depend on the `supabase_realtime` publication §37 removed the messaging tables from**; tickets; composer stays anchored above the keyboard; **zero FATAL EXCEPTION and zero ANR** across the session.

**38.9 Not verified**: the map (no event or place data in Accra, so it renders its empty state and no `MapView` mounts — the Maps key *is* in the generated manifest and no authorisation error appeared); checkout, payments, event/place creation, media upload, reviews, reports; iOS; and an EAS cloud build, hence upload-keystore signing, Sentry source-map upload and a Play-installable artifact.

**38.10 Open elsewhere**: `vitest@3.2.7` carries GHSA-82fw-gwwq-j7x9 (fixed in 4.1.11). It is test tooling in `packages/core` / `packages/services`, unrelated to mobile; a major bump across 682 tests belongs on its own branch.

**Gotchas**: `console.*` does not reach logcat in a release build — an instrumentation probe there proves nothing unless a control probe fires too. `adb shell input text` truncates at spaces; use `%s`. A release APK is not `run-as`-able, so app-private storage is unreadable. Supabase's `admin/generate_link` returns `email_otp`, which is how the emulator gets signed in — but it counts against the OTP rate limit, so send from the app first.

## 40. Mobile navigation, cache and Spotlight round (2026-09-21)

Branch `fix/mobile-nav-cache-spotlight-holistic`. Doc:
[docs/architecture/mobile-offline-media-and-sync.md](docs/architecture/mobile-offline-media-and-sync.md)
(1.2, §§8-13). No migration, no schema change; mobile + two shared packages only.

**§40.1 The washed / white surface behind a screen.** React Navigation paints
several surfaces natively from **its own theme**: on iOS the native stack's
`UINavigationController` view (`nativeContainerStyle` in expo-router's
`NativeStackView`), every screen's default content background, the tab
container, headers. The app never gave it a theme, so it used `DefaultTheme`,
whose background is `rgb(242, 242, 242)` in **both** app themes. An
interrupted or reversed iOS swipe-back moves the top screen past its resting
position and exposes that container beside the screen (dimmed by UIKit's
transition shade) — white in dark mode, washed in light. No screen style
could reach it; the two earlier fixes (native root via expo-system-ui, the
themed RN root view) sit *below* it. `useNavigationTheme`
(`apps/mobile/src/lib/navigationTheme.ts`) now builds a navigation theme from
the app's tokens and the root wraps the navigator in expo-router's
`ThemeProvider`, so every navigator — present and future — is painted from
the same tokens. Colours go through `toRgb` (`@abonten/ui-native/theme`)
because React Navigation runs theme colours through the `color` library,
which cannot parse the tokens' `hsl(H S% L%)` form.

**§40.2 One screen-state contract.** `resolveQueryView`
(`@abonten/core/query/queryView`, unit-tested) + `useQueryView` +
`QueryUnavailable` replace per-screen flag branching: content (kept through a
failed refresh), a genuine empty answer, loading, offline (nothing saved on
this phone — no Retry, the reconnect refetches) and error. This is what said
"No conversations yet" for an inbox that was merely offline, and showed a
bare Retry for an uncached event. Applied to Explore, explore-by-type, nearby
places, event and place detail, Messages inbox and thread, Stories, a shared
Spotlight, notifications, tickets, bookings, Your Spotlights and promotions.

**§40.3 What is cached, and what a failure may overwrite.** Added to the
persist allowlist: the inbox's unfiltered views (first page), the latest page
of the 15 most recent threads plus their headers and the unread count, Story
sequences, event ratings / first page of reviews, place reviews and a place's
upcoming events, place categories. Messages were deliberately excluded
before; they are now kept, capped, in the per-account file that already
lives in the OS cache directory and is deleted on sign-out. Two guards: the
persister never writes an error envelope (`isErrorEnvelopeData`), and query
hooks whose screens depend on them throw on a *transient* envelope (401, 408,
429, 5xx — `src/lib/envelope.ts`) so a failed refresh keeps the last good data
and retries, while a definite answer (403/404/410) still arrives as data.

**§40.4 The data is there before the tap.** Cards prefetch their detail on
touch-down; `useWarmDetails` loads the first six cards of a list, online and
on an unmetered connection only; the Story tray prefetches up to four unseen
sequences; `useContentPost` seeds itself from any cached copy of that post
(with its fetch time); detail heroes use the already-cached card image as the
`placeholder`. Event and place detail fetches are now one parallel round trip
each. Nothing with a cost or a truth requirement is prefetched.

**§40.5 Spotlight controls.** A timeline along the foot of the video:
progress animated on the UI thread from the player's clock, a loading light
that sweeps while `expo-video` actually reports waiting (350 ms grace, no
fake timer), and scrubbing — drag or tap to seek, thumb and `0:07 / 0:13`
label, chrome faded, the video paused on the frame under the finger. The pan
activates horizontally only and fails vertically, and locks the feed's
paging while it owns the finger. Playback speed (0.5×–2×) in the options
sheet, app-wide for the session; press-and-hold plays at 2× until release
(`holdRate`), with a pill — a native LongPress run exclusively with the tap,
so long-press no longer opens the options sheet (the "…" button does).
Composer preview gained play/pause and mute. Rules in
`@abonten/core/content/playbackControls` (unit-tested).

**§40.6 Comments behave like a sheet.** Everything above the panel — the
compact video and the black around it — is its backdrop; a tap anywhere
there closes it and the video returns to full screen. Previously only a tap
on the shrunken video worked, because the only hit target was inside the
scaled media layer.

**§40.7 Publishing shows up at once.** `showPublishedSpotlight` writes the
document the create call returned into the cached For You feed — first,
exactly once (`prependOwnPost`, unit-tested) — and the Spotlight screen
opens on it when it is next focused. The feed is still never re-ranked behind
a viewer. A failed publish leaves the cache untouched.

**§40.8 Sticky ticket / booking CTAs.** Event and place detail end with a
`BottomBar` holding a price/status summary and one button, resolved by
`resolveEventCta` (`@abonten/core/eventCta`, unit-tested): buy, reserve,
"View my ticket" (still reachable after sales close), or a disabled label
saying why. The free-RSVP flow is shared state (`useFreeRsvpFlow`), so the
date chips and the sticky button are one action; the in-page duplicate is
gone. Places show "Book" — or "Sign in to book", which returns to the place.

**§40.10 Dark-mode text on media chips.** `AppText` put its tone class
(`text-foreground`) and a caller's colour (`text-black`) in the same
className; NativeWind resolves that by specificity, and in dark mode the
variable-driven tone won, so the Spotlight feed tabs and the event CTA drew
near-white text on white. A caller's colour class now replaces the tone
(`hasTextColourClass` in `Typography.tsx`; sizes, alignment and prefixed
variants like `dark:` are not colours). Light mode is unchanged — the caller's
colour already won there. Found during this round's dark-mode pass.

**§40.9 Verification.** Typecheck (monorepo), core 577 + services 121 unit
tests (new: queryView, persist-policy envelopes, playbackControls, eventCta,
prependOwnPost), scoped Biome, `check:api-parity`, `check:docs`. Android
emulator (Pixel_10_Pro_XL, debug build) against **production** for discovery
and against the **local Docker stack** signed in for the rest: cached Home
and event detail on an offline cold start; an uncached place offline showing
the offline state and loading itself on reconnect; Messages offline showing
the cached conversation and thread (previously "No conversations yet"); a
Story playing offline from cache; scrubbing with the time label; the 2×
hold pill; comment-sheet backdrop dismissal; the speed sheet (0.5× kept
across posts); a real publish appearing at the top of the feed immediately;
the loading sweep captured on a throttled cellular connection with the video
cache cleared; sticky CTAs in light and dark. A **release** build (Hermes,
R8, non-debuggable) against the local stack: Spotlight playback, scrubbing
(the UI-thread worklet in `@abonten/core`) and hold-for-2× behave as in debug.
The emulator pass caught one regression in this round's own code before
commit: a gesture-handler LongPress on the full video surface competed for
touches on the CTA drawn above it ("View event" stopped responding); the
surface is back on the RN press system, which respects z-order. **Not verified**: iOS — the
swipe-back reveal in §40.1 is diagnosed from source (expo-router's
`NativeStackView` passes the navigation theme's background to react-native-
screens) and the fix is theme-level, but no iPhone or simulator is available
here; Android's native stack does not paint that container and the app has
predictive back disabled, so the symptom cannot be reproduced on it.

**§40.11 Verification pass (2026-09-21) — defects found and fixed.** A
state-by-state device pass against a seeded local stack found four defects in
this round's own work, all fixed:
- *Good data dropped from disk after a failed refresh.* The persister wrote
  only `status: "success"` queries; a query whose latest refresh failed keeps
  its data but is `error`, so the next write (from any other query) removed
  it — the inbox and thread vanished from the saved cache. It now writes any
  allowlisted query holding data, as the success it last was
  (`selectPersistedQueries`, unit-tested).
- *A failed first-page refresh read as "Couldn't load more".* `ListFooter`
  was given `isError`; every caller now passes `isFetchNextPageError`.
- *Offline with nothing cached showed a skeleton for up to ~15 s* while the
  auth refresh timed out. `resolveQueryView` now answers "offline" at once
  when the (already debounced) connectivity signal says offline; restoring the
  saved cache still wins.
- *Stories offline notice collapsed to a bare "Continue"* (a `flex-none` on a
  centred container). Fixed; the archived inbox also moved to the state
  contract, and the offline copy reads right for plural subjects.
Four pre-existing problems were also found (all older than this round); they
are dealt with in §40.12.

**§40.12 Pre-existing problems fixed (2026-09-21, same branch).**
- *Free events are decided by the `FREE` tier, everywhere.* The mobile event
  screen (and the web event page) called an event free when every tier cost
  0, but `issue_free_ticket` looks the tier up **by name** (`type = 'FREE'`),
  so a 0-priced tier under another name showed "Reserve spot" and the server
  refused it — and checkout could not have charged it either.
  `@abonten/core/ticketTiers` now holds the rule: `hasFreeRegistration`
  (the FREE tier exists) is what both clients read, and `paidTierProblem`
  refuses a paid tier priced at or below 0, or named FREE, in
  `postEventCore` / `updateEventTicketTypesCore` (the server, so every
  transport) and in the mobile create/edit wizards before the request. The
  organizer sees why. Production had no such row (checked); a row like it can
  no longer be created.
- *Dev-only "Can't perform a React state update on a component that hasn't
  mounted yet" at boot.* The recorded stack pointed at expo-router's forked
  `useLinking.native.js`: it recorded the launch URL as the "last unhandled
  link" with a React state update **from inside the initial-URL promise**,
  which on Android (always a promise) can resolve before the
  `NavigationContainer`'s first commit. Nothing in expo-router reads
  `lastUnhandledLink`, and upstream react-navigation has since deleted that
  code. `patches/expo-router+57.0.22.patch` (patch-package, applied by the
  root `postinstall`) removes it; the `setTimeout(0)` that `+native-intent.ts`
  had used to push the promise past the commit — a timing hack that only
  lowered the odds — is gone. Honest note: the warning did not reproduce in 30
  cold launches on the day (it had been 2 of 8 the day before); the fix rests
  on the recorded trace, not on a reproduction, and 13 launches plus a deep
  link after the change showed none.
- *A scrub that started in Android's back-gesture edge zone fired system
  Back.* New local native module `apps/mobile/modules/system-gesture-exclusion`
  (Android only): `SystemGestureExclusionView` excludes its own bounds from
  system gestures (`View.setSystemGestureExclusionRects`, API 29+). The
  timeline's 20 px touch strip is such a view, so a drag from the very edge
  scrubs; everywhere else Back still works. On iOS, or in an app binary
  built before the module existed, it is a plain `View`. **Needs a native
  build** (like `volume-observer`). The release build then showed a second
  owner of that edge: `AppDrawer`'s 22 dp edge-swipe catcher (an overlay
  above every tab root) opened the menu on the same drag. The timeline now
  claims the band of window rows its strip occupies (`drawerGesture.ts`)
  and the drawer draws its catcher in segments with a gap over that band,
  so on the strip a drag scrubs; the rest of the edge still opens the menu.
  Two cheaper ideas failed on the device and are worth not repeating: a
  gesture-handler `blocksExternalGesture` relation (did not hold across the
  drawer's remounts) and making the catcher's pan fail at touch-down
  (gesture-handler stops looking for handlers at the topmost view under the
  finger, so a catcher that declines the touch still keeps it from the
  control underneath).
- *The Spotlight "You're offline / Couldn't play this video" notice was
  invisible.* Found while finally testing a clip whose video is not on the
  phone (feed cached, `ExpoVideoCache` emptied, then offline): the player's
  status was `error` and the notice was in the accessibility tree, but the
  poster — kept on top of the player until its first frame, exactly the
  moment a failed load needs to be seen — covered it. The load state is now
  lifted out of the player layer and `SpotlightVideo` draws the notice
  above the poster (`LoadNotice`); a tap retries, and the reconnect retry
  is unchanged. Verified on the emulator: the notice shows offline, and the
  clip plays by itself once the connection is back.
- *"Offline, the feed pages only on a firm swipe" — not a defect.* Measured
  on the release build with the visible card read from screenshots: online
  and offline behave the same, and nothing in the feed's `scrollEnabled`
  depends on connectivity. The observation came from `adb shell input
  swipe`: the emulator's UI thread stalls during any scroll (a 150 ms swipe
  takes 500–800 ms to inject, on Home as well as Spotlight; `gfxinfo` 90th
  percentile 450 ms per frame), and the injector waits for each event, so a
  short swipe collapses to DOWN/MOVE/UP — read as a tap (it paused the
  video) or as a half-page drag that snaps back. A finger delivers a
  continuous stream and is not affected. Paging with React Native's Android
  `pagingEnabled` still needs the drag to cross the page's midpoint or a
  fling predicted to (`smoothScrollAndSnap`); that is the platform's paging
  semantics on both branches, not something this round changed.

## 41. Mobile location, side menu and offline-state audit (2026-09-22)

Owner brief: the Explore area did not follow the phone, the side menu
re-summoned itself after Back (previous screen → pause → menu), and offline
screens showed empty states ("No transactions yet"). Full detail in
`docs/architecture/mobile-offline-media-and-sync.md` §8, §14 and §15
(version 1.3). No migration, env var, table, policy, job or permission
changed.

### 41.1 The area follows the phone (superseded by §42 the same day)

- `ExploreLocationProvider` is the one source of truth for both the Explore
  area (`location`) and the phone's position (`devicePosition`). The area has
  an owner, `source: "device" | "manual"`: the phone moves a device-owned
  area, a manual choice (typed, autocomplete, map picker) stands until the
  person chooses again or taps "Use my current location", which hands the
  area back to the phone. Stored under a new key
  (`abonten.explore-location.v2`); the old key is deleted, not migrated.
- Following: one `watchPositionAsync` while the app is active, permission is
  granted and someone needs it (device-owned area, or a screen holding the
  watch); stopped in the background, restarted on return with the newest OS
  position. Every fix goes through `nextFollowedLocation`
  (`@abonten/core/location/followDevice`, unit tested): only a move past 2 km
  changes the area, so jitter never refetches anything. Location-keyed
  queries re-key from the provider, so a change refetches exactly the
  dependent screens and never shows the previous area's rows under the new
  label.
- `useDeviceLocation` (Places near you, Spotlight Nearby) and
  `useCoarseLocation` read the followed position instead of asking the OS
  per mount; permission prompts happen only where they did before.

### 41.2 The side menu

- `AppDrawer` no longer remembers where it was opened or reopens on Back.
  As an overlay above the stack it cannot sit under a pushed screen, so the
  reopen could only start after the pop had revealed the screen beneath —
  the "flash, wait, re-slide" the owner saw, timed differently per platform
  (Android updates the route as the pop starts, iOS when it ends). Back from
  a menu destination now returns to the originating screen with the menu
  closed; the `requestAnimationFrame` before the push is gone. Making the
  menu a stack route was rejected: react-native-screens presents every screen
  after a modal as a modal on iOS, and a pushed drawer loses the
  finger-tracked open/close.

### 41.3 Offline is never "empty"

- Root cause: with no connection React Query **pauses** a query
  (`fetchStatus: "paused"`), which is neither `isLoading` nor `isError`, so
  every screen that branched on those two fell through to its empty state or
  drew zeros. The 2026-09-21 contract (`resolveQueryView` / `useQueryView` /
  `QueryUnavailable`) now applies to every data-driven screen — Transactions
  (list, tiles, detail), Ticket detail, Wallets, Payout accounts, Withdraw,
  Payouts, the organizer Dashboard / Events / Places / Finance / Attendees /
  Bookings / Reviews / Promo codes / Promote / Photos / Check-in / Insights /
  Cancel / Edit / Drafts, Rewards (hub, activity, invite, invite link), For
  you, the public profile and its tabs, Spotlight campaign / post / promote,
  Settings › Notifications / Overview / Edit profile, Verification, Abonten
  Weekly, the review lists, the message peek, the Explore map view, Buy
  tickets and Checkout. A definite server answer (403, 404, expired) keeps
  its own message; a figure the phone does not have is drawn as "—", never
  0.
- Transport: every `/api/mobile` query hook now passes its envelope through
  `settleEnvelope`, so a transient status (401, 408, 429, 5xx) throws — React
  Query keeps the last good data, retries and refetches on reconnect —
  instead of caching `{ status: 503 }` as a successful answer (which the
  infinite-page flatteners then read as an empty or broken page).
- The global network model is unchanged (NetInfo → `onlineManager`, debounced
  offline, `networkMode: "offlineFirst"`, `refetchOnReconnect`,
  `OfflineBanner`); it was already one coherent signal and is what the
  contract reads.

## 42. Mobile browsing area: the product model (2026-09-22)

Owner brief: make the location experience feel like a mature consumer
app — always obvious what area is shown and why, following the phone when
appropriate, an effortless way to browse somewhere else, and never "why is
it still showing Accra?". Detail in
`docs/architecture/mobile-offline-media-and-sync.md` §14 (version 1.4).
Mobile only; no migration, env var, table, policy, job or permission
changed.

- **Model.** Two facts kept apart: the phone's position (`devicePosition`)
  and the browsing area (`area`). The area has a `mode`: `following` (the
  phone moves it, past 2 km) or `chosen` (only the person moves it; kept
  across restarts). One area for the whole app — Explore, search, Abonten
  Weekly, Places and Spotlight › Nearby all read it; `useDeviceLocation` is
  gone. Decisions in `@abonten/core/location/browsingArea` (replaces
  `followDevice`, 24 tests).
- **Always visible.** The location switcher (`AreaSwitcher`, on Explore and
  Places, wording in `areaCopy.ts`) shows a one-word line over the area
  name: Near you / Browsing / Location off / Finding you…. Internal names
  never reach the screen.
- **"You're now in Tamale."** While browsing a chosen area, when the phone
  is ≥ 10 km from it and ≥ 10 km from where it was when the person chose
  (or last dismissed), `AreaSuggestionCard` offers the phone's town with one
  tap; dismissing anchors it to the phone's position (persisted) so it
  returns only after another move. Never while following; never a toast
  or an alert.
- **Sheet.** "Use my current location" first (with what following means),
  then search (biased toward the area, region Ghana), then the map.
  Denied / blocked / location-services-off / offline are told apart, with
  Open settings where that is the only way out.
- **Permission.** Asked on first run and on "Use my current location" only;
  re-read on every return to the foreground (with `hasServicesEnabledAsync`),
  so Settings changes take effect. A revoked permission keeps the last area
  and says "Location off" instead of pretending to follow.
- **Fixes.** An approximate fix cannot prove a move shorter than twice its
  accuracy (Android approximate location no longer makes the area wander);
  one sequence number orders every choice and fix; typed-address geocoding
  offline says so.
- Storage `abonten.browsing-area.v3` (`{ area, anchor }`), v2 migrated once.

## 43. Event capacity rules, free-event promo codes, chat offline state, Spotlight paging (2026-09-22)

### 43.1 Capacity and ticket quantities — one rule, four layers

`event.capacity` is the headcount cap for the whole event; `ticket_type.quantity` is the **remaining** stock of one type (null = no stock limit of its own). The rule, decided once in `@abonten/core/ticketCapacity` (`ticketCapacityProblem`, `ticketCapacityHint`, `planTicketCapacity`, 24 unit tests):

| Capacity | Quantities | Result |
| --- | --- | --- |
| unset | anything | valid, no capacity limit |
| set | the ones that are set add up to ≤ capacity | valid; those seats are reserved for their types |
| set | they add up to more | refused: "Ticket quantities total 110, which exceeds the event capacity of 100." |
| set | some or all unset | the unset types **share** `capacity − Σ set quantities` between them |

Enforced by:

- **Forms** (live, before submit): web `useEventUploadForm` / `EventUploadFormFields` / `ManageEventDetailsSection`, mobile `useEventWizard` / `EventWizardTickets` (step gate) / `useEventEdit` / the edit screen. Web quantities are now optional (blank = null), as the app's already were.
- **Services**: `postEventCore`, `updateEventTicketTypesCore` (against the saved capacity), `updateEventCore` (a capacity change against the saved quantities; keeps the FREE tier's quantity in step with the capacity, written before the event row so the lock order matches the checkout paths). A database check_violation is surfaced as 400 with the database's own message.
- **Database** (migration `20260922120000_event_capacity_and_free_event_promo_guards.sql`, live in prod 2026-09-22): invariant `attending + pending checkout units + Σ quantity of types with a quantity ≤ capacity`, checked by `event_capacity_check(event_id)` (SECURITY DEFINER, per-event transaction advisory lock — never a row lock on `event`, so no cycle with the checkout / sweep / edit row locks) from **deferred constraint triggers** on `ticket_checkout` (pending insert / quantity), `attendance` (attending), `ticket_type` (insert; a client-session raise of stock — the backend's service-role restocks and every SECURITY DEFINER sweep are trusted, a decrement is skipped) and `event` (capacity). Deferred because `issue_tickets_for_checkout` inserts attendance before flipping the checkout off pending and the sweeps restore stock in the same transaction they flip the row. `create_ticket_checkout` pre-checks the shared pool (`event_shared_capacity_left`) for a friendly "This event is sold out." / "Only N spots are left for this event." before any stock is touched; the trigger is the race-safe backstop ("Not enough spots are left for this event."). Integration test `event-capacity.integration.test.ts` (9 tests incl. 8 concurrent buyers on a pool of 3, and organizer bypass attempts through PostgREST).

Prod data at apply time: one published test event ("Test", capacity 100, tiers 50 + 100) already violated the rule; its next reservation is refused until the organizer lowers a quantity or raises the capacity. The migration does not edit event configuration.

### 43.2 Free events have no promo codes

`FREE_EVENT_PROMO_CODES_MESSAGE` / `freeEventPromoCodeProblem` in `@abonten/core/ticketTiers`. Web hides the promo section and drops drafted codes when Free is picked; the mobile wizard skips the promo step (step dots and "Step x of y" count the visible steps) and drops drafted codes; `postEventCore` refuses codes for a free event; `updateEventTicketTypesCore` retires the event's codes before writing the FREE tier (unused deleted, used deactivated — as the organizer, because the promo_code column guard only lets the organizer change a code's terms); `updatePromoCodeCore` refuses re-activating a code on a free event; the mobile promo-codes screen and the web Details tab say codes are unavailable on a free event. Database: `guard_promo_code_free_event` — BEFORE INSERT / UPDATE OF is_active, event_id on `promo_code` (an active code on an event with the FREE tier) and BEFORE INSERT / UPDATE OF type, event_id on `ticket_type` (a FREE tier beside an active code). The one pre-existing active code on a free event in prod was deactivated by the migration (with the table's user triggers switched off for that statement).

### 43.3 Chat offline state upside down

`ListEmptyComponent` of an inverted FlatList receives the counter-flip only through a `style` prop that React Native clones onto it; `QueryUnavailable` takes no `style`, so the offline / failed panel rendered rotated 180° at the bottom of the thread. The empty states (offline / failed / "Start the conversation") now render as siblings of the list, never inside the inverted surface; the list holds rows only. Verified on the Android emulator: offline open, cold launch offline → Messages → chat, reconnect with the thread open, navigate away and back. iOS shares the code path (no platform branch) but was not run.

### 43.4 Spotlight "small step" before the page change (Android)

React Native's Android `pagingEnabled` snaps with `smoothScrollTo`, a fixed ~250 ms accelerate/decelerate `ObjectAnimator` that ignores the release velocity (RN's own comment: "*waaay* too short"). Offset trace on device: 2.8 dp/ms under the finger, 0.9 dp/ms for the two frames after release, then 4+ dp/ms — the dip is the "step". Android now uses `snapToInterval={height}` + `disableIntervalMomentum` (the OverScroller fling path, which carries the finger's velocity and clamps at the next page); iOS keeps native `pagingEnabled`. Verified on the emulator: continuous offset after release; flick = one page in that direction, no skipping; edges hold; a near-still release springs back below the halfway point and advances past it; comments and playback unaffected. iOS not run (no device).

## 44. Reviews experience, account-wide blocking, account setup (2026-09-23)

Full design: [docs/architecture/reviews-and-account-setup.md](docs/architecture/reviews-and-account-setup.md). Migrations `20260923090000_reviews_helpful_summary_and_list`, `20260923090100_account_setup_prompt_state`, `20260923090200_username_chosen_flag` — all applied to production 2026-09-23 (additive; prod had 2 place reviews and 0 event reviews).

### 44.1 Reviews

- **Read path** — `review_list` (SECURITY INVOKER, keyset pages, star filter, `helpful` / `recent` order, the viewer's own vote, blocked reviewers left out, deleted reviewers anonymised, one-review mode for shared links) and `review_summary` (average + 1–5 counts). Shared row/cursor/summary code in `@abonten/core/reviews/reviewList`; web via `@abonten/services/reviews/reviewListQuery` (actions `getReviewPage`, `getReviewSummary`, `getSharedReview`); mobile calls the functions directly (class A). The old per-surface list reads (`getEventReviews`, `getEventRating`, mobile `useEventReviewsList` / `usePlaceReviewsList`) are gone.
- **Details screens** show the summary and the three most helpful reviews only; "See all" opens `/events/<code>/reviews`, `/places/<slug>/reviews` (web, `ReviewsBrowser`) or `app/(app)/reviews/[kind]/[id]` (app). Web detail + review pages render the public view on the server and swap in the visitor's view after hydration (viewer-keyed queries, `keepPreviousData`).
- **Helpful** — `event_review_helpful` / `place_review_helpful` (PK = one vote per person), cached `helpful_count` kept by trigger, `review_set_helpful` the only write (refuses own review, own listing, blocked pairs, hidden reviews, restricted accounts). Column guards now refuse a client write of `helpful_count`; `review_stamp_edit` forces it to 0 on insert and stamps `edited_at` on content edits.
- **Scale** — partial indexes `idx_*_visible_{recent,helpful,by_rating}`; 10,000-review measurements in the architecture doc (all pages ≤ 8 ms).
- **Sharing** — `…/reviews?review=<id>` links; the web page pins and quotes the review in its link preview; `+native-intent.ts` opens the app Reviews screen with it pinned.
- **Mobile consolidation** — one `ReviewComposerSheet` (add + edit, events and places; replaces `AddReviewSheet` / `PlaceReviewSheet` and adds event-review editing, which mobile lacked), `ReviewCard`, `OwnReviewCard` (now shows the organizer/owner reply), `ReviewActionsSheet`, `useReviewInteractions`; one `invalidateReviewSubject` for every review mutation including organizer/owner replies; persisted under the `reviews` rule (`QUERY_CACHE_VERSION` 2).
- **Web consolidation** — `ReviewListItem` takes the shared row shape; `EventReviewsSection`, `PlaceReviewsSection`, `ReviewsSectionHeader` replaced by `ReviewsPreview` / `ReviewsBrowser`; the organizer's inline reply moved to `OrganizerReplyControls`; manage-page owner replies also refresh the public lists.
- **Moderation fix** — review photo read policies now follow the review's moderation state.

### 44.2 Account-wide blocking

`user_block_set` creates / removes the `conversation_block` row with no conversation that messaging, Spotlight, comments and follows already honoured but nothing let a person create; it also ends organizer follows between the two. Entry: review ⋯ menu. Management: Settings › Blocked accounts (web + app).

### 44.3 Account setup

- **Model** (`@abonten/core/profileCompletion`): name, chosen username, photo, verified email, verified phone — with the reason each helps. Phone is new (Google/email accounts had no recovery prompt); email is framed by what needs it (paying). Bio/website stay optional and unlisted.
- **Reminder** (`@abonten/core/accountSetupPrompt`): card on app Home / web Explore, "Not now" → quiet 7 / 30 / 90 days via `account_setup_prompt_state` (server-side so it holds across devices). Non-dismissible links: app Account tab row, Edit Profile checklist and badge. One-time sign-in notification now uses the same message and opens Settings › Account setup.
- **Contextual**: paying with no email on the account shows "Add your email to pay" with an inline code flow (web `EmailRequiredToPay` in `PaymentMethodSelector`; app `EmailRequiredCard` in `PaymentSection` / `PromotionPaymentSection`) instead of the old post-tap error. Notification / reward email settings link to adding an email.
- **Screens**: app `settings/account-setup` (email/phone finished in sheets with `EmailVerificationForm` / `PhoneVerificationForm`, which Security now also uses; the email form resumes a pending change and confirms an unconfirmed address), web `/settings/account-setup`.
- **Bug fixed**: the app never cleared `username_is_generated` when a username was chosen, so "Choose a username" could never complete from the app. The database now owns the flag (`user_info_username_chosen` trigger); the migration's rule-based backfill repaired 4 production accounts. Profile saves in the app now refresh the checklist (they didn't).

### 44.4 Accessibility fix found by the e2e scan

Red text on its own 10% tint (error banners, the event page's "in progress" notice) read at 3.84:1. Web now has `--destructive-text` (light `0 72% 40%`, dark `0 84% 66%`) mapped through Tailwind `textColor` like `--primary-text`; fills keep `--destructive`. The axe scan now also covers `/events/<code>/reviews` and `/places/<slug>/reviews`, and `e2e/seo.spec.ts` checks both render publicly with their own canonical URL.

### 44.5 Known limits

- Phone verification depends on Hubtel SMS delivery (see the phone OTP work); if SMS is unavailable the phone step can't be completed.
- Admin: global blocks made from reviews appear in the existing read-only Admin › Blocks browser (`/blocks`); reviews are moderated as before (Content, reports). Helpful counts are public data on the review rows.

## 45. Global platform: markets, money, payments, time and locale (2026-09-24)

A country is configuration, not code. Reference: `docs/architecture/global-platform.md`; runbook `docs/admin/markets.md`.

- **Market model** (migration `20260924100000`): `market` (status draft/preparing/ready/live/paused/maintenance, exactly one `is_default` = Ghana), `market_payment_provider` (env variable **names**, settlement currency, accepted currencies, `payouts_enabled`), `market_payment_method`, `market_payout_method`, `market_region`, `market_event` (audit), `market_readiness_run`, `currency`, `feature_flag`, `exchange_rate` / `exchange_rate_config` (+ pg_cron `exchange-rates-refresh` → `/api/jobs/exchange-rates`). All service-role only. `market_transition()` is the only status change; mark_ready/activate/resume need a passing readiness report; the default market cannot be paused. Seeds: GH live; NG, KE, ZA, CI (Paystack), GB, US, FR, DE (Stripe) drafts, everything off.
- **Domain columns** (`…100100`): `event.country_code/timezone/currency` and `place.country_code/timezone` NOT NULL (backfilled from the default market), `ticket_type.currency` equals its event's (trigger), `user_info.country_code/display_currency/locale/distance_unit`; `transaction.paystack_reference` renamed `provider_reference` plus `provider`, `provider_transaction_id`, settlement, provider fee, tax, country; `payment_webhook_event`; payout and payout-account market columns; every `'GHS'` / `Africa/Accra` literal removed from SQL functions (sanity blocks fail the migration if one returns). Credit: one currency per account (`credit_account` unique per user), system ledgers per currency.
- **Time** (`…100200`): reminders, search, digests, weekly and place-visit days in the subject's zone; `phone_otp_state.provider`.
- **Reporting** (`…100300`): `admin_rewards_overview` and `content_admin_overview` take `p_currency` and list the currencies with activity. **Listings** (`…100400`): discovery RPCs return `timezone`, `country_code` and the event's currency. **Home-country guard** (`…100500`): clients cannot write `user_info.country_code`.
- **Code**: `@abonten/core/{money,market,phone,geo,time,units,flags}`; `@abonten/services/payments/providers` (Paystack + Stripe adapters, registry), `chargeInit`, `finalizePayment`, `webhookCore` (`/api/payments/webhook/{provider}/{country}`), `markets/*`, `fx`, `flags`, `geo/locationResolution`, the OTP router (Hubtel / Twilio Verify); Admin › Markets; the market context on web (`useMarketContext`) and app (`MarketProvider`, persisted); Settings › Region & currency.
- **Removed**: `finalizePaystackPayment`, `verifyPaystackPaymentCore`, `submitPaystackChargeOtpCore`, `paystackInit`, `gateway/paystackService`, `gateway/paystackTransfer`, `hubtelOtpClient`, env `PAYSTACK_TRANSFERS_ENABLED`. `/api/mobile/paystack/momo-networks` moved to `/api/mobile/payments/momo-networks`; the old path stays as a re-export for app builds already on phones (exempted in `scripts/check-mobile-api-parity.mjs`) until those builds are retired.
- **Hardening pass** (2026-09-25, migrations `20260925100000`–`…100500`): money columns hold three decimals and every ledger/refund/credit/report function rounds with the row's currency (`currency_minor_units`, `money_round`, `minor_to_major`, `major_to_minor`; a market may only use a currency in the `currency` table); `admin_dashboard_kpis` / `admin_finance_overview` / `admin_platform_analytics` take `p_currency` (console currency switcher); checkout pays with a saved instrument **or** a market-configured method on the provider's page (`payments/paymentChoice.ts`, `GET /api/mobile/payments/options`, web `getCheckoutPaymentOptions`; `checkout.<provider>` flags gate providers); saved cards are bound to the provider account that made them; `payment_orphan_capture` records and auto-refunds money captured after its attempt closed or for the wrong amount; `record_payout_reversal` handles `transfer.reversed`; a refund confirmation that overtakes the refund request is redelivered (503); `market.version` + `market_transition(p_expected_version)` pin activation to the checked configuration; `listing_market_visible()` hides not-live markets' listings from every discovery function and non-live markets refuse checkout and new listings; Weekly weeks, the digest hour, place opening hours and "today/this weekend" search use the local zone; `market.display_config.priceScale` sizes price filters; `market_payment_provider.options` carries per-country provider facts. The unused `markets.browse_abroad` flag was removed. Admin console times are UTC, labelled.
- **Owner decisions still open**: which country opens next and when; counsel and tax sign-off per country; provider accounts (Paystack NG/KE/ZA/CI, Stripe GB/US/EU), Twilio Verify and Open Exchange Rates keys; Paystack transfers still unverified live (F2).

## 46. Full-system adversarial audit (2026-09-25)

Report: `docs/audit/07-full-system-audit-2026-09-25.md` (28 findings, how each was reproduced, rollout order). Branch `audit/full-system-2026-09-25`.

- **Payments**: attempts bound to one charge (`metadata.charge_minor`), claimed before the provider call, never re-referenced; one open attempt per checkout (partial unique indexes); a succeeded attempt whose reference isn't its transaction's is refunded as an orphan capture; basket totals from the server's preparation; `computeCheckoutFee(…, currency)`.
- **Data API guards** (migrations `20260925110000`–`110800`): `guard_listing_market_columns` (event/place: featured, currency, country, zone, publish/archive dates are the service's; no direct client INSERT); `create_event`, `create_place`, `issue_free_ticket` service-role only (services call them with the service client and check `isAccountRestricted`); attendance INSERT revoked; tickets: clients only `active ↔ used`; payout_account client writes revoked; booking transitions; promo codes organizer/staff-only; attachment delete own-only; place self-review refused; ticket price precision; text length limits; analytics throttle; payout currency/precision/restriction checks.
- **Abuse**: restricted accounts refused on every Server Action (middleware checks `next-action` POSTs on public paths too); OTP per-country hourly ceiling + no codes for draft/preparing markets; listing-market and market-context point lookups rate limited.
- **Global**: provider variable-name allowlist (`providerEnvNameProblem`), exchange-rate app id / URL allowlist, `marketForPhone` (shared calling codes), `formatMoney` on every money display, payout accounts filtered by currency in both withdraw screens.
- **Other**: uploads from memory (no temp files named by the client), image type sniffed from bytes; event page uses stored coordinates; `userFacingError` for database errors; check-in conditional update + multi-date rule; accessibility fixes (success colour, stepper/close/profile names, list semantics, Weekly skeleton).
- **Rollout**: deploy web + admin first (new code runs on the old schema), then apply the nine migrations, then advisors.

### 46.1 Production gate (2026-09-25)

Report: `docs/audit/08-production-gate-2026-09-25.md`. Branch `audit/production-gate-2026-09-25` (on top of the audit branch).

- **Live defect the deployment fixes**: since 2026-09-25 06:13 UTC production `create_event` (SECURITY INVOKER, reads the service-only `currency` table) fails for any organizer session; `main` calls it with the user's client. The branch calls it with the service role. Code goes first.
- **Staff Data API powers** (`20260925110900`): `user_info` / `place` updates are owner-only; staff read policies use `admin_has_permission('…')` (support.view, users.view, reports.view, claims.view, events.view), not `is_admin()`; the guard triggers have no `is_admin()` bypass. Legacy web `/admin` claims page removed (Admin › Claims).
- **Restricted accounts** (`20260925111000`): `get_event_attendee_contacts` refuses them.
- **Discovery** (`20260925111100`): market visibility is `x.country_code <> all ((select public.hidden_listing_countries())::text[])` — read once per query. `listing_market_visible()` still exists but must not be used per row in new discovery SQL.
- **Phone codes** (`20260925111200`): `phone_otp_claim_send` checks and records every send under a lock before the provider (1/min per number across purposes, 5/h and 10/day per number, 10/h per address); `phone_otp_take_attempt` spends verify attempts atomically. `sendPhoneOtpCore({ …, ipAddress })`.
- **Geocoding** (`20260925111300`): public location pages resolve through `@abonten/services/geo/placeNameGeocode` — market regions, then `geocode_cache`, then Google within 20 per address / 10 min and 300 / hour.
- Promo codes that exist but can't be used answer **409**, never 401.
- **Rollout — DONE 2026-09-25** (record in the report §7.1): merge `8e0103c2` deployed; `111200`/`111300` applied *before* the code went live (the code calls `111200`'s functions — phone sign-in would otherwise break in between); then `110000`…`111100` in order; advisors led to `20260925111400` (revoke client EXECUTE on the analytics throttle trigger function). 15 migrations in all, live. Two production smoke tests (12/12, 11/11) and Admin › Claims passed; all test rows removed.

### 46.2 Incident recovery and final release gate (2026-09-25)

Report: `docs/audit/09-incident-recovery-and-release-gate-2026-09-25.md`. Branch `gate/final-release-2026-09-25`.

- **Incident 1 — event creation** 06:15:57 → 17:24:52 UTC: `create_event` (INVOKER) began reading service-only `market`/`currency` in `global_markets_domain_columns`; the apps called it as the organizer. Fixed by the gate code (service-role call). No failed request observed; no data or money affected. The 22–25 Sep gap was inactivity (no `create_event` call in the API log).
- **Incident 2 — organizer dashboard** 08:51:08 → 18:27:26 UTC: `default_market_currency()` (INVOKER, reads `market`) inside the sales timeline. Fixed by `20260925111500` (the three `default_market_*` helpers are SECURITY DEFINER), applied live. Rule: a client-callable function never reads a service-only table with the caller's rights (`session-rpc-reachability` test).
- **Fixes**: restricted organizer's edit → 403; Admin event detail shows market + zoned start; push tokens Expo-shaped, ≤ 10 per account (`20260925111600`); search ranking capped at `greatest(p_limit, 1500)` matches per branch (`20260925111700`, 2.6 s → 115 ms, results unchanged below the cap); readiness `utc_calendar` blocks activating a non-UTC+0 market until four UTC calendars are local; replaced/abandoned images destroyed only via `destroyAssetIfUnused` (one organizer could delete another's image); `place_is_open_now` works for signed-out visitors again (`20260925111800` — its dead fallback called `default_market_timezone()`, which visitors may not execute). Deployed 2026-09-25: code 20:15 UTC (`be928ad7`), then 111600–111800 at 20:19–20:22; production smoke 32/32 (report 09 §12).
- **Production Paystack is in TEST mode** (2026-09-25 evidence: production transactions verify as `domain: test` with the test key; production accepts test-environment webhooks). No real money can be collected, and Paystack test cards would buy real tickets — set live keys before selling real tickets (founder).
- **iOS blockers** (not web): paid promotions / Spotlight boosts via Paystack (Guideline 3.1.3(g)); Google sign-in without an equivalent private-email login (4.8).
- **Production smoke tool**: `scripts/release/production-smoke.mjs` (throwaway accounts, no payment, cleans up).

### 46.3 Live Paystack cutover safety (2026-09-25)

Report `docs/audit/10-live-paystack-cutover-2026-09-25.md`; procedure `docs/finance/paystack-live-cutover.md`.

- **Audit**: production web + admin run Paystack **test** keys (classified from production's own behaviour, never by reading a key; all 57 production transactions verify on the test account with matching amount, currency and state). `PAYSTACK_SECRET_KEY` and `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY` are single variables shared by Production **and Preview**, and previews use the production database. The mobile app holds **no** Paystack key (hosted checkout page) — no EAS change or build is needed for the switch (report 09's EAS instruction was wrong).
- **Test/live separation** (`payments/providers/keyMode.ts`): an account whose keys mix modes, or contradict the new `PAYMENTS_MODE` variable, is refused; a signed webhook whose `domain` is the other mode is acknowledged and ignored; the `paystack` health check reports each key's mode, the declared mode and unsettled charges.
- **Payment reconcile sweep** (`reconcilePaymentAttemptsCore`, `POST /api/maintenance/payment-reconcile`, pg_cron `payment-reconcile` */5, migration `20260925120000`): open charges 35 min–2 days old are verified and finished through `finalizePayment`; never-started attempts are cancelled after 1 h (a group's uncharged members are kept). Fixes a lost-settlement gap (production held two test-mode charges "success" at Paystack, "initiated" here, since August) and abandoned payments holding tickets indefinitely. `payment_webhook_event.reference` links each delivery to its payment.
- **Test-suite guard**: the integration suites refuse a non-local database and a live Paystack key.
- **Final verification (same day)**: `PAYSTACK_WEBHOOK_SECRET` must equal `PAYSTACK_SECRET_KEY` (Paystack signs webhooks with the secret key) and the registry refuses a different value; a malformed key is refused under `PAYMENTS_MODE`; a live key is refused when `VERCEL_ENV` ≠ `production`; the sweep and health row cover `fulfillment_failed` (`20260925121000`); the admin refund moves money only (tickets stay active) — the buyer's Cancel ticket is the path that cancels and refunds. The new smoke check found on production that Paystack's `verify` answer for a never-opened hosted page (`authorization: {}`) failed the strict parser and left abandoned attempts open; fixed in `paystackApi.ts` (`d07b8a09`) — every payment test simulates Paystack, so shapes like this only show up against the real API. Runbook `docs/finance/paystack-live-cutover.md` 1.1 has the 13-step sequence and the record chain for the GH₵1.05 test.
- **Risks closed (same day, `docs/audit/10…` §10)**: previews have their own Supabase project **Abonten Preview** (`qasxtirvfbreygsqwwat`, eu-west-3, schema replayed with `supabase db push --db-url` — fine for a fresh project; still never against production) and the production URL/anon/service-role variables are Production-only; `@abonten/core/env/productionProject` makes both apps refuse a preview/development deployment on the production project; Admin › Finance → Refund cancels the order's tickets first (`cancelTicketsForTransactionCore`); attempts become `refunded` with their transaction; Paystack's verify parser is tested on the four real shapes (card success, momo success, reversed, failed, plus abandoned).
- **Live switch and the first live transaction are the founder's steps** (keys only in the Paystack dashboard); until then production is not ready for paid sales.

## 47. Limitations, risks and deferred items audit (2026-09-26)

Report: `docs/audit/11-audit-2026-09-26.md`. Branch `fix/audit-2026-09-26`.

- **Draft clean-up destroyed live flyers** (`20260926100100`): `cleanup_expired_drafts()` queued an expired draft's flyer without checking whether the published event used it; 14 of 23 production flyers were gone (13 from the pre-2026-09-04 expiry function, "The Dog" from this path). Now it queues only unreferenced images, and `drainCloudinaryCleanupQueueCore` re-checks `isAssetInUse` before destroying (images only).
- **Image placeholder**: `@abonten/core/cloudinaryUrl` adds `d_branding:image-fallback.png` to every non-lossless image and `d_<default avatar>.jpg` to avatars, so a missing asset renders a neutral placeholder instead of a broken image. QR codes (`lossless`) never get one.
- **Scheduled jobs** (`20260926100000`): `cron_health()` (service role) reads the newest 5,000 `cron.job_run_details` rows; health key `cron` is down when an active job's latest run failed or a run is stuck over 30 minutes. `purge-cron-run-details` (03:41) keeps 14 days (the table held 190,604 rows / 43 MB on a 500 MB plan). Client EXECUTE revoked from seven trigger functions.
- **Local calendars** (`20260926100200`): `getDashboardPeriodRange` / `getTransactionPeriodRange` / `filterEventsByWindow` take a zone; web reads the visitor's from the `abn_tz` cookie (`apps/web/src/utils/requestTimeZone.ts`, written by `LocaleProvider`), mobile passes the device zone (`@abonten/api-client` appends `tz`); fallback `calendarZoneOrDefault()` = default market. `get_organizer_sales_timeline(…, p_timezone)` and `get_organizer_dashboard(…, p_timezone)` bucket by that zone (`calendar_zone()` validates). Promo codes: `@abonten/core/promoExpiry` — stored as the picked calendar day in the event's zone, end at midnight there. `rewards_run_monthly_rebates` counts each event's settle time in its own zone; the place-visits month waits until it is over in every zone. Readiness `utc_calendar` removed. Admin date ranges stay UTC (staff reports across markets).
- **Reward notices** (`20260926100300`): `public.money_text(minor, currency)` replaces the literal "GH₵" and `/ 100.0` in seven reward functions.
- **Money scale** (`20260926100500`): `public.currency_scale(currency)` (10 ^ minor units; missing = default market's, unknown raises) replaces every fixed `* 100` in the reward evaluators, `_reward_event_rebate_basis`, `_reward_loyalty_events`, `_reward_commit_budget` (which now counts only the default market's currency), `content_campaign_activate_from_checkout` and `credit_reconciliation_checks` (the last two use `major_to_minor`). Unchanged for two-decimal currencies; fixes XOF (Côte d'Ivoire).
- **Date-window feed** (`20260926100400`): `get_events_in_window` takes each event's earliest in-window start from `idx_event_starts_at_discoverable` / `idx_event_occurrence_starts_at` and aggregates price and dates only for the page — 378 → 62 ms at 50 km on 100,000 events, identical results (`scripts/perf/discovery-window-perf.sql`).
- **Alerts** (`20260926100600`): after each health run, `health_escalate_failing(keys, 3)` opens an incident (`health.<key>`, high) for a check that failed 3 runs in a row, and `escalateAndAlertCore` emails every new open incident once (`incident.alerted_at`; claim → send → release on failure) to the active super-admins from the Abonten Monitoring sender — production only. Found because the Weekly check had been red for five days unseen (Weekly is on for audience `all` since 2026-09-18; no edition for the week of 2026-09-21).
- **iOS App Review**: promotions are not sold in the iPhone app (`apps/mobile/src/lib/storePolicy.ts`, decision D6); Sign in with Apple via `expo-apple-authentication` + `signInWithIdToken` (`ios.usesAppleSignIn`); app-level privacy manifest. Founder steps: `docs/mobile/08-phase-6-release-prep.md`.
- **Smaller**: server ticket PDFs pre-fetch images and redraw a missing QR; smoke-test accounts use Resend's test inbox; admin refund revalidates the transactions list; review modals refresh My Events' tabs; vitest 4.1.11.


## 48. Brand identity refresh (2026-09-26)

Branch `feat/brand-identity-refresh`. The redrawn identity from the brand workspace (outside this repo) replaces the old logo wherever the app draws it. Nothing about product names, URLs, package ids, store listings or legal names changed.

- **Masters**: `apps/web/public/assets/images/brand/` — the A mark in three weights (`abonten-mark` Hero ≥ 64 px, `-small` 25–63 px, `-micro` ≤ 24 px), the `logotype` (ABƆNTEN with the mark as its A), the `wordmark` (plain A), the `stacked` lockup, each in `-light` (ink + deep mint `#147566`) and `-night` (white + mint `#4FD9C4`), plus mono-white Small/Micro. Outlined, flat SVG — no masks or fonts. `favicon.ico` (`apps/web/public`, also `apps/admin/src/app`) holds hand-drawn 16/24/32 px pixels, so it is committed, not generated; `favicon.svg` and `apple-touch-icon.png` sit with the masters.
- **Generated**: `node apps/web/scripts/gen-brand-assets.mjs` → the email tile, ticket-PDF logo and web-push icon/badge PNGs; `node apps/mobile/scripts/gen-brand-assets.mjs` → `apps/mobile/assets/{icon,adaptive-icon,splash-mark,notification-icon,favicon}.png` and `packages/ui-native/src/primitives/brandPaths.ts` (`BRAND_MARK`, `BRAND_WORDMARK` path data). Re-run both after changing a master.
- **Web**: the header shows the Small mark (theme-aware), the sign-in screen the stacked lockup, the landing page the white logotype; favicons via `metadata.icons` in `app/layout.tsx`; `config/brandAssets.ts` points emails and ticket PDFs at the PNGs served by this app (`ABONTEN_LOGO_EMAIL_TILE_URL`, `ABONTEN_PDF_LOGO_PATH` for the browser, `ABONTEN_PDF_LOGO_URL` for the server) instead of the old Cloudinary logo; `push-sw.js` uses the PNG icon + badge. Admin: favicon files in `src/app/` and `BrandMark` in the sidebar.
- **Native**: `AbontenLogo` picks the weight by `size` and draws the blade in mint (dark) or `brandColors.mintDeep` (light); `AbontenWordmark` draws the ABƆNTEN wordmark (screen readers hear "Abonten"); `BrandedSplash` draws the Hero mark. The app icon, adaptive icon, native splash and notification icon change only with a new native build (EAS), not an OTA update.
- **Spelling rule**: the Ɔ appears only in drawn artwork; live text, store names and screen readers say "Abonten"; code, URLs and handles "abonten"; legal "Abonten Hub Ltd". `generateSlug` now folds Ghanaian letters (ɔ ɛ ŋ ɖ ƒ ɣ ʋ) and accents instead of dropping them ("Abɔnten Night" → `abonten-night`); existing stored slugs are untouched.
- **Sign-off**: `@abonten/core/brand/signOff` — the homepage credit line ("Entertainment Department, Earth Branch", no office or city line: on planet Earth, Abonten is the entertainment department) and "Compiled by the Entertainment Department, Earth Branch" at the end of an Abonten Weekly edition (web and app). Never on money, tickets, checkout, support, legal pages or errors.
- **Palette**: `brandColors` gains `mintDeep` (`#147566`) and `night` (`#121410`), so Tailwind has `mintDeep` / `night` in every app.
- **Not changed**: the BIMI logo (`abonten-bimi-logo.svg`, tied to the mail domain's BIMI record), the old logo files in `public/assets/images` (kept for links outside the app), Open Graph images, store screenshots. The name has an unresolved trademark question (the brand workspace's clearance request); the A symbol has a close registered US look-alike in event ticketing.

## 49. Web navigation, event page and translations (2026-09-27)

Branch `feat/web-navigation-polish`. A UI/UX pass on the public web surfaces.

- **Header** (`components/organisms/Header.tsx`): from `lg` (1024 px) the ABƆNTEN logotype, `DesktopPrimaryNav` (Explore; Abonten Weekly and Spotlight behind `useWeeklyProgram` / `useContentProgram`, the same rule as their nav links), `HeaderSearchLink` (a link to `/search` shaped like a field; round button below `xl`), and on the right either `ManageMenu` + Create + Messages + `NotificationBell` + `AccountMenu` (profile, My Tickets, transactions, rewards, field work, settings, help, sign out — sign out left the bar), or Sign in / Sign up. Below `lg` the menu sheet, the Small mark, and Messages + notifications when signed in. Logo colourways are both in the HTML and picked by `dark:` classes (no theme flash).
- **Breakpoint**: phone chrome (bottom bar, menu sheet) now runs up to `lg`, not `md` — tablets had neither the bottom bar nor the desktop links. Fixed elements that clear the bottom bar (toasts, the place prompt, upload status, Spotlight and Messages heights) moved to `lg:` too.
- **Event page** (`app/(pages)/events/[eventCode]/page.tsx`): one grid; `aside#tickets` (price, dates, `EventDateSelector`, capacity, Share, Website, Report) sits after the organizer on phones and is `lg:sticky` in the right column. Sections: About this event, When and where, Good to know. Organizer stars only when `totalRatings > 0`; attendance chips only when someone is going; `website_url` with or without a scheme.
- **Dates**: `formatFullDateTimeRange` / `getEventCardDateTime` treat a range under 24 h that ends by 06:00 as one night (one date, no "+1 date").
- **Explore**: empty curated rows hidden (not only under filters); `NoEventsInLocation` names the area (`utils/locationLabel.ts`; "your area" for coordinates) and offers Change location / See places.
- **i18n**: `scripts/check-i18n.mjs` (`npm run check:i18n`, CI) fails when any catalog's keys differ from English — next-intl has no fallback locale here, so a missing key shows its path.
- **Image placeholder**: Cloudinary's `branding/image-fallback` still shows the old logo; `apps/web/scripts/upload-image-fallback.mjs` replaces it in place with the new-brand PNG (founder step — needs the Cloudinary credentials).
- **Transaction summary** (migration `20260927015944`): `get_user_transaction_summary` had returned no row when nothing was paid in the period (`money_rows CROSS JOIN counts` since 20260924100100); `money_rows` now carries a zero row in `default_market_currency()`. Pinned by `transaction-summary.integration.test.ts`; the web tiles also treat an empty answer as zeros.
- **Profiles** (`userAccount/organisms/ProfileDetails.tsx`): one responsive header (was two per-breakpoint copies); `ProfileFollowerCount` reads the Follow status query; `ProfileHighlightsSection` hides an empty Highlights row from visitors. **Titles**: route-group layouts that set a title restate `template: "%s | Abonten Hub"` (a nested string title drops the root template for its pages).
- **Explore area** (`utils/exploreArea.ts`, `hooks/useExploreHref.ts`, `components/atoms/RememberExploreArea.tsx`): the last `/explore/<area>` visited (with lat/lng for coordinates) in localStorage `abn_explore_area`; Header, MobileNavBar and AuthModal/GoogleAuthButton use it instead of the removed `useGetUserLocation` (which asked for the position on every page load). `/explore` and `/events` render `events/organisms/ExploreAreaChooser.tsx` (market cities from `getMarketContext` → `PublicMarket.regions`).
- **Link previews and homepage weight**: `app/layout.tsx` sets a default `openGraph`/`twitter` card (`/assets/images/brand/og-default.jpg`, 1200×630, drawn by `apps/web/scripts/gen-brand-assets.mjs` from the logotype and `landing-hero.jpg`); pages with their own images (events, places, Weekly) override it. The homepage photo is `public/assets/images/landing-hero.jpg` (2400 px) rendered with next/image (`sizes` accounts for the cover crop); the 5760 px `landingpageBackgroound.jpg` is no longer loaded.
- **Event forms** (`EventUploadFormFields`, `EditEventFormFields`): visible `FormLabel`s for name, description, capacity and website. Manage pages for one event/place title the tab with its name.

## 50. CI integrity and text-message monitoring audit (2026-09-27)

Branches `fix/ci-green-2026-09-27` (PR #3, merged `fb460a95`) and `fix/otp-send-monitoring`.

- **CI was red unnoticed**: "Typecheck, lint & build" failed on every push to `main` from 2026-09-25 to 2026-09-27 while Vercel kept deploying. `packages/types/src/database.types.ts` is generated code and is now in `biome.json`'s ignore list; web and admin `typecheck` run `next typegen && tsc --noEmit` (`next-env.d.ts` is generated and gitignored). `npm run lint:ci` is the one lint command for CI and the Lefthook pre-push hook. Workflows use the Node 24 action majors. Details: `docs/development/ci.md`.
- **CI never touches production**: `build-and-e2e-web` used the production project with the legacy anon key disabled on 2026-09-04 (38 refused reads per run; the listing checks skipped). It now starts its own stack (`test:db:up`), seeds one organizer, event and place (`scripts/test-db/seed-e2e.mjs`), builds against it and requires the listing checks (`E2E_REQUIRE_CATALOGUE`). `build-admin` gets fake database values. The Supabase GitHub secrets were deleted.
- **Contrast**: the first seeded run failed axe on white "FEATURED" text over the mint fill (1.74:1). Fourteen literal `bg-mint` / `text-mint` uses now use `bg-primary` + `text-primary-foreground` or the accessible `text-primary`; decorative mint is unchanged.
- **Preview database**: `20260927015944_transaction_summary_zero_row` was missing there and is applied; all 456 public functions match production apart from whitespace and comments.
- **Abonten Weekly**: the only published editions were two agent-made "Staff preview: this week" test editions, public since the audience was set to everyone; both were unpublished through `weekly_edition_transition` (audit actor: system). The `weekly` check stays red until a real edition is published.
- **Text-message codes** (`packages/services/src/profile/otpSendMonitoring.ts`): a send the provider refuses (or that throws or times out) is recorded as an `OtpSendFailed` error event (provider, country, reason, the provider's words with phone numbers masked); the new `otp` health check is down when every send attempted in the last 30 minutes (rows in `phone_otp_send_log`) was refused, so an unpaid Hubtel account now opens an incident instead of hiding behind the green `hubtel` reachability probe. Both providers return a `detail` on failure and never throw into the send path.

## 51. Marketing collateral, QR short links and the floating tab bar (2026-09-28)

Branches `feat/qr-short-links` and `feat/mobile-tab-active-indicator`.

- **QR short links** (`packages/core/src/brand/qrLinks.ts`, `apps/web/src/app/go/[code]/route.ts`): printed QR codes open `abontenhub.com/go/<code>` (307, `Cache-Control: no-store`, unknown code → `/`), never a page directly, so a destination can move without reprinting. Codes: `discover`, `akwaaba`, `organizers`, `places`, `owner`, `tickets`, `app`. `/go/app` routes by User-Agent to the App Store / Google Play once `APP_STORE_LISTINGS` has the listing (Android follows `ANDROID_APP_LISTED`), else the website. Runbook: `docs/operations/marketing-collateral-and-qr-links.md`.
- **Collateral** lives in the brand workspace (`Desktop\Abonten-Brand\07-collateral`, generated by `src/collateral/`, not in this repo): 10 print pieces, 5 stickers, 11 digital, an apps edition of 5 held until both stores list the app, and per-place / per-event kits that refuse a listing whose page is not live. Print files are CMYK with fixed brand builds, text outlined, trim/bleed boxes and a CutContour die line on stickers; every QR is decoded in preflight.
- **Floating glass tab bar** (`apps/mobile/src/components/app/GlassTabBar.tsx`, `TabBarIcons.tsx`): replaces react-navigation's bar through `tabBar`. iOS 26 Liquid Glass (`expo-glass-effect`), older iOS the system chrome material and Android 12+ a real blur (`expo-blur`, new native dependency; each tab screen except Spotlight is wrapped in a `BlurTargetView` via `screenLayout`). The selected tab sits in a translucent pill that springs between tabs, glyph filled mint (UI mint on light, brand Mint on dark; label in `primary-text`). Screens behind it use `useTabBarListPadding()` / `useTabBarOverlap()`. Needs a native build for the blur; binaries without the module get a translucent tint.

## 52. App Review sign-in (2026-09-29)

Branch `feat/app-review-sign-in`. Apple rejected the first external TestFlight review (0.2.0 (6)) under Guideline 2.1(a): no demo account. Abonten signs people in only with one-time codes, so one configured number now signs in with a fixed code and no text message.

- **Provider** (`packages/services/src/profile/otpProviders/appReviewOtpProvider.ts`): on only while `APP_REVIEW_PHONE_E164` and a six-digit `APP_REVIEW_OTP_CODE` are set (Vercel Production); the check is timing-safe and each request/check is logged without the code. Six digits because the app's code boxes are sized for at most six on a phone; the server already tells the app the code length, so no new app build was needed.
- **Routing** (`otpRouter.routeOtpForPhone(phone, { purpose })`): only `purpose: "sign-in"` reaches App Review; a phone change and the Field Ops owner's consent (which routes without a purpose) go to the market's provider. Existing limits apply (5 guesses a code, 10 codes a day per number). `getOtpProvider("app_review")` resolves it for the pending-code check; no market can select it (`market.otp_provider` keeps its own check). Type: `OtpSenderCode` = `OtpProviderCode | "app_review"`.
- **Migration** `20260929095305_phone_otp_state_app_review_provider`: `phone_otp_state.provider` check widened to `('hubtel', 'twilio', 'app_review')`.
- **Tests**: `appReviewOtpProvider.test.ts` (unit), `app-review-sign-in.integration.test.ts` (texts nothing, fixed code only, replay refused, guess limit, sign-in only, off when unset). Runbook: `docs/deployment/mobile-eas.md` "App Review sign-in".
- **Sample content** (data, not code): production had no upcoming events, so the demo account ("Abonten Events") organizes eight sample events (10 Oct – 21 Nov 2026, five free, three paid; descriptions say they are samples) and holds one free ticket. They must be removed before live Paystack keys (`docs/finance/paystack-live-cutover.md` prerequisite) and before public launch.

## 53. Phone sign-in codes over Hubtel's SMS API (2026-09-29)

Branch `fix/phone-otp-hubtel-sms`. With the Hubtel account topped up, a live test showed the SMS API delivering (a plain text through `sms.hubtel.com/v1/messages/send` reached the founder's phone in 6 seconds, sender `Abontenhub`, status lookup `"Delivered"`) while Hubtel's separate OTP product, which production used, answered sign-in sends from the emulator with success (`"0000"` and a requestId, recorded in `phone_otp_state`) and delivered nothing. Phone sign-in in Ghana was down with every check green: the `otp` health check only sees refusals.

- **Provider** (`packages/services/src/profile/otpProviders/hubtelOtpProvider.ts`, still code `hubtel`, so no market or database change): a six-digit code from `node:crypto.randomInt`, texted through the SMS API (POST, Basic auth, `From` = `HUBTEL_SMS_SENDER_ID`, `ClientReference` = the send's random handle). `phone_otp_state.request_id` holds the random handle and `prefix` holds `h1.` + HMAC-SHA256(`request_id:code`) under `deriveSigningKey("phone-otp:v1")` (derived from the service-role key), so the table never holds a usable code; the check is constant-time. Expiry (5 minutes, `PENDING_OTP_TTL_MS`, also the wording of the text), the 5-guess budget, the 60-second cooldown, the send caps and single use are unchanged (`phoneOtpStore`, `phone_otp_claim_send`). A code still pending from the old product (no `h1.`) is refused as expired. The message is plain ASCII, one GSM-7 segment. Refusals carry Hubtel's HTTP code, numeric `status` and `statusDescription` into `OtpSendFailed` (status 12 = "Payment required on account"). Never logged: the code or the message body.
- **Code length** 4 → 6 on the wire; the apps already take `codeLength` from the send response, so installed apps need nothing. `DEFAULT_PHONE_OTP_CODE_LENGTH` is 6 and the Field Ops owner-code screens use it instead of a literal 4.
- **Health**: the `hubtel` reachability probe now pings `sms.hubtel.com`. It still cannot see a send that is accepted and never delivered; only a real handset (or Hubtel's status lookup, whose body contains the message text — never log it) can.
- **Keys**: production's `HUBTEL_API_CLIENT_ID/SECRET` only worked with the old OTP product — the first live send after the deploy was refused by the SMS API with HTTP 400, status 100 "Provided ClientId could not be found". With the founder's approval they were replaced (Production and Preview, by a script, values never displayed) with the pair from `apps/web/.env.local` that had delivered the morning's test, and production was redeployed. The founder then signed in by phone on the emulator against production (13:36 UTC): code received, entered, session created, pending code consumed.
- **Env**: `HUBTEL_SMS_SENDER_ID` (Hubtel-approved, ≤ 11 characters; `Abontenhub`) on the web project for Production and Preview; declared in `turbo.json` and the boot env check's recommended list. Without it the provider reports itself unconfigured and phone sign-in answers "Text-message codes aren't available right now".
- **Checked by hand (2026-09-29)**: phone sign-in on the emulator (13:36 UTC) and on abontenhub.com (14:00 UTC) against production; the three Field Ops owner code screens (business wizard, event organiser step, online consent page) on the local stack with real texts. The `OtpSendFailed` group from the 13:25 key refusal was marked resolved (audited as a system action); the superseded local branch was deleted.
- **Superseded**: the unmerged `feat/hubtel-sms-otp` branch (2026-09-20) built the same idea before the market/provider refactor, with new columns and a staged migration; this change fits the existing `OtpProvider` seam instead and needs no migration.
- **Tests**: `hubtelOtpProvider.test.ts` (unit: request shape, HMAC only, wrong/other-send codes, legacy handle, unfunded account, refusing status, network failure, sender ID rules, message length); `hubtel-sms-sign-in.integration.test.ts` (real send path with the SMS API stubbed: sign in once, table never holds the code, wrong code 401, replay refused, expiry, legacy pending code).

## 54. A double-tapped Pay opens one charge (2026-09-29)

Branch `fix/payment-double-tap-race`. CI's `payment-attempt-reuse` "a double-tapped Pay opens one charge, not two" failed once on main (2cf36409) and passed on re-run. The race was real: a request that lost `claimAttempt` got a 409 marked `stale`, and the ticket core then cancelled the attempt the winner was still opening a provider page for and opened a second page (the promotion core instead came back round and `retireAttempt`ed the winner's claim). Money stayed safe (a payment on the cancelled attempt is refunded as an orphan capture) but the buyer could get two checkouts and a refund wait.

- **`chargeInit.ts`**: a lost claim, or a claim still without a page (`metadata.claimed_at` under 45 s old), waits up to 12 s (250 ms polls) for the winner's page and returns that same page (`awaitClaimedCharge`); if the attempt closes meanwhile the answer is `stale` (start again), and if no page appears it is a new `busy` 409 that callers must not cancel on. A claim with no page after 45 s is abandoned and retired as before. A provider error after the claim retires the attempt at once (reference kept), so a retry never waits on a dead claim. `recordInit` only records a page on a still-open attempt; otherwise `stale`.
- **`createMultiCheckoutPaymentAttemptCore.ts`**: the payment group is derived from the member attempts' ids (sha-256, UUID-shaped), not random per request, so concurrent requests for one order land in one group whatever order their writes arrive in (finalizePayment fans a payment out by the primary's group). With nothing started, the primary is the attempt with the lowest id, not the first session sent. A 409 from the upsert (another request inserting the same attempt) or a `busy` charge answer returns 409 without cancelling shared attempts.
- **`createPromotionPaymentAttemptCore.ts`**: retries only on `stale`, never on `busy`.
- **Tests** (`payment-attempt-reuse.integration.test.ts`): a slow provider with staggered taps (fails on the old code every time), a double tap for two events sent in different orders (one charge, one group), and a provider error followed by a successful retry. Full suite 751 passed.
- Not changed: the credit paths (`startCreditPayment`, promotion credit) start fresh attempts after cancelling open ones, by design. Their double-tap behaviour was reasoned about (the loser's charge meets a cancelled attempt and fails) but not re-tested in this change.


## 55. Launched cities and "Tell me when it launches" (2026-09-30)

Branch `feat/area-launch-coming-soon`. The owner's scenario: someone in Kumasi sees an Abonten advert and opens the app before anything is listed there. Instead of an empty screen (or a Bolt-style wall, which would block ticket sales for events elsewhere, the organizers who would bring supply, shared links and App Review), Explore now says "Abonten isn't in Kumasi yet", offers the nearest launched city and a notice when Kumasi launches. Nothing is blocked anywhere in a live market. Full write-up: `docs/architecture/global-platform.md` §1a; runbook: `docs/admin/markets.md` "Launch a city".

- **Migration `20260930100000_area_launch_waitlist`**: `market_region.launch_status` (`launched` | `coming_soon`, default launched) + `launched_at`; `market.coverage_mode` (`everywhere` | `launched_areas`, default everywhere) for points outside every listed city; `area_waitlist` (service role only; account + city or ~1 km cell + area name; unique per person per area); `area_waitlist_notify(region)` (one `area_launched` notice + queued push per person, rows deleted as the claim), `area_launch_overview(country)` (waiting / upcoming events / places per city), `area_waitlist_outside(country)`; `_area_distance_km`; `anonymize_deleted_account` also deletes the person's rows (md5-guarded replacement of the 20260915100200 body). Defaults change nothing.
- **Rule** `@abonten/core/market/coverage` (`areaCoverage`, nearest launched city, waiting-list key) + copy `coverageCopy`; 13 unit tests. `PublicMarket` carries `coverageMode` and each region `launchStatus` (optional on the wire, so a context cached before today reads as open).
- **Services** `markets/areaWaitlistCore` (status / join / leave; join recomputes coverage and answers 409 where Abonten is open) and `admin/markets/areaLaunchAdminCore` (overview, launch / coming soon with optional notify, notify again, coverage mode; `markets.view` / `markets.manage`, audited). Transports: web actions `getAreaWaitlistStatus` / `joinAreaWaitlist` / `leaveAreaWaitlist`, mobile `GET|POST|DELETE /api/mobile/markets/waitlist` (`api.markets.waitlistStatus|joinWaitlist|leaveWaitlist`), admin actions `setRegionLaunch` / `notifyRegionWaitlist` / `setMarketCoverageMode`.
- **App**: `AreaCoverageCard` under the location switcher on Explore (folds to one line; after joining shows "We'll tell you…" with Stop waiting), an honest empty state with "Browse <city>", signed-out join finished after sign-in, the launch notice (`kind: "area"`) opens Explore on that city. **Web**: `AreaCoverageNotice` on `/explore/<area>` and `/events/location/<area>` (signed-out join returns with `?joinWaitlist=1`); the area chooser tags coming-soon cities. **Admin**: Markets › a country › Cities and launch.
- **Verified**: 7-test integration suite (`area-launch.integration.test.ts`) and the full integration suite (758 passed) on a clean local replay; typecheck (11/11), unit tests; on the local stack in a browser (web signed-out → sign-in → auto-join; admin launch with notify) and on the Android emulator (Kumasi card, sign-in round trip, launch notice → Explore). iOS not run.

### 55.1 Browse fallback, waiting-list and fallback-area fixes (2026-09-30)

Branch `feat/browse-fallback`. The first version always offered the single geographically nearest launched city ("Browse Cape Coast", 180 km, from Kumasi — before Accra at 200 km). Audit findings fixed in this pass: that city could belong to another country or to a market in maintenance; a duplicated city row would be offered twice; with location unavailable the app's fallback area was the market's first *active* city even when that city was coming soon ("Abonten isn't here yet" for someone whose position is just unknown); and outside every listed city a second waiting-list row could be created by joining from a spot more than ~1 km away (notices were already sent once per person).

- **Migration `20260930120000_browse_fallback`**: `market.browse_fallback` (`choose` default | `nearest` | `most_active` | `fixed`), `browse_fallback_region_id` (FK, `on delete set null`), `browse_fallback_limit` (2–5, default 3); `market_region_activity(country?)` (upcoming published events + published places per city, discovery visibility rules); `area_launch_overview` now reads its counts from it (md5-guarded replacement).
- **Rule** `browseSuggestions` in `@abonten/core/market/coverage` (only active launched cities of a live market, own country first, never the current city, duplicates once, one city → no label, none → section hidden, stale fixed city → nearest). `AreaCoverage.browse` replaces `.nearest`. Copy "Explore what's happening elsewhere" with "Nearest" / "Most listings" / "Suggested" labels; Admin wording in `BROWSE_STRATEGY_COPY`. 25 unit tests in `coverage.test.ts`.
- **Services**: `markets/regionActivity` (5-minute cache, isolated from the market config so a failing count cannot affect payments or listings) attaches `activity` to launched cities in the public market context; `setBrowseFallbackAdminCore` (markets.manage, refuses a city that isn't launched, audited `markets.browse_fallback`); `rowsForPoint` makes join/status/leave agree with `area_waitlist_notify` about what "this area" is, so a second row for the same area is never created.
- **UI**: app `BrowseElsewhereList` in the card, moved into the empty state when the list is empty; web panel list; Admin › Markets › Cities and launch › **Browse fallback** (radio choices, cities-to-show, launched-city picker, "Now: …" line, stale-choice warning). App fallback area prefers a launched city.
- **Verified**: `browse-fallback.integration.test.ts` (8) + `area-launch` (7); full integration suite; unit tests; typecheck; lint; both builds; local browser: all four strategies set through Admin and seen on the website, "no launched city" hides the section, sign-out → join → sign-in twice = one row; Android emulator: list in the empty state, tap → Accra, "Most listings", sign-in round trip ×2 and a web-joined account joining from the app = one row each. iOS not run.
- **Also**: VS Code's Java extension imported `apps/mobile/modules/*/android` as standalone Gradle builds and reported "Plugin com.android.library not found"; the modules compile cleanly inside the app's Android build (`:volume-observer` and `:system-gesture-exclusion` `compileDebugKotlin`, forced rerun, no warnings). Fix is workspace-local (`.vscode/settings.json` `java.import.exclusions`), not committed.

## 56. Event codes no longer collide (2026-09-30)

Branch `fix/event-code-collisions`. `event.event_code` is unique and is the public identifier in `/events/<code>` links. `generateEventCode` made it from the title's first two initials and `1000 + random(9000)`, so events whose titles share initials had 9,000 codes between them (at ~112 such events a clash becomes likely), and a clash surfaced as the generic "We couldn't post your event" (a `23505` on `event_event_code_key`); it also flaked the integration suite once on 2026-09-30. It also threw on a title with two spaces between its first two words (`""[0].toUpperCase()`).

- `@abonten/core/eventCodeGenerator`: prefix = the first letter or digit of the first two words after removing accents (`EV` when the title has none), then six characters from `23456789ABCDEFGHJKMNPQRSTUVWXYZ` (no 0/O, 1/I/L) drawn with `crypto.getRandomValues` and rejection sampling — ~887 million codes per prefix. Only upper-case A–Z and 2–9, so the links' lower-case / upper-case round trip and the app's `ilike` lookup keep working. Existing codes (5–6 characters) are unchanged.
- `postEventCore`: a unique violation on `event_event_code_key` or `event_slug_key` draws a new code and slug and calls `create_event` again (it is idempotent on `client_request_id` and the failed insert rolled back), at most 3 attempts, logged as a warning.
- Tests: `eventCodeGenerator.test.ts` (6) and `event-code-collision.integration.test.ts` (3, forces a taken code through a mocked generator: retry succeeds with a new code; three taken codes stop with the old error instead of looping).

## 57. Languages on every surface (2026-10-01 / 02)

Branch `audit/i18n-2026-10-01`. Full description: `docs/architecture/internationalisation.md`.

The complaint that started it: switching language left most of the site in English. The cause was structural, not a few missing strings: English was built in code (sentences glued from pieces, plurals added with `+ "s"`, labels used as values), the server and the database answered in English, numbers and dates followed the device, and the website sent every catalog to every page.

- **Catalogs**: `packages/i18n/messages/<locale>/<namespace>.json`, six locales, 35 namespaces. French, Spanish, German and Portuguese are complete; Twi (`ak`) is partial and marked so in both pickers. **Rule**: one message per sentence; plurals and choices inside the message (ICU); numbers passed as numbers.
- **A code decides, a word is shown.** Ticket mode, tier, status, payment method, notification day are codes; their names come from the catalogs where they are shown. `scripts/i18n/check-label-logic.mjs` refuses a translated label that is compared, indexed, kept as a value, or listed and then used as a key.
- **Server**: every Server Action runs inside `withActionLocale`; every `/api/mobile` route binds the request language (`x-abonten-locale`, then `Accept-Language`); services word their answers with `tr()` / `coreT()` through `AsyncLocalStorage` and never take a locale. Database messages are collected from the migrations into the `server` catalog and translated at the edge of a response. Emails, pushes and notices use the **recipient's** `user_info.locale`. A notice is a template plus values (`data.notice`), re-worded when the inbox is opened.
- **Formats**: `@abonten/core/i18n/format` (`formatCount`, `formatPercent`, `formatRating`, `formatDecimal`, `formatCompactCount`, `formatFileSize`, `formatDate`, `formatDateTime`) and `formatMoney`, always with the app's language. `toLocaleString()` without a language and `toFixed(n)` for display are refused by `check-formats.mjs`.
- **Website**: a page sends only the messages its client components read. `scripts/i18n/gen-route-messages.mjs` generates `apps/web/src/i18n/routeMessages.generated.json` and `lazyNamespaces.generated.json`; `RootMessages` + `SegmentMessages` (one per top-level part of the site) + `lazyWithMessages` hand them over; `MessageLoader` fetches a namespace late rather than show a key. Home page HTML 374 KB → 49 KB.
- **Native app**: same catalogs through `use-intl`. Hermes has no `Intl.PluralRules`, `RelativeTimeFormat` or `Locale`; `packages/ui-native/src/i18n/polyfills.ts` loads the FormatJS polyfills first (new dependencies of `@abonten/ui-native`). A failed message is reported once (`setIntlErrorReporter`). The splash and the root error screen render without providers and use `translatorFor()`; `scripts/check-mobile-boot.mjs` keeps it so.
- **Checks**: `npm run check:i18n` (catalog parity and ICU, translations current against their English, keys exist — including keys that arrive through a variable, followed by `scripts/i18n/lib/key-strings.mjs` —, no English in code, no code printed as a word, label logic, formats, fragments, generated page messages). `npm run check:mobile-boot`. Browser tests in `apps/web/e2e/i18n.spec.ts`.
- **Device**: `scripts/qa/mobile-walk.sh` walks ~60 screens by deep link and fails on a key path or an error screen. Run it in a second language before a release that touches wording (`docs/development/testing.md`).
- **Not done / decisions**: no native speaker has read the four translations (D3); Twi needs a translator (D3); admin console is English only.
- **Update 2026-10-04 (D5)**: the help centre is in French, Spanish, German and Portuguese (`<slug>.<locale>.md` beside each English page, `listHelpPages(locale)` / `loadHelpPage(section, slug, locale)` in `apps/web/src/utils/publicContent.ts`, section names in `help:section*`); a page with no translation, and Twi, shows the English under a notice inside `lang="en"`. Legal pages stay English until counsel approves, with a notice and their status and dates in the reader's language. `check:docs` rule `help-translations`. A link can name its language (`?hl=`, wins and is remembered); the app opens our pages with the app's language (`inAppLanguage`). The same addresses are the canonical / hreflang of every translated public page and in the sitemap (`apps/web/src/i18n/alternates.ts`); legal pages list none.

## 58. Failures said as failures; fewer requests per page (2026-10-02)

Same branch. Full description: `docs/architecture/web-resilience.md`.

- **Server Action calls from the browser are guarded**: `await action(input).catch(actionUnreachable)` (`apps/web/src/utils/actionUnreachable.ts`; the console's own in `apps/admin/src/lib/actionUnreachable.ts`). A dropped connection, a stale tab, a refused request or a crashed action becomes the envelope `{ status: 0, message }` the caller already handles. 106 web calls and 116 console calls had nothing to catch it. `scripts/check-action-calls.mjs` (`npm run check:action-calls`).
- **Restricted-account refusal**: the proxy answers a Server Action with `403` and a plain-text code (`@abonten/core/security/actionRefusal`); JSON was dropped by the framework.
- **A failed read is a failed query**: `EnvelopeQueryClient` (`apps/web/src/providers/envelopeQueryClient.ts`) passes every `queryFn` answer through `answerOrThrow` (`@abonten/core/envelopeFailure`): status 0 / 408 / 429 / 5xx throws; "sign in", "not found", "not allowed" stay data. **Rule**: a `queryFn` that unwraps the envelope itself calls `answerOrThrow` first; a server page passes `undefined`, not `[]`, as initial data when its read failed.
- **Outage behaviour**: no browser retry for a failure the server answered (the data client already retried for seven seconds); `getShellBootstrap` gives each part 3.5 s, then a fallback listed in `degraded` and asked for again 30 s later; the proxy's status read is one attempt and only an answer is remembered. A page says "couldn't load" in about ten seconds instead of minutes.
- **404 against 500**: `rowOrFailure` (`apps/web/src/utils/rowOrFailure.ts`) in the event and place layouts, pages and review pages; the sitemap and the Weekly pages throw on a failed read so the last good copy stays up. **Rule**: never `if (!data) notFound()` on a lookup that can fail.
- **The event page is not cached** although it declared `revalidate = 60` (no `generateStaticParams`; `getSimilarEvents` reads the cookie). Decision D7 (2026-10-04): not cached on purpose; the event and place pages now export `dynamic = "force-dynamic"`.
- **What people see**: `NavigationProgress` (driven by `onRouterTransitionStart` in `instrumentation-client.ts`), `OfflineNotice`, `app/[locale]/error.tsx`, `useConfirm()` on the website and in the console instead of `window.confirm` / `window.alert`. Both confirm dialogs keep their state in a `@abonten/core/valueStore` read with `useSyncExternalStore`: a dialog opened with `useState` from inside a transition never appears.
- **Fewer requests**: `getShellBootstrap` + `@abonten/core/sharedFirstAnswer` (Explore: 15 Server Actions → 4), the organizer dashboard reads `get_organizer_dashboard` in one action, the proxy confirms the session (`getUser`) only for private sections and Server Actions and remembers it 30 s per instance (`@abonten/core/recentCache`), category chips and footer links are not prefetched, toast actions keep their identity.
- **Smaller**: three copies of the place-category query are one hook (`usePlaceCategories`); map pins have names; a place nobody has reviewed is "New" in the app as on the website; before the first sale both dashboards show zero in the market's currency.
- **Tests**: `apps/web/e2e/resilience.spec.ts`; core `envelopeFailure`, `sharedFirstAnswer`, `recentCache`, `valueStore`, `i18n/format`; checked by hand against the local stack with the data API stopped, and in the admin console (suspend and restore through the dialog, offline message, Weekly settings confirmation).
- **Known limits**: the data client's seven seconds of retries apply to every server read; a restricted account browsing a public page is told only when it tries to do something; the console's native dialogs are gone but its pages do not retry a failed read.
- **Update 2026-10-04**: the shell bootstrap was sent while rendering (inside the query client's `useState` initialiser). React retried that render during hydration and sent it again each time (production: 17–19 requests in 9 s on Explore in two loads of three), and the router waited on an answer it never applied, so a link clicked while it was out never opened, nor did any later one. It is sent from a layout effect in `ReactQueryProvider` now. **Rule**: never send a Server Action from a render, a `useState` initialiser or module code. `NavigationProgress` keeps its listener outside its Suspense boundary. Test: `e2e/resilience.spec.ts` (a link clicked while the request is held 4 s).

## 59. Search in the reader's language (2026-10-02)

Branch `audit/search-languages-2026-10-02`, migration `20261002140000_search_reads_every_language.sql`. Full description: `docs/architecture/search-languages.md`.

- **What was wrong**: search compared letter for letter and read English only. "cafe" did not find "Café", "odehyee" did not find "Ɔdehyeɛ", "demain" and "ce week-end" were looked up as words, "plage" found nothing, and the typo fallback of a dated search dropped the date ("afrobeats december" also showed an "Afrobeats Summer Jam" held in June).
- **One folding rule**: `public._search_fold(text)` (lower case, accents removed, ɔ ɛ ŋ ɖ ƒ ʋ ɣ and Hausa ƙ ɓ ɗ ƴ as typed, ß → ss, plain quotes and dashes). Built-in functions only, no extension. Mirror: `@abonten/core/search/foldSearchText` (also `foldedIncludes`). The migration's last block fails the deploy if a database folds differently.
- **Documents and columns**: `search_tsv` on `event`, `place`, `user_info`, `place_service`, `content_post` is generated from folded text; new stored generated columns `event.search_title`, `place.search_name`, `user_info.search_name` with trigram indexes (the raw-title trigram indexes are dropped). `_search_normalize` folds the query.
- **Date words are data**: `search_date_term` (term, locale, kind, month, placement; no client access) holds today / tonight / tomorrow / weekend / months in English, French, Spanish, German and Portuguese, with multi-word forms and the small words that lead into a date. `_search_temporal` reads them and now also returns the date words. English behaves as before.
- **Vocabulary**: about 200 everyday words of the four languages in `search_concept`, folded on write by the `search_concept_fold` trigger. New column `two_way`: a staff-added term is two-way as before; the other-language words are one-way (the term finds its words) until listings are written in that language. Measured: two-way cost a third more on common words. Admin › Discovery › Search vocabulary has the switch.
- **Typo fallback of a dated search**: the words without the date are matched inside the dates; the query as typed is matched outside them only against titles that say the date word.
- **Everywhere else typed text is compared**: `get_filtered_events` / `get_filtered_places` (the fallback when unified search is off), `list_conversations`, `search_spotlight`, `fieldops_find_similar_places`, the admin list filters and global search, the category suggestions under the search boxes, the country pickers. "%" and "_" typed into the older search and the inbox search are characters now.
- **No fold per row**: `_search_fold` is never called on a column for every row of a scan (folding each description made the older search ten times slower). Titles and names are compared through the stored folded columns; the older search reads descriptions through the search document; the search log was folded once.
- **Stop words** of the four languages joined the English list (relaxed tier only).
- **Language leftovers fixed on the same branch** (unified search was off on the local stack during the first language pass, so its screens were not walked then): a suggestion's category line is worded through `eventCategoryLabel` / `placeCategoryLabel` on web and in the app; the social links' accessible names are one message per network (`common:abontenOnNetwork.x|instagram|tiktok`, the `{label}` fragment is gone); `SegmentedTabs` never cuts a label (equal columns while they fit, label-sized and scrollable when not).
- **Tests**: `search-languages.integration.test.ts` (new), `content-platform` (Spotlight search), shared `searchFixtures.ts`; core `foldSearchText`, `parseSearchQuery`, `searchVocabulary`. `scripts/perf/discovery-search-perf.sql` has four new cases.
- **Known limits**: Portuguese "março" and weekday names are not read as dates; no native speaker has read the words (D3); Twi has none; a change to the folding rule needs the generated columns rebuilt.

## 60. Explore lists: one rule, the page first (2026-10-02)

Branch `audit/explore-lists-2026-10-02`, migration `20261002180000_explore_lists_one_rule.sql`. Full description: `docs/architecture/explore-lists.md`; timings: `docs/architecture/perf/discovery-2026-09.md`, "Explore lists".

- **What was wrong**: `get_nearby_events` gave every event with one date the same sort position, so they came in id order, and the Explore rows (Featured, Happening today / this week / this month, top-rated organizers) were cut on the client from the first 20 (web) or 60 (app) of that list. In a busy area "Happening today" could be empty on a day with events and a paid promotion could miss the Featured banner. A date counted for a day only when it started on it, so a festival on its second day was in no time row and not found by "Today". The three time rows repeated each other. The filters of "All events" needed both ends of a price or date range ("Free", "Under 50", "From 20", a single day did nothing) and compared instants where the apps send days ("Today" emptied the list; a range stopped before its last day). An event with several dates was matched on its next date only. Types were matched as text inside text. The rows were filtered on the client with different rules, so a row and the list under it disagreed. Every list built the whole card for every listing in range before keeping 20.
- **One rule**: `_explore_event_candidates(...)` says which events are on (published, not archived or hidden, market visible, a date that has not ended) and what each filter means: each bound of a range stands alone; any date that has not ended and falls inside the asked dates counts (it starts by their end, and starts in them or is still running when they begin), and the event is listed under the earliest such date; in `get_filtered_events` and the rows function an end with no time of day is a whole day (`_explore_day_end`, for app versions that send "2026-10-12"); an event with no tier is free; a type is a whole name; a category is its name. It returns ids with their next date and distance only. With an end date it also reads the two start-time indexes, so the planner can start from the dates or from the area.
- **The card for the chosen rows only**: `_event_cards(ids)` and `_place_cards(ids, km)`. Every event list returns the same card (per-tier stock in `ticket_types`, `attendance_count`, organizer rating, `timezone`), so no screen asks for attendance or tiers in a second request. `@abonten/core/eventAvailability` maps the row to what a card reads; the web card now counts tier stock for "Sold out" and "spots left" as the app's does.
- **The lists**: `get_filtered_events`, `get_nearby_events` (soonest first), `get_similar_events` (soonest first, a limit, optional event to leave out), `get_events_in_window` (now on the shared rule: a date that is over is not listed, one still running is), `get_filtered_places`, `get_nearby_places`, and two new ones: `get_place_events(place)` and `get_explore_event_sections(...)`. Columns only added. All parameters of `get_filtered_events` have defaults now. The unreachable three-argument `get_nearby_events` is dropped. A page is at most 1,000 rows.
- **The Explore rows from the server**: `get_explore_event_sections` returns each event once with `sections` (`{"aroundYou": 3, "happeningToday": 1}`), each row taken from every event in the area with the reader's filters applied. Featured (an active promotion, a date still ahead) ignores the filters. Each time row leaves out what the time rows before it show; "See all" is the whole stretch. "Today" and "this month" are the reader's: `@abonten/core/exploreSections` (`exploreEventSectionArgs`, `eventFilterArgs`, `eventFilterDateBounds`, `exploreSectionWindow`, `splitExploreEventSections`).
- **Clients**: web `getExploreEventSections`, `getQueriedEvents` (days in the visitor's zone), `getSimilarEvents`, `getPlaceUpcomingEvents`, `EventsTabContent`, `PlacesTabContent` (each place row asked with the filters), the two older location pages and the place page ("Similar places" by category). App `useExploreEventSliders`, `useExplorePlaceSliders`, `useFilteredEvents`, `useEventSearch`, `useNearbyEvents`, `useSimilarEvents`, `usePlaceUpcomingEvents`, `useSimilarPlaces`; "See all" (`explore/[type].tsx`) pages from the server. The client-side predicates (`filterEventList`, `filterPlaceList`, `filterEventsByWindow`) and the actions `getFilteredEvents`, `getActivePromotedEventIds`, `getNearByPlaces` are removed.
- **Cursors**: distances are kilometres to the millimetre. The API sends a float with 15 digits (`extra_float_digits = 0`), so a cursor built from the full distance came back a hair smaller and the last row of a page was the first of the next.
- **Open now** is asked of places nearest first until the page is full, not of every place in range (0.3 s to 36 ms on the test catalogue), and asked as one index lookup instead of a call to `place_is_open_now` (with none open: 79 to 8 ms for 1,400 places; 1.2 s before for 20,000). The integration suite checks the two agree.
- **Measured** (100,000 events, 21,000 in range): "All events" 213 to 75 ms, the whole city 894 to 263 ms, place lists two to eight times faster, the Explore rows one call (93 ms; 3 ms for a city of 300 events), "Happening today" 63 to 18 ms and Abonten Weekly's country-wide fallback 213 to 56 ms once dates are read first. `scripts/perf/discovery-explore-perf.sql`. Every list was compared with the function it replaces, row by row and page by page, for the cases whose meaning did not change.
- **Also fixed**: the "no events match" message on the web showed the stored category name and the address slug in every language and ended in an English fragment; 13 "couldn't load ..." messages in the app named their subject in English.
- **Tests**: `explore-lists.integration.test.ts` (new, 25 cases), `market-visibility` and `session-rpc-reachability` extended; core `exploreSections`, `eventAvailability`.
- **Known limits**: "top rated" places are the nearest well-rated ones, not the best of the area; top-rated organizers stops at 60; each list without an end date visits every event in range once (about 3 microseconds each); "Happening today" reads every event that started before tonight and is not archived, which is what is on only while the nightly job archives ended events.

## 61. An ended event keeps what people did with it (2026-10-02)

Migration `20261002170000_ended_events_keep_their_history.sql`.

- **What was wrong**: the nightly job (`cleanupExpiredEvents` → edge function `delete-expired-events` → `archive_or_delete_expired_event`) deleted every ended event the ledger did not protect. A free ticket has no ledger row, so a free event was deleted with its tickets, attendance and reviews the night it ended. A review can only be written after an event ends, so on a free event it lasted until midnight UTC. Deleting an event by hand already refused this.
- **Now**: the function archives an event when anyone holds a ticket, attended, reviewed or paid, deletes it only when nobody did, and checks for itself that every date is over. The flyer of a deleted event goes to the Cloudinary clean-up queue, whose drain checks who else uses the image. Same name, arguments and result keys, so the edge function is unchanged.
- **Not done, for the owner** (decision S8): the job exists on production only, anyone with the anon key can call the function's URL, it destroys flyers directly, and the cron shows "succeeded" whatever the function answers. Moving it into the database changes a scheduled job, Vault and an edge function on production.
- **Decision D8**: whether an ended event nobody registered for should be deleted at all.
- **Docs corrected**: four documents still said the cron command carried a service-role JWT (SEC-004 was fixed on 2026-09-04).
- **Tests**: `ended-events.integration.test.ts` (new, 7 cases).
- **Update 2026-10-04 (decisions S8 and D8, owner's go-ahead)**: migration `20261004100000_ended_events_job_in_the_database.sql`. `retire_ended_events()` archives every event whose last date is over, in one statement, and deletes nothing: an organizer's past events stay on their profile and their links keep working. The job `retire-ended-events` runs it at midnight UTC in every environment, so a failure shows in Admin › Monitoring. The hand-made production job `cleanupExpiredEvents` was unscheduled, its two Vault secrets removed, the `delete-expired-events` edge function deleted from the project and the repository, and its five secrets (`URL`, `SERVICE_ROLE_KEY`, three Cloudinary keys) unset. `archive_or_delete_expired_event()` was dropped. The job stays daily rather than hourly because Spotlight eligibility counts an organizer's unarchived events. Tests: `ended-events.integration.test.ts` (rewritten, 6 cases).
- **Replay drift closed the same day**: `20261004100100_match_production_user_info_and_place_drafts.sql` gives a database built from the migrations what production already has: the about 150 foreign keys on `user_info_id_key` move to `user_info_pkey` and the duplicate index is dropped, and `place_drafts_owner_all` asks `(select auth.uid())` once per statement. Production is unchanged by it.

## 62. Google Maps: one key per job, the current Places and pins (2026-10-04)

Runbook: `docs/deployment/google-maps.md`. No migration.

- **What was wrong**: one Google key ("Maps Platform API Key") was sent to every website visitor, built into the app and used by the server, with 27 Google services allowed and no restriction on who could use it. A copy taken from the website could run up the bill on any of them. The website's address fields also renewed no session token (each keystroke billed on its own) and asked a picked place for every field (the highest Place Details rate); the phone called Google's legacy Places web service itself; the pins were the deprecated `google.maps.Marker`, the suggestions the legacy `AutocompleteService` (both closed to new Google customers, with console warnings on every map page).
- **Keys**: **Abonten Web (browser)** (`NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`) is limited to Abonten's websites and to Maps JavaScript, Places (New) and Geocoding; **Abonten Server** (`GOOGLE_MAPS_API_KEY`, secret) to Geocoding and Places (New), read only through `googleMapsServerKey()` (`@abonten/services/geo/googleMapsKey`, used by `/api/geocode`, the public location pages, the country lookup, Admin "Find on the map" and the app's address search); the original key ends as Maps SDK for Android only (free map loads; not tied to the signing certificate so Play App Signing cannot blank the maps).
- **Website**: `usePlacesAutocomplete` on `AutocompleteSuggestion.fetchAutocompleteSuggestions` (open markets, the reader's language, a fresh session token after each pick, `fetchFields({ fields: ["location"] })`); both address fields share one lookup (`fetchSuggestions`). Pins are `MapMarker` (advanced markers, `gmp-click` / `gmp-dragend`, focusable and named for screen readers); every map gets `mapId` ("Abonten web", `7ca0d719568c4064a177c611`, raster, created 2026-10-04; `NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID` overrides it) and the site's light/dark `colorScheme`. The content security policy lets the browser reach `places.googleapis.com`. `utils/getFormattedPlaceDetails.ts` (unused, legacy `PlacesService`) was deleted.
- **Explore's map window**: "Set address" went to `/events/<address>` (a 404) and now opens `/explore/<address>?lat=&lng=`; "Choose on map" waited for the location prompt's answer before opening and now opens at once on the market's centre; releasing a dragged advanced marker also clicks the map, so the picker ignores a click during or just after a drag (one reverse geocode per drag, not two); a dragged pin no longer slides back; the close and location buttons got names.
- **App**: `GET /api/mobile/addresses/suggest` and `/resolve` (`@abonten/services/geo/placeSuggestions`, Places API (New), open markets, 50 km bias, rate limited per caller and in all); `apps/mobile/src/features/discovery/usePlacesAutocomplete.ts` calls them with the same interface as before. The app's key is now only the Android manifest's map key.
- **Released 2026-10-04**: website from main `abf5cda8` (PR #24; checked live: pins on the Map ID, address suggestions, no console warnings); app update preview `829cb802` then `2a021fff`, production `d390cd88` (main `3fd30a8a`, PR #25 names a picked area after the tapped suggestion), tried first on an older 0.3.0 release build: suggestions from the server, pick, no crash.
- **Tests**: `placeSuggestions.test.ts` (7), the security-policy test; local browser walk with the new browser key on `127.0.0.1:3010` (map with pins, 93 pins on Explore opening their preview by mouse and keyboard, dark map, address suggestions and pick); the two routes called locally.
- **Cut-over finished the same day** (`docs/deployment/google-maps.md` §Cut-over): server key created and set on both Vercel projects, the website switched to the browser key (Vercel + GitHub secret, redeployed), the original key renamed "Abonten Android (Maps SDK only)" and limited to Maps SDK for Android after Cloud Monitoring showed no traffic on it since the switch; Google now refuses it for paid services and the Android map still draws.

## 63. Store listings and the first submissions (2026-10-04)

Runbook: `docs/deployment/store-listings.md`. No migration.

- **App 1.0.0**: `apps/mobile/app.json` `version` 1.0.0 (the runtime version follows it) and `ios.supportsTablet` false. The app was marked as an iPad app by the template's default; no screen was ever laid out or tested at iPad sizes, iPad screenshots would have been mandatory and Apple does not let a released app drop iPad support. Store builds from main `0bc2b149`: iOS 1.0.0 (20) `c0cf7ee0`, Android 1.0.0 (6) `f3b985ae` (an app bundle; checked on the emulator by turning the bundle into one installable file with bundletool: it starts, Home loads, the sign-in screen opens).
- **App Store** (app 6812440895): the version had 34 things missing. Name "Abonten: Events & Tickets", subtitle, description, keywords, links, Entertainment / Lifestyle, age rating (12+), free, 147 countries (not the EU, not mainland China), review contact with the demo account, App Privacy answers (published), six screenshots, build 20; submitted 2026-10-04 19:06 UTC, **manual release**.
- **Google Play** (`com.abonten.app`, organisation account): an empty draft. Ten App content declarations, category Events, contact details, the listing with icon, banner and eight screenshots, 151 countries, production release 1.0.0 (6); **managed publishing on**; sent for review. Filled in through the Play Console website, because the only Play service account is read-only.
- **Why approval does not publish**: production payments are Paystack test keys and the events are samples. Before release: live keys, remove the samples, release in both consoles, set `ANDROID_APP_LISTED` and `APP_STORE_LISTINGS.ios`.
- **Sources of the listings**: `apps/mobile/store/apple/{listing.en-GB.json,privacy.json}`, `apps/mobile/store/google-play/{listing.en-GB.json,data-safety.csv}`. The two privacy files restate the Privacy Policy §2–3: change the three together (legal F2).
- **Pictures**: real captures of the app from the Android emulator (status bar in demo mode, light and dark), laid out by `Abonten-Brand/src/store/render.cjs` in the collateral's tokens and type. The ticket's QR code is replaced with a made-up one; the map panels are in the Google set only (iPhone draws Apple Maps); the third-party posters in `apps/web/public/assets/eventFlyers` are never used.
- **Found on the device while capturing**: `GET /api/mobile/profile` returns the `user_profile_details` view, which has no `website` column, so the app's Edit Profile opened with an empty website and the next save wrote "" over the saved one (the route now adds `user_info.website`); a new photo re-filled the form and threw away typed fields; the sign-in stack kept the previous screen's status-bar style on Android; the consent line was four messages glued together ("Abonten'sTermsandPrivacy Policy") and is one message now.
- **Android signing**: Google re-signs the app, so `assetlinks.json` carries both the EAS upload key's and Google's fingerprints. The Android map key is limited by service, not by signature.
- **Production content**: four test places and three test Spotlights were hidden with `apply_moderation_action` before the reviews (reason recorded; not deleted).

## 64. Event and place page views, from the website and the app (2026-10-18)

Migration `supabase/migrations/20261018192426_listing_page_views.sql` (applied to preview and production via MCP; advisors clean).

- **Why**: the founder's online onboarding loop (weekly "This weekend in Osu" posts) needs "how many people saw this listing" for organizers, venues and the Monday figures. Only place pages counted views, and only on the website; an installed app opens abontenhub.com links itself (universal/app links), so website-only counts would undercount more every week. Vercel Web Analytics (PROJECT.md §10) covers the website only.
- **Tables**: `event_analytics_event` (event_id, event_type `view`, platform `web|ios|android`, server-stamped `created_at`; no account, device or address). `place_analytics_event` gains the same `platform`. RLS: insert for anon/authenticated (`event_type = 'view'` for events), select only for the event's organizer / place owner; service role all.
- **Throttles** (`throttle_event_analytics_event`, `throttle_place_analytics_event`, SECURITY DEFINER, execute revoked): the server sets the time, the listing owner's own rows are dropped (read from the JWT; the website's actions therefore insert with the cookie session, not the anon client), 60 rows per listing per type per minute.
- **Writers**: web `EventViewLogger` → `logEventView`, `PlaceViewLogger` → `logPlaceEngagement` (`platform: "web"`); app `useLogEventView` (`features/discovery/eventEngagement.ts`) and `useLogPlaceView` / `logPlacePromotionImpression` (`features/places/placeEngagement.ts`), direct fire-and-forget inserts once the details have loaded.
- **Readers**: `fetchEventOverviewAnalytics` / `fetchEventInsights` add `page_views` and `app_page_views` to the overview for the selected period (web `EventOverviewCards`, app event Insights; `EventInsightsOverview` fields optional for older servers); `fetchPlaceInsights` unchanged (its `view` now includes the app); admin `getEventDetailCore` / `getPlaceDetailCore` (`pageViews`: all time, app, last 7 days); `admin_listing_views` → `getPlatformAnalyticsCore().listingViews` → Admin › Analytics › Page views (totals with the app's share, 10 most viewed events and places).
- **Limits**: a view is an opening of the page, not a person; event views and app place views start on 2026-10-18; no retention job (legal B3). Integration suite `listing-views.integration.test.ts`; `admin_listing_views` is in `function-grants`' service-role list.

## 65. Abonten Safety: trusted contacts, SOS, check-ins and live location (2026-10-21)

Design: `docs/architecture/safety.md`. Operator handbook: `docs/admin/safety.md`. Migration `supabase/migrations/20261021180000_safety_core.sql`, applied to Preview and Production on 2026-10-22 (both off, audience `staff`). **Ships off** (`safety_program_setting.enabled = false`, audience `staff`, event-team alerts off) plus `SAFETY_KILL_SWITCH`. Legal I1–I5, decisions J1–J6.

- **What it does**: a person names up to five trusted contacts (each texted once to accept, decline or stop all Safety texts). **SOS** (hold 1.5 s) texts every contact at once a link to a live page (`/sos/<token>`: where the person is, their note, the event they hold a ticket for, call the person, call 112) and pushes/emails where it can; **Check in on me** alerts the contacts only if the person misses their time plus a 5-minute grace (local reminders on the phone 5 minutes before and at the time, a server push at the time); **Share my location** sends a follow link for up to 12 hours. Contacts answer from the page (on my way / calling / can't help) and the person sees it at once, plus who opened it. SOS during a check-in or share turns that session into the alert (same link). "Tell the event team" (organizer push + in-app) exists behind its own switch.
- **Database** (all service-role only, no client grants): `safety_contact`, `safety_contact_optout`, `safety_session` (one open per person, idempotent `client_request_id`), `safety_location`, `safety_recipient` (token hash, views, answer), `safety_message` (outbox, unique per recipient/purpose/channel), `safety_session_event`; `market.safety_config` (Ghana: 112 only since 2026-10-22, decision J3; seeded 2026-10-21 with police 191, ambulance 193, fire 192, which Ghana folded into 112 in 2020). Functions `safety_record_locations`, `safety_escalate_due_check_ins` (skip-locked), `safety_claim_check_in_reminders`, `safety_claim_messages`, `safety_expire_sessions`, `safety_dispatch_due`, `run_safety_dispatch` (pg_cron `safety-dispatch` every minute → `POST /api/safety/dispatch` with the notification-delivery token, URL derived from `notification_delivery_config.dispatch_url`, so no environment needs new configuration), `safety_housekeeping` (pg_cron 03:50: positions after 7 days, sessions after 180). Contact cap enforced by trigger as well as the service. Admin permissions `safety.view`, `safety.configure` (step-up).
- **Services** `packages/services/src/safety/`: programme (fails closed for starting; never gates an open session), tokens (HMAC of the row id, 128 bits, only the SHA-256 stored), contacts, invite page, sessions, notify (outbox: texts through the new shared `sms/hubtelSms.ts` — also used by the phone-code provider now — emails through the web app's `sendSafetyEmail`, pushes through `createNotificationCore` with the new `urgent` flag: Expo `priority: high`, web push `urgency: high`), contact view, dispatcher; admin `admin/safety/safetyAdminCore.ts` (never returns positions or notes). Texts go only to numbers whose market's text rail is Hubtel (Ghana); every other number is reached by push/email and the app's "text them from your phone" (`sms:` link with a map pin), which is also what SOS opens with no connection.
- **Transports**: web actions `apps/web/src/actions/safety/*` (15), mobile routes `apps/web/src/app/api/mobile/safety/**` (12, `api.safety.*`), pages `/safety` (signed in), `/sos/[token]` and `/trusted/[token]` (public, noindex, no-referrer; nothing rendered server-side so link previews neither see a position nor count as opened), `safetyProgram` in the shell bootstrap, account menu entry. App: `app/(app)/safety/{index,contact,watch/[token]}.tsx`, `src/features/safety/` (hold button, active session card, start sheet, offline snapshot + pending SOS in SecureStore, location reporter mounted in `StackHost`, keep-awake guarded with `requireOptionalNativeModule`), drawer/account rows, ticket screen button, notification routing (`kind: "safety"`). Admin › Safety: overview, sessions, session detail, settings.
- **Words**: namespace `safety` (UI), `server.safety.*` (errors and texts), `notices.safety_*`, `emails.safety.*`, in en, fr, es, de, pt (machine translated by agents, not yet reviewed by native speakers); Twi falls back to English like the rest of its catalog. The person's name is repeated instead of a pronoun everywhere.
- **Slow or stalled server** (2026-10-22): SOS shows before the Safety screen has loaded (from the contacts saved on the phone); after 6 s of sending the screen offers "Also text them from your phone"; at the 25 s deadline the phone's Messages app opens; the kept alert is retried every 30 s while the app is open (also on a 401/429). App-wide: auth calls have a 15 s deadline and no request waits more than 4 s for its token (`apps/mobile/src/lib/{supabase,api}.ts`).
- **Limits of this version**: positions only while the app (or the Safety web page) is open — background location, the location permission sentence naming Safety, a contact picker and a home-screen shortcut need the next native build (J6). Not released to anyone: production is off and the help page waits for the audience Everyone.
- **Tests**: `packages/core/src/safety/safety.test.ts` (15), `packages/services/src/__integration__/safety.integration.test.ts` (14: grants, contacts and invites, SOS idempotency, positions, the contact page and answers, I'm safe, a lapsed check-in through the dispatcher, share → SOS escalation, the event team, switches, expiry, housekeeping), `function-grants` lists the new functions, `hubtelOtpProvider` tests still pass on the shared sender.

## 66. Identity verification: government ID and live selfie (2026-10-23)

Design: `docs/architecture/identity-verification.md`. Operator handbook: `docs/admin/identity.md`. Migration `supabase/migrations/20261023100000_identity_verification.sql`. **Ships off** (`identity_program_setting.enabled = false`, audience `staff`, every requirement off) plus `IDENTITY_KILL_SWITCH`; not yet connected to a live Smile ID account. Legal K1–K7, decisions L1–L6.

- **What it does**: the person behind an organizer or a place proves who they are on Smile ID's hosted page (Smile Link): Ghana Card checked against the NIA record (Biometric KYC), passport / driver's licence / voter ID from the document (Document Verification). Abonten keeps the verdict, the name and date of birth on the document, the last four characters, keyed HMAC hashes of the document and of the person, the expiry and the consent — never the images or the full number. A clear check with no match is approved automatically; attention, fraud signals, Smile ID's own duplicates and a document or person already on another Abonten account go to Admin › Identity; under 18 and expired documents are rejected.
- **Database** (service-role only, no client grants): `identity_program_setting`, `identity_verification` (one open and one approved per person), `identity_verification_event` (append-only), `market.identity_config` (Ghana seeded), `user_info.identity_verified` / `_verified_at` / `_valid_until` / `_verification_id` (guarded by `protect_user_info_privileged_columns`). `identity_transition()` is the only state machine and the only writer of the flags; `identity_document_matches()`; trigger `user_info_identity_account_closed` (soft delete clears flags, cancels open attempts, stamps `account_deleted_at`); job `identity-housekeeping` (04:10). `get_public_profile` returns `identity_verified`.
- **Services** `packages/services/src/identity/` (programme, hashes, core, `providers/{smileId,registry,types}.ts` — the webhook signature does not cover the body, so every verdict is confirmed with `GET /v3/status`; the stand-in provider `IDENTITY_PROVIDER_OVERRIDE=test` is refused on production) and `admin/identity/identityAdminCore.ts`. Rules in `packages/core/src/identity/`.
- **Requirements** (`require_for_payouts`, `_place_claims`, `_verified_badges`, `_paid_events`; only for people in the audience; fail closed): `addPayoutAccountCore`, `createPayoutAdminCore`, `sendPayoutAdminCore`, `verificationAdminCore`, `claimsAdminCore`, `postEventCore`, `updateEventTicketTypesCore` call `requireVerifiedIdentity`.
- **Transports**: web actions `apps/web/src/actions/identity/*`, Settings › Identity verification, public `/identity/done` (hands the app's browser back to `abonten://settings/identity`) and `/identity/test`, webhook `POST /api/identity/callback/smile-id`, mobile `GET /api/mobile/identity/overview`, `POST /api/mobile/identity/start`, `POST /api/mobile/identity/verifications/[id]/cancel` (`api.identity.*`). App: `app/(app)/settings/identity.tsx` (Settings row shown while the programme is open). "ID checked" badge on the event page and public profile (web `IdentityCheckedBadge`, app `IdentityCheckedPill`). Console: Admin › Identity (checks, a check with matches, timeline, audited PII reveal, decide / revoke, settings), identity status on Users and Payouts; permissions `identity.view` / `view_pii` / `review` / `revoke` / `configure`.
- **Safety**: the contact page shows, while an event alert or share is open, the organizer's public name with the "ID checked" mark and the venue's own phone / WhatsApp; the legal identity is never shared with contacts (decision L6).
- **Words**: namespace `identity`, `server.identity.*`, `core.identity.*`, `notices.identity_*`, `safety.watch.{organizedBy,callVenue,whatsAppVenue,venueNumberNote}` in en, fr, es, de, pt (Twi falls back to English).
- **Tests**: `packages/core/src/identity/identity.test.ts` (18), `packages/services/src/identity/providers/smileId.test.ts` (9), `packages/services/src/__integration__/identity.integration.test.ts` (14), `function-grants` lists the three new functions.

## 67. Pay small small: paying for tickets in parts before the event (2026-10-25)

Design: `docs/architecture/ticket-plans.md`. Operator handbook: `docs/admin/ticket-plans.md`. Migration `supabase/migrations/20261025100000_ticket_plans.sql`. **Ships off** (`ticket_plan_program_setting.enabled = false`, audience `staff`) plus `TICKET_PLANS_KILL_SWITCH`. Legal M1–M5, decisions T1–T8.

- **Why this shape**: a pilot tester asked for a top-up "Abonten balance" and a way to pay small small; a balance spendable with any organizer is electronic money (Bank of Ghana licence, legal M5) and holds neither the seat nor the price, so the plan is tied to one event instead. Abonten Credit is shown beside plan money on the Balance page, never merged with it, and cannot pay a part (decision T7).
- **What it does**: on an event whose organizer switched it on, the buyer locks the price of up to four tickets, the seats are held, and they pay any amount (first ≥ 20% of the total, then ≥ 10%, the last part whatever is left) by MoMo or card until 48 hours before the date; the last part issues the tickets as an ordinary purchase. Unfinished (deadline, buyer, cancelled event, closed account, staff): the seats go back on sale and what was paid is refunded through each part's own charge, minus the service-fee share when the plan's terms say so (copied onto the plan at the start).
- **Database** (service-role only): `ticket_plan_program_setting`, `event_ticket_plan_setting`, `ticket_plan`, `ticket_plan_payment`; `ticket_checkout.status = 'on_plan'` (counted by `event_capacity_check` / `event_shared_capacity_left` / the capacity trigger; ignored by every `pending` path); `payment_attempt.ticket_plan_id` (sixth target, one open part per plan); transaction provider `abonten_plan`; `issue_tickets_for_checkout` issues `on_plan` rows only for an `abonten_plan` attempt. Functions `ticket_plan_create`, `_record_payment`, `_mark_completed`, `_release`, `_plan_purchase_refund`, `_part_refund_outcome`, `_admin_part_refund`, `_work_due`, `run_ticket_plan_dispatch`; job `ticket-plans-dispatch` (*/5, posts to `/api/maintenance/ticket-plans` with the payment-reconcile token).
- **Money path**: parts are verified by `finalizePayment` like any charge and recorded (`recordPlanPart`); the last opens the settlement (`ABNPL-<plan>`), which `finalizePlanSettlement` turns into one transaction, the tickets, the organizer's earning and the platform fee. `issueRefundCore` refunds an `abonten_plan` purchase through the parts; `handleRefundOutcome` routes a part's refund webhook to `handlePlanPartRefundOutcome`; `cancelEventCore` ends the event's plans. A refund share that may have reached the provider is never retried by itself (incident + Admin).
- **Services** `packages/services/src/ticketPlans/*`, `admin/ticketPlans/ticketPlansAdminCore.ts`; rules `packages/core/src/ticketPlans/{rules,display}.ts`; types `@abonten/types/ticketPlanType`; schemas `@abonten/validation/ticketPlanSchemas`.
- **Transports**: web actions `apps/web/src/actions/ticketPlans/*`, the checkout modal's "How do you want to pay?", `/ticket-plans/[planId]`, `/balance` (Balance link in the account menu and sidebar via the shell bootstrap's `ticketPlanNav`), the organizer's card on the event's Promotion tab; mobile `/api/mobile/ticket-plans`, `/offer`, `/balance`, `/[planId]`, `/[planId]/pay`, `/[planId]/cancel`, `/api/mobile/organizer/events/[eventId]/ticket-plans`, `payments/options?kind=plan` (`api.ticketPlans.*`, `api.organizer.eventTicketPlans`). App: Buy screen choice, `app/(app)/ticket-plans/[id].tsx`, `app/(app)/balance.tsx`, Account tab row, organizer event dashboard section, payment screen kind `ticket_plan`, deep links `abonten://ticket-plans/<id>`. Console: Admin › Pay small small (plans, money held / fee kept / refunds under way, a plan's parts, end a plan, retry or record a refund share, settings); permissions `plans.view` / `manage` / `configure`.
- **Words**: namespace `ticketPlans`, `server` plan messages, `notices.ticket_plan_*`, `navigation.balance` in en, fr, es, de, pt (Twi falls back to English); help `customers/paying-small-small` in five languages, `listed: no`.
- **Tests**: `packages/core/src/ticketPlans/rules.test.ts` (21), `packages/services/src/__integration__/ticket-plans.integration.test.ts` (7, end to end with Paystack mocked), `function-grants` lists the six service-only functions.

## 68. Search engines: what the website offers them (2026-10-25)

Design and rules: `docs/architecture/search-engines.md`. Before this a search for "abontenhub" found nothing of Abonten: the homepage gave a search engine three links (all to sign-in), canonical addresses used upper-case event codes no link used, the sitemap held four sample events and no city, and no page said the site's name or logo.

- **Homepage**: its own title and description (`metadata.homeTitleIn` / `homeDescriptionIn`, naming the country when exactly one market is live), canonical and language alternates, `Organization` + `WebSite` JSON-LD, and, below the photo, the launched cities (`/explore/<city>`), what Abonten is for and the footer (`landingPage/organisms/LandingSections.tsx`, `DesktopFooter everywhere`). The page was a single fixed screen; it now scrolls, the header scrolls away with the photo, and the list of cities is read again hourly (`revalidate = 3600`).
- **Addresses**: `@abonten/core/seo/paths` — every canonical, sitemap entry and JSON-LD URL uses the lower-case event code the apps link with; `reviewsPath` lower-cases event codes too.
- **What is offered** (`apps/web/src/utils/searchIndexing.ts`): launched cities of live markets that have an upcoming event or a place (`/explore/<city>`; an empty city is a "soft 404" to Google, so it is `noindex` and out of the sitemap until something is listed; any other `/explore/<text>` is `noindex, follow`; `/events/location/<city>` canonicalises to `/explore/<city>`); profiles only of hosts (a published event or a claimed place, account active), per-tab canonicals, bookings/favourites `noindex`; invites `noindex`. The App Review demo account's sample events are kept out (`isIndexedAccount`): remove its id when the samples are deleted (live cut-over 1.3).
- **Titles**: events "… tickets · <date>" when a tier has a price, description "date · venue. about…" cut at a word (`@abonten/core/seo/snippet`); places "Name · Category in City". Event and place pages now read their row once per request (React `cache`).
- **Structured data** (`packages/core/src/seo/{jsonLd,listingJsonLd}.ts`, tested; replaced `apps/web/src/utils/structuredData.ts`): one `@graph` per page; an `Event` per upcoming date with `PostalAddress` (market city + country), coordinates, venue page, organizer, offers (sold out, sale window), `isAccessibleForFree`; places typed by category (Restaurant, BarOrPub, NightClub…) with hours and `sameAs`; `BreadcrumbList` on events, places, cities and help pages; `ProfilePage` for hosts.
- **Sitemap**: adds city pages, host profiles and image entries; `lastModified` from `published_at`. **robots.txt** adds the remaining private areas and token links (`/sos/`, `/trusted/`, `/weekly/preview/`, settings, finances, balance, ticket plans…). **`/manifest.webmanifest`** (new, `display: browser`; icons `abonten-app-icon-{192,512}.png` from `gen-brand-assets.mjs`), excluded from the proxy like robots and the sitemap.
- **IndexNow**: key file `apps/web/public/<32 hex>.txt` (public by design) and `apps/web/scripts/indexnow-submit.mjs` (submits the live sitemap to Bing/Yandex/Seznam/Naver; run after deploys that add pages).
- **Search engines told** (2026-10-25, open item SEO1 closed): Search Console domain property `abontenhub.com` (existing) — sitemap submitted (Success, 42 pages), indexing requested for `/`, `/help`, Accra, Kumasi, Cape Coast; Bing Webmaster Tools signed in with the same Google account, site imported from Search Console, sitemap submitted; IndexNow 202.
- **Words**: `metadata.home*`, `landing.*` (12), `events.metaTitle*` / `metaDescription*`, `explore.cityIntro`, `places.metaTitle*` in en, fr, es, de, pt (Twi falls back to English).
- **Tests**: `packages/core/src/seo/*.test.ts` (20), `apps/web/e2e/seo.spec.ts` (homepage graph, city pages indexable / non-city not, lower-case sitemap, manifest), `smoke.spec.ts` (robots token paths).

## 69. Pilot follow-ups: promo codes later, sale notices, held checkouts (2026-10-29)

From the founder's run of pilot weeks 1–2 on production (2026-10-29). No database change.

- **Promo codes on an existing event**: `createPromoCodeCore` (`@abonten/services/promo-codes/eventPromoCodeManageCore`) — the caller's own client inserts the row, so the existing `promo_code_organizer_insert` policy, the restricted-account trigger and the free-event trigger all apply; it re-checks ownership, refuses a free event, upper-cases the code (≤ 40 characters, unique per event: 409), takes a whole discount 1–100, a limit of uses or none, and the last day it works (stored as that day in the event's zone by `promoExpiryForStorage`; the website and the app send it as `YYYY-MM-DD`). Transports: web `createPromoCode` action (form in `ManagePromoCodesModal` → `molecules/AddPromoCodeForm.tsx`), `POST /api/mobile/organizer/events/:eventId/promo-codes` (`api.organizer.createPromoCode`, app card on the event's Promo codes screen). `fetchEventPromoCodes` also returns `freeEvent`. Every promo form names the first missing field under its Add button (`@abonten/core/promoCodeDraft`); on the website the expiry time is optional (the code works through its last day either way).
- **Organizers hear about orders**: `@abonten/services/notifications/notifyOrganizerOfSale` — notice `ticket_sold` (paid) / `ticket_reserved` (free RSVP and zero-price orders), `data.kind = "ticket_sale"`, link `/manage/events/<id>` (app: the organizer's event screen). Sent once per order by `generateTicket` (not on an idempotent replay) and `registerForFreeEventCore`; never when the organizer buys for their own event. Transactional: it always pushes.
- **Booking notices open the bookings**: owner notices link `/manage/places/<id>?tab=bookings`; the web manage-place view opens any tab named by `?tab=`, the app maps the link to `organizer/places/<id>/bookings` (older app builds still open the place's insights).
- **Held checkouts**: the app shows the soonest unfinished checkout on Home and an event's own on its page (`components/checkout/PendingCheckoutBanner.tsx`), with the countdown and "Resume checkout"; before, the held seats were listed only under My tickets.
- **Signing in from a page returns to it**: the header and side-menu Sign in / Sign up carry the current path as `next` (`hooks/useSignInHref.ts`); from Home they stay plain `/auth/signin`.
- **Wording**: promo errors without "!"; the booking request note uses a dash; the app's screen-reuse fix uses expo-router's `dangerouslySingular` (the `getId` prop is deprecated).
- **Open**: the "Confirm signup" email subject is set in the Supabase dashboard (Authentication › Email Templates), done by the founder 2026-10-29.
- **Same night, after the live re-check**: the app's calendar (`DateRangeField`, used for event dates, booking and promo expiry) lays out explicit week rows; seven cells of 100/7 % wrapped at some widths, so Saturday moved to the next line and dates sat under the wrong weekday. Promo lists show the code's last day as a date ("Last day it works"), not the stored midnight. The website's payment step keeps re-checking a "finishing up" payment on its own (every 4 s, about a minute) instead of waiting for "Check status".
- **Pilot check-ins, 2026-10-30** (no database change):
  - **Refunds per ticket** (migration `20261030200000_ticket_partial_refunds`). Cancelling one of two tickets used to put that seat back on sale, promise a refund and give nothing back, because a refund covered a whole payment (a pilot tester). Now a cash payment is refunded ticket by ticket: "I bought three, one friend can't come" gives that ticket's price back and leaves the other two valid. `transaction_refund` is one row per refund asked of the provider (`preparing` → `requested` → `processed` | `failed`), `transaction_refund_ticket` its tickets (owner-readable, server-written). `refund_prepare` (lock on the payment, one part at a time) picks the cancelled tickets no live part covers and prices them cumulatively per checkout line, so the parts add up to what was paid (33.33 + 33.34 + 33.33 of a 100 line); the provider is asked for that amount, keyed by the part (`refundKey`; Stripe's idempotency key used to be the amount); `refund_mark_requested` writes the part's `refund_hold` (`organizer_ledger_entry.refund_id`); the webhook settles each part (`refund_match`: provider refund id, else amount, else the only open part; `refund_mark_outcome`: `processed` writes the part's `fee_refund_adjustment` with `platform_fee_entry.refund_id`, `failed` releases the hold and leaves the tickets for Retry refund). The payment stays `successful` (and `refund_requested_at` null) until its last tickets go, then `refund_pending` → `refunded` as before; reward and promoter-commission reversals were already per unit. **Kept whole**: payments made partly with Abonten Credit and Pay small small purchases (`refundsTicketByTicket` false) — their tickets are cancelled together (`scope: "payment"`, else 409) and a whole-payment refund now refuses while any of its tickets is still active. Before the dialog, `ticketCancelQuoteCore` (web `getTicketCancelQuote`, `POST /api/mobile/tickets/cancel/quote`) says what comes back (`refund_quote_amount` for one ticket of a cash payment) and how many tickets stay valid; `@abonten/core/ticketCancelQuote` words it (`core.ticketCancel.*`). Each cancelled ticket's refund status comes from its own part (`refundStatus.ticketRefundState`, `refund_parts` in `TICKET_*_SELECT`); a refused part, or a ticket cancelled before this change without a refund, can be asked for again (web Retry/Request refund, app `POST /api/mobile/tickets/refund`). Admin › Finance › Transactions lists the parts, and Admin › Finance › Refunds has a **Ticket refunds** tab (`listRefundPartsCore`) with every part. Payment history (`get_user_transaction_history`, same migration) reads a line's refund state from its cancelled tickets' own refunds (a failed one first, then one on its way, else refunded); the transaction pages combine the tickets' states (`refundStatus.combinedRefundState`) and the app's list says "Partly refunded" while some of the line's tickets are still valid. **Cancel all for this event**: when the buyer holds more than one active ticket for the event (`TicketCancelQuote.eventTicketCount`, across payments), the cancel dialog also offers cancelling them all; `eventCancelQuoteCore` / `cancelEventTicketsCore` (web `getEventCancelQuote` / `cancelEventTickets`, `POST /api/mobile/tickets/cancel-event[/quote]`) cancel every one and let each payment refund its share — refused (409) when a whole-payment-only payment also paid for another event's tickets or has a checked-in ticket. Test date fix: `rewards-rebates` "counts an event in the month it settled" used a 60-day-old organizer and failed in the last days of every month.
  - **A checkout whose payment page was left open can be cancelled.** `cancelTicketCheckoutSessionCore` (and the website's basket line removal) closes the session's unconfirmed attempts with `dropOpenAttempts` (moved to `payments/dropOpenAttempts.ts`, shared with the attempt creator) and refuses only while a payment is being confirmed (`processing`); a payment made later on the old page is an orphan capture and refunded in full. This also lets the app's "change your tickets" path release the old hold instead of resuming it.
  - **Promo code entry in the app** is an open field on the ticket screen (hidden for a free event and for Pay small small); the checkout screen offers "Have a promo code? Add it with your tickets", which returns to the ticket screen (`router.dismissTo`).

## 70. Explore when the database is slow (2026-11-02)

Branch `fix/explore-read-failures-2026-11-02`, migration `20261102150000_explore_place_sections.sql`. Full description: `docs/architecture/explore-lists.md` §5.

- **What happened**: on 2 November two short slow moments of the production database (14:43 and 14:52 UTC; every query five to ten times slower for a few seconds, a sign-in check took 3.2 s, the 2-minute health check 7.5 s instead of 2.5–3 s) pushed Explore's reads past the 3-second limit of signed-out visitors (`anon` has `statement_timeout = 3s`). Five reads failed in 24 hours. Alone each takes 50–80 ms; a visit sends about ten at once, both tabs included (`ExploreTabs` gets both tabs' content from the server so switching is instant).
- **What the visitor saw**: a failed read came back as an empty list, so the page said "No events in Kumasi" or showed no places (the rule of §58 says a failed read is not an empty list).
- **Fixed**: the Places tab's three rows come from one call, `get_explore_place_sections` (one pass over the places in range by the rule of `get_filtered_places`; each place once with `sections`, as `get_explore_event_sections`), so a visit sends two fewer heavy reads; `@abonten/core/explorePlaceSections` builds the arguments and lays out the rows, for the website (`getExplorePlaceSections`, `PlacesTabContent`) and the app (`useExplorePlaceSliders`, which also used three calls). When the rows fail the website shows `RefreshErrorRetry` in their place; "All events" / "All places" get no first page and load it themselves (`initialPage` may be null); "No events in this area" is said only when the reads that decide it answered.
- **Measured** (20,000 places, `scripts/perf/discovery-explore-perf.sql` cases 38–43): the one call 52 ms where the three took 77 ms; nothing open 11 against 16 ms; a small city 3 ms. A first version that asked "open now" and the rating of every place in range took 152 ms: each row walks the places nearest first and stops when full (`_place_open_now`, `_place_rating`; the "Open now" row writes the open-now rule out, as `get_filtered_places` does).
- **Not changed**: both tabs are still rendered on every visit (rendering only the open tab would halve the reads but make the first switch to Places wait); the database size (Micro-class, shared CPU) is the founder's decision.
- **Tests**: `explore-lists.integration.test.ts` (the rows agree with `get_filtered_places` for the same questions, with and without the reader's filters), `session-rpc-reachability` and `market-visibility` extended; core `explorePlaceSections`.

## 71. Block and report from a person's profile (2026-11-06)

Branch `feat/profile-block-report-2026-11-06`, no database change.

- **What was wrong**: an account-wide block (`user_block_set`) could only be started from one of the person's reviews or from a chat. In pilot week 3 two testers had to hunt for a place where the test account had left a review before they could block it, and one blocked a real tester instead; the app's profile showed only a flag icon for reporting.
- **Now**: the website's profile header has **Block @name** / **Unblock @name** beside Report (`userAccount/molecules/ProfileBlockButton`, confirm dialog, state from the Settings › Blocked accounts query); the app's profile header has **⋯** with Report and Block / Unblock (`components/profile/ProfileActionsSheet`, a confirm alert for Block, the blocked list refetched when the menu opens so a block made on the website shows). Both use the existing block operations (web `setUserBlock`, app `useSetUserBlock`). Messages in the `profile` namespace, five languages + Twi in English; help `account/profile-and-settings` (five languages) says where Block is.
- **Verified**: on the website and on the Android emulator against production with the test accounts — block on the website, the app offers Unblock, unblock and block again from the app, the website follows; French on the website and German in the app.

## 72. App: "Unmatched Route" after Google sign-in (2026-11-09)

Branch `fix/app-return-links-2026-11-09`, no database change. Reported by a pilot tester (D02, 2026-11-05: "Sign back in… Unmatched route, page could not be found, every time").

- **Cause**: Google sign-in and a promotion's payment page finish in a browser session that returns to the app on `abonten://auth/callback?code=…` / `abonten://promotion/<checkout>`. The waiting screen reads the link itself (`openAuthSessionAsync`), but Android also delivers it to the app, and expo-router had no screen of that name, so its developer page "Unmatched Route" covered a sign-in (or payment) that had worked. iPhone is not affected (the auth session keeps the link).
- **Fixed**: `app/+native-intent.ts` drops those two links (`""`; Home when the app was closed in the meantime). `app/+not-found.tsx` replaces expo-router's developer page for any other unknown link with the website's wording ("We couldn't find that page", Go to the home page).
- **Also**: deleting your account in the app left you on Settings, signed out, until the next tap; it now goes Home and says the account was deleted.
- **Verified** on the Android emulator against production: the two links sent with `adb` open nothing; an unknown link shows the new page and its button goes Home; account deletion of a test account goes Home. Google sign-in itself was not walked (no Google account on the emulator).

## 73. Staying signed in on every device (2026-11-09)

Branch `fix/stay-signed-in-2026-11-09`, no database change. Reported by the founder: the TestFlight app (build 20) on an iPhone was signed out after an update and two restarts. Goal: like WhatsApp, Snapchat or TikTok, a person stays signed in on each device until they sign out there.

- **What happened** (auth logs, production): the iPhone was signed in to the pilot test account. At 08:09 UTC that account was signed out on the Android emulator, with the default `global` scope, which ends every session of the account. At 09:02 the iPhone opened after the update, its refresh was refused ("Refresh Token Not Found"), and supabase-js signed it out. The update and restarts only made it notice.
- **Sign-out is per device**: the app (`SessionProvider`), the website (`authService.signOut`, the failed-profile check, account deletion) and the admin console now call `signOut({ scope: "local" })`. Suspension, bans and account deletion still end every session on the server.
- **Phone sign-in no longer signs you out elsewhere**: setting a password through the Admin API ends every session of the account (now covered by `phone-sign-in-sessions.integration.test.ts`), and phone sign-in set a new random password every time. `signInVerifiedPhoneUser` (`@abonten/services/profile/phoneAuthCore`) signs in with a password derived from the service-role key for each account (`phoneSignInPassword`, no new env variable) and sets it only when that fails: once per account, and again only if the service-role key changes. The first phone sign-in after this ships still ends that account's other sessions, one last time.
- **A session can't be damaged by killing the app**: the app keeps the session in secure-store pieces, and a kill in the middle of saving a refreshed session (swiped away, restarted for an update) left a mix of old and new pieces that supabase-js discards. `@abonten/core/storage/chunkedStore` writes through a journal (`<key>.j`) first, so the old or the new session survives whole; the main pieces keep the old layout, so an older build (an update rolled back) still reads them. Unit tests kill the write at every step.
- **Not changed**: the server's session settings (no time limit, several sessions per person, checked on production), access tokens (1 hour, refreshed by supabase-js).
- **Sign out of other devices** (Settings › Security, website and app) replaces the old implicit "signing out anywhere signs you out everywhere": `@abonten/services/profile/signOutOtherDevicesCore` ends every session except the caller's (`auth.admin.signOut(<their token>, "others")`, as the person) and deletes the push registrations of the devices it ended (`device_token`, `web_push_subscription`), keeping the asking phone's token / browser's endpoint, so a lost phone stops showing their notifications. Transports: web action `signOutOtherDevices` (molecule `SignOutOtherDevices`), `POST /api/mobile/devices/sign-out-others` (`api.devices.signOutOthers`). Seven `settings` messages in all six catalogs; help `account/profile-and-settings` (five languages). Checked on the Android emulator against production with a pilot test account, in English and French: the other session ended, its push token went, the emulator's stayed. Suspending or deleting an account still ends every session on the server.

## 74. Send a ticket to a friend (2026-11-15)

Branch `feat/send-ticket-2026-11-15`, migration `20261115100000_ticket_transfers`. Part 1 of the Tickets, entry and teams plan the founder approved on 2026-11-15 with decisions X1–X45 (`docs/specifications/tickets-entry-and-teams.md`; legal N1–N9). Design: `docs/architecture/ticket-transfers.md`; handbook `docs/admin/ticket-transfers.md`. **Ships off.**

- **The offer**: a holder sends an unused ticket by username (public name and photo shown first) or phone number (masked, never said to belong to anyone). A number with an account goes to that account; one without gets a text (Hubtel markets only, at most `texts_per_sender_per_day` per sender, Abonten pays: X44) and the person accepts by signing up with it. The ticket stays the sender's, who can take it back, until the receiver accepts within `accept_hours` (48, X3); then `ticket_transfer_accept` moves the ticket, its attendee row (holder's name, no buyer contact) and its code in one transaction, with a new code and QR made first. At most `max_moves` (3, X2) per ticket, one open offer per ticket, never to yourself or to someone who blocked you, the organizer can switch it off per event (`event_ticket_transfer_setting`, on by default: X1). A check-in, cancellation or refund ends an open offer (trigger); the `ticket-transfers-expire` job (every 10 minutes) ends the ones nobody accepted and tells the sender. Notices `ticket_transfer_*`.
- **Free registrations** count against who they were issued to (`ticket.issued_to`, X38): `issue_free_ticket` and a unique index stop someone sending theirs and registering again, and nobody holds two.
- **Refunds of a sent ticket go to whoever paid.** `ticketsOfPayment` and the "all tickets cancelled" checks now read with the service role (the buyer's client cannot see a ticket they sent, so a whole-payment refund could have paid back a ticket a friend still held). A holder cannot cancel a ticket someone else paid for (409, "send it back to them"); cancel-all leaves such tickets out; a payment refunded only as a whole cannot be cancelled while one of its tickets is with someone else.
- **New ticket codes** (X15): `TKT-` + 12 characters without look-alikes, the last a check character (weighted sum modulo 31 catches every single wrong character and every swapped neighbour), `@abonten/core/ticketTransfers/ticketCode`. Old `TKT-` + 8 hex codes stay valid; older scanners read the new ones. The code is hidden until **Show code** on both apps and gone from the ticket lists (X16).
- **Surfaces**: website offers panel on `/manage/my-events`, a send control on each ticket card, the organizer card on the event's Promotion tab; app offers at the top of My Tickets, send panel and sheet on the ticket screen, the organizer section; `/api/mobile/ticket-transfers/**`; Admin › Ticket transfers (`transfers.view`, `transfers.configure` with step-up; settings and every offer, numbers shown by their last four digits).
- **Switches**: `ticket_transfer_program_setting` (off, audience `staff`) and `TICKET_TRANSFERS_KILL_SWITCH` (no new offers or accepting; declining, taking back and expiry keep working). Everything is service-role only.
- **Checked**: `ticket-transfers.integration.test.ts` (12 tests) and the whole integration suite (951 tests) on the local stack; code unit tests; typecheck of every workspace.
- **QA fixes (same day, migration `20261115140000_ticket_transfer_organizer_off`)**: walking it in a browser found that an offer made before the organizer switched sending off could still be accepted. Now `ticket_transfer_set_event_setting` closes the event's open offers when the switch goes off (`cancel_reason = 'organizer_off'`, notices `ticket_transfer_stopped_sender` / `_receiver`) and every send and accept checks the switch (`_ticket_transfer_check_ticket`). And an invite text that did not go is no longer silent: the sender's ticket says "We couldn't text this number" (`OutgoingTicketTransfer.toPhoneTexted`). The send control now reads the ticket's state first and says why it can't be sent (organizer off, moves used, restricted) instead of a send that is refused at the last step (`@abonten/core/ticketTransfers/sendBlock`). Walked on the website (English) and the Android app (French) against the local stack. Then (PR #70): a paid ticket someone sent you no longer offers a refund the server would refuse (`@abonten/core/ticketTransfers/paidBySomeoneElse`, `issued_to` names the payer), and the app's toasts show up to four lines and stay up long enough to read (`readingDuration` in `ui-native` Toast).

## 75. Team accounts, stage 1 (2026-11-15)

Branch `feat/team-accounts-stage1-2026-11-15`, migration `20261115190000_team_accounts_foundation`. Part 2 of the Tickets, entry and teams plan (decisions X5–X8, X42; legal N4, N5 open). The founder chose the model on 2026-11-15: **a team is its own account, and members act for it** (not members signing in as the team). Design: `docs/architecture/team-accounts.md`; handbook `docs/admin/teams.md`. **Ships off.**

- **The account**: a team is a `user_info` row with `account_kind = 'team'` (a server-only column), backed by an auth user that can never sign in (no password or identity, a `.invalid` email, a 100-year ban), so everything already keyed on a user id can belong to a team. `team` holds its status (`active` / `frozen` / `closed`); `team_member` who runs it (Owner, Finance, Manager, Content and messages, Door staff, Front desk); `team_invite` invitations by account or phone; `team_activity` every member action (append-only).
- **Roles**: one matrix in `@abonten/core/teams/roles` and `public.team_role_can()` (change both together). `public.acts_for(account, capability)` — "may the signed-in person act for this account in this capacity" — is ready for the access rules of stages 2–4.
- **Rules the database keeps**: only Owners invite, change roles, remove and rename; a team always has an Owner (the last one cannot leave, be demoted or removed); one open invitation per person per team; the receiver is the account named or the verified owner of the number; member and team-making limits; a member whose account is suspended, banned or deleted leaves every team, and a team left without an Owner is paused (`user_info_team_forget`).
- **Surfaces**: Settings › Teams on the website (`/settings/teams`, `/settings/teams/[teamId]`) and in the app (`settings/teams`, `settings/team/[id]`), shown while the programme is open to the person or they are in a team or invited; `/api/mobile/teams/**`; Admin › Teams (`teams.view`, `teams.configure` with step-up). Notices `team_*`; job `team-invites-expire` (every 15 minutes).
- **Not yet**: acting for a team anywhere (events, places, check-in, money, messages), "make this a team", the account switcher, the ID check requirement, the team payout account and its 48-hour hold, badges, staff dispute tools — stages 2–5.
- **Switches**: `team_program_setting` (off, audience `staff`, limits) and `TEAMS_KILL_SWITCH` (no new team, invitation or accepting; leaving and removing keep working).
- **Checked**: `teams.integration.test.ts` (11 tests), role matrix unit tests, typecheck of every workspace, the repo checks.

### 75.1 Stage 2: running events and places as a team (2026-11-16)

Branch `feat/team-accounts-stage2-2026-11-15`, migration `20261116100000_team_accounts_events_places`. **Ships off** with the programme.

- **Who a request is for**: `resolveActingAccount` (`@abonten/services/teams/actingAccount`) — the person, or the team chosen under "Managing as" (web cookie `abn_team`, app header `x-abonten-team`) when they are an active member of the active team in a role covering the request's capability; re-checked on every request. Web `actingFor()` (`apps/web/src/utils/teamActor.ts`) and app routes `mobileActingFor()` (`api/mobile/_lib/actor.ts`) wrap it; 39 Server Actions, the two manage pages and 36 `/api/mobile` routes for events, drafts, ticket types, promo codes, attendees, check-in, places, photos, services, hours, bookings, the visit QR, uploads and publishing use it. Anything not converted acts for the person.
- **Database**: `public.acting_accounts(caps)` (the person plus the teams whose role covers one of `caps`) replaces `= auth.uid()` in 42 access rules on the event and place tables, wrapped in a `SELECT` so it runs once per statement; the promo-code and booking guards and `get_event_attendee_contacts` follow the same capabilities.
- **Screens**: web Manage menu "Managing as" + role-aware event/place pages (door staff check in by code; front desk bookings + visit QR). App: "Managing as" card on Organizer (remembered per account in SecureStore, forgotten on sign-out), team panels for an event and a place, a scan-or-type check-in screen for door staff, "Publishing as …" on the publish screens.
- **Not yet**: money (sales figures, payouts, cancelling with refunds, rebates, the identity requirement for a team's paid events), notices by role, messages, reviews, promotion, verification as a team; "make this a team" follows stage 4.
- **Checked**: `teams-acting.integration.test.ts` (5 tests: manager edits, door staff check in without the list, front desk answers bookings but cannot edit the place, the resolver's refusals, signed-out reads), the full integration suite, typecheck, the repo checks.

### 75.2 Stage 3: a team's money (2026-11-16)

Branch `feat/team-accounts-stage3-2026-11-16`, migration `20261116120000_team_accounts_money`. **Ships off** with the programme.

- **Database**: `public.acting_account_for(p_account, caps)` (all-of) behind a new `p_account uuid default null` on 21 organizer money functions (dashboard and parts, finance overview, ledger, pending earnings, refund breakdowns, event analytics, `request_organizer_payout`, `get_event_cancellation_impact`, `cancel_event_and_release_tickets`), now `SECURITY DEFINER` and not executable by `anon`; read rules on `organizer_ledger_entry` (`money.view`), `payout` / `payout_account` (`payout.view`); `money.view` added to the event, event-date and ticket-type read rules; new capability `payout.request` (Finance); `payout.requested_by`; a team's payout to a payout account added under 48 hours ago is refused (X6); notices to a team copied to members by role (`trg_notification_fan_out_to_team`, `team_notice_capability`).
- **Services**: `teams/teamMoney.ts` (fresh sign-in from the token's `amr`, ID checks for Owners/Finance, activity + Owner notices `team_payout_*`), `accountArg`, team-aware `requireVerifiedIdentity` (a team qualifies through an Owner); payout account / payout / cancel cores take the acting member.
- **Surfaces**: website Manage menu money for Owners/Finance, event Insights tab, payout account changes for Owners, Withdraw for Owners/Finance, Cancel for Owners, notice clicks switch to the team, manage pages offer to switch; app dashboard and event insights for Owners/Finance, the same gates, notice taps switch to the team.
- **Not yet**: messages, reviews, promotion purchases and credit, Spotlight as a team (stage 4); emails to a team; "make this a team".
- **Checked**: `teams-money.integration.test.ts` (6 tests), the acting suite, the full integration suite, typecheck, the repo checks.

### 75.3 Stage 4: messages and review replies (2026-11-16)

Branch `feat/team-accounts-stage4-2026-11-16`, migration `20261116140000_team_accounts_messages_reviews`. **Ships off**.

- **Messages**: `messaging_actor(conversation)` (the person, or the team they answer for with `messages.reply`) in every messaging function; `p_account` on `list_conversations` / `get_unread_conversation_count`; `is_conversation_participant` counts the teams a person answers for (read rules, realtime, attachments); the `inbox:<team>` channel for those members; replies go out as the team (X7) and `message_team_sender` (server-only) keeps who wrote them. The website and app inbox show the team's while managing as it (banner, realtime on the team's channel), the person's own otherwise.
- **Reviews**: replies by `reviews.reply` members (update rules + column guards); web reply controls and the place Reviews tab, app panels.
- **Own team**: nobody reviews, or messages as a customer, a team they belong to (`is_team_member`).
- **Checked**: `teams-messages.integration.test.ts` (4 tests) and the messaging, review and story-reply suites (85 tests).

### 75.4 Stage 4b: featuring and the team's credit (2026-11-16)

Branch `feat/team-accounts-promotions-2026-11-16`, migration `20261116150000_team_accounts_promotions`. **Ships off**.

- **Featuring**: `promotions.buy` (Owners, Finance) on the event and place Promotion tabs (web) and the Promote / Feature rows (app); `{event,place}_promotion_checkout.account_id` = the team (server-written), `owner_id` = the member who pays the cash part.
- **Credit**: the team's credit pays the credit part (`loadPromotionOrder` → `creditAccountId`, re-checked against the member's role); `finalizePayment.reservationMatches` accepts the team's reservation only when the checkout names it; the switch names the team. The team's promotion credit shows on its Finances; credit notices copied to members open `/finances`.
- **Audience**: `rewards_enabled_for_user` counts a team in when an active Owner is in the audience.
- **Also**: "Your event is now featured" goes to the team (`promotion_started` → `promotions.buy` members); `promotion_bought` in the team's activity; Managers see a team place's Insights tab; the app's "coming soon" line now names only Spotlight and Stories.
- **Checked**: `teams-promotions.integration.test.ts` (5 tests) and the credit, promotion, rewards, grants, money-path and team suites (177 tests).

### 75.5 Stage 4c: Spotlight and Stories as a team (2026-11-16)

Branch `feat/team-accounts-content-2026-11-16`, migration `20261116160000_team_accounts_content`. **Ships off**.

- **Posting**: `content.post` members (Owners, Content and messages) post as the team they manage as: `content_post.author_id` = the team; `resolveContentAccess(person, { publisherId, blocked })` keeps the audience the person's and takes eligibility and places from the team; uploads stay the member's. `content_published` in the team's activity.
- **Managing posts**: create/publish/edit/delete, the post list, insights and attachable events act for the team (`actingFor` / `mobileActingFor`); reading a team draft and removing comments on team posts accept the team (`contentPublisherFor` / `mobileContentPublisher`); the person's own profile lists their own posts (`mine?personal=true`). The website shell, creator hub and composer, and the app composer and manage screen say "Publishing as …" or that the role doesn't cover posting.
- **Replies**: `send_story_reply` refuses a member's reply to their own team's Story; others' replies reach the team's inbox.
- **Not yet**: paid Spotlight promotion as a team (`spotlightPromotions` is false while posting as a team).
- **Checked**: `teams-content.integration.test.ts` (4 tests) and the content, story, field-ops content, team, messaging and grants suites (198 tests).

### 75.6 Make this a team (2026-11-16, X8)

Branch `feat/team-accounts-convert-2026-11-16`, migration `20261116170000_team_accounts_convert`. **Ships off**.

- `convertAccountToTeamCore` → `team_convert_account()` (service role, one transaction): the team takes the person's @username, name, photo, bio, website; events and places (a place keeps its Verified badge: `verification_on_place_owner_change` skips the revoke for the conversion's own team); followers and organizer alert subscribers; the conversations about those listings; `organizer_ledger_entry`, `payout`, `payout_account`; the organizer badge and cases. The person is its Owner with a new, generated @username. Tickets, credit, posts, direct messages and the ID check stay personal.
- Refused with nothing to move, a payout `processing`, or a verification request open; the service deletes the team's auth user when the move fails.
- Website Settings › Teams card + dialog, app Settings › Teams card + sheet (`canConvert` in the overview).
- **Checked**: `teams-convert.integration.test.ts` (3 tests) and the team, verification, content, messaging and grants suites (181 tests).

### 75.7 Stage 5, first part: staff tools for paused teams and disputes (2026-11-16)

Branch `feat/team-accounts-staff-tools-2026-11-16`, migration `20261116180000_team_accounts_staff_tools`.

- `admin_team_set_status(team, to, reason)` (pause for a dispute or a staff hold; resume only with an Owner) and `admin_team_appoint_owner(team, user)` (a current or former member in good standing; an Owner-less team resumes), service role only; Admin › Teams › a team: Staff actions (`teams.manage`, Operations; step-up; reason; audit `teams.pause` / `teams.resume` / `teams.owner.appoint`).
- X42 interim: `team_rename_guard_verified` kept a Verified team's name until teams could be reviewed (replaced by §75.8 the same day).
- **Checked**: `teams-staff.integration.test.ts` (3 tests) and the admin, team and grants suites (109 tests).

### 75.8 Stage 5, second part: the business check, team badges and X42 (2026-11-16)

Branch `feat/team-verification-2026-11-16`, migration `20261116190000_team_accounts_verification`.

- Owners (`verification.request`) ask for verification for the team and its places while managing as it; the case is the team's (`requester_id`), `verification_case.requested_by` the member; `verification_transition()` checks the member is an Owner of the active team and refuses a paused team at submit and approve.
- The business check: a team's organizer request is business or organisation only, with `business_registration` and `director_listing` (new type) or `authorisation_letter` (`verification_team_requirements`).
- X42: a Verified team's rename sends the approved case back to review (`return_to_review`, trigger `team_name_back_to_review` → `verification_team_back_to_review`), the badge off and the Owners told (`verification_back_in_review`); the interim lock is dropped. Owners confirm before renaming.
- Badges: "Verified business" on a team; "ID checked" on a team when an Owner has a live check (`account_id_checked`, computed column `user_info.id_checked`, `get_public_profile` + `account_kind`), read by the website, the app and the Safety view. Legal item N9 holds the wording.
- Fix: "make this a team" failed (check `verification_case_organizer_is_requester`) for anyone who had ever asked for organizer verification (one production organizer); the case now moves whole, and a badge of an individual or moved under another name goes back to review.
- Fix: seeded evidence types were shown in English in every language; they are worded from the catalogs now.
- **Checked**: `teams-verification.integration.test.ts` (3 tests), the updated conversion and staff tests, and the full integration suite.

### 75.9 Stage 5: paying to promote a Spotlight, the promoter commission, X36 (2026-11-16)

Branch `feat/team-promotions-commission-2026-11-16`, migration `20261116200000_team_accounts_promotions_commission`.

- Paid Spotlight promotion as a team: `CONTENT_PROMOTION_CAPABILITIES` (`content.post` + `promotions.buy`, all: Owners); `ContentPublisherChoice.canPromote`; campaign `advertiser_id` = the team, checkout `owner_id` = the member who pays (cash only); activity `content_promotion_bought` / `_pause` / `_resume` / `_cancel`; `content_campaign` notices to `promotions.buy`.
- Promoter commission as a team: get (`promotions.buy` or `money.view`), set (`promotions.buy`), activity `promoter_commission_changed`.
- X36: `_reward_organizer_linked(organizer, person)` (the organizer or an active member of its team) in `_reward_evaluate_event_referral`, `_reward_evaluate_promoter_commission`, `_reward_friend_decide`, `stamp_checkout_referral`, `_reward_loyalty_evaluate`; no "share and earn" offer for a member.
- Fix: the website's Pay small small and ticket-sending switches read the person's own account while managing as a team (the app already acted for the team); they act for it with `events.manage` now and the Promotion tab shows them to Managers.
- Fix: staff steps in a team's activity (pause, resume, a new Owner) read "Former member"; they read "Abonten staff" now, and `team.resumed` has its own words.
- **Checked**: `teams-promotions-commission.integration.test.ts` (3 tests), the content, reward, referral, promotion, plan and sending suites.

### 75.10 Stage 5: emails about a team, a team's own rewards (2026-11-16)

Branch `feat/team-emails-2026-11-16`, migration `20261116210000_team_accounts_emails`.

- `trg_notification_delivery_copy_to_team`: an email delivery queued for a team is copied to the members' copies of the notice (same source; members' preferences apply) and the team's row closed `sent_to_members`. `deliveryCore` groups a member's reward emails per account (`RewardEmail.team`); the email names the team and links through `/notifications/open`, which now switches "Managing as" for a team's copy (web push clicks too).
- Fix (found by the test): `_reward_settle_one` required the beneficiary's own verified phone, which a team account never has, so a team's rebates and place-visit credit stayed pending (`phone_not_verified`) and would void after 90 days; `_reward_beneficiary_phone_ok` accepts an active Owner's.
- Fix: a team's members counted as visitors of its places and their purchases towards its rebates; `place_visit_record` (patched in place, as 20260924100200 left it), `_reward_place_visits_evaluate` and `_reward_event_rebate_basis` treat them as the team's own.
- **Checked**: `teams-emails.integration.test.ts` (a real place-visit run for a team-run place: release, member copies, Owner email naming the team, Finance opted out, a member's visit not counted) and the rewards P8, rebates and notification-delivery suites.

### 75.11 Stage 5: 18 or older (K7), Front desk and Door staff at some places (2026-11-16)

Branch `feat/team-age-and-places-2026-11-16`, migration `20261116220000_team_accounts_age_places`.

- K7: `createTeamCore`, `convertAccountToTeamCore`, `answerTeamInviteCore` (accept) require `adult: true` (schemas, website and app ask) and record `team_member.adult_confirmed_at`; `team_member_age_guard` refuses an active membership for a person whose ID check has `is_adult = false`; `identity_under_age_leaves_teams` runs `team_forget_member(…, 'under_age')` when such a result arrives.
- Places: `team_member_place`, `team_member_set_places` (Owners; Front desk and Door staff only; the team's places only), `team_member_places_follow_role`; `acting_accounts()` leaves out a limited member's team and `acting_places(caps)` opens their places in `place_booking_select` / `_update`, `ticket_select`, `ticket_organizer_update` and `guard_place_booking_client_write`; `resolveActingAccount` returns `placeIds` (organizer lists filtered; bookings and the visit QR refuse other places, `actorReachesPlace`). Website `MemberPlacesDialog`, app member sheet; `PUT /api/mobile/teams/:teamId/members/:userId/places`.
- Also: the team page's "coming soon" note (`howToManage` now); `getTeamCore` reads the live ID check (`id_checked`).
- **Checked**: `teams-age-places.integration.test.ts` (2 tests), every team suite (51 tests) and the full integration suite.

### 75.12 Invited promoters, and a member as the team's promoter (2026-11-16, X33, X36)

Branch `feat/team-invited-promoters-2026-11-16`, migration `20261116230000_invited_promoters` (the first slice of Part 7).

- `event_promoter` (service role only; own `rate_bps` or the event's; soft removal) and `event_promoter_commission.invited_only` (X33). Trigger `event_promoter_guard` refuses the organizer and team accounts and sets `owner_approved` from who added the row (the organizer or an active Owner).
- `_reward_evaluate_promoter_commission`: a listed promoter's own rate; nothing for an unlisted promoter on an invited-only event; a member of the organizing team is no longer `organizer_linked` when an Owner added them (X36). `stamp_checkout_referral` lets that member's link through; `_reward_evaluate_event_referral` gives them nothing (the organizer's money only). Helper `_event_promoter_approved`, figures `promoter_commission_promoter_stats`; the public offer row hides an invited-only offer.
- Services `addEventPromoterCore` / `removeEventPromoterCore` (Owners and Finance, `promotions.buy`; only an Owner adds a member), `setEventPromoterCommissionCore` takes `invitedOnly`, `getEventPromoterOfferCore` answers `{ rateBps, invited }` with the service role. Notices `promoter_added` / `promoter_removed` (rewards category); team activity `promoter_added` / `promoter_removed` (subject = the person). Website `PromoterListSection` in the Promotion tab and "You're a promoter" on the event page; app `PromoterListSection` and `PromoterEarnNote` (now through `GET /api/mobile/rewards/promoter-offer`); `POST`/`DELETE /api/mobile/organizer/events/:eventId/promoters`.
- **Checked**: `rewards-p8.integration.test.ts` (new test: own rates, invited only, removal, notices, a team's member added by an Owner but not by Finance, no event referral reward), every rewards and team suite (94 tests).

### 75.13 Before everyone: team terms (N4), the launch gate, the help page (2026-11-16)

Branch `feat/team-launch-readiness-2026-11-16`, migration `20261116240000_team_terms_and_launch_gate`.

- `team_program_setting.terms_version` / `terms_path` (null = nothing asked), `team_terms_acceptance` (append-only, service role only; locale recorded), `team_terms_accepted(team)` (true while none published, else an active Owner accepted the current version).
- `createTeamCore` / `convertAccountToTeamCore` take `termsVersion` (refused missing or stale once published, then recorded); `acceptTeamTermsCore` (Owners, current version, activity `terms_accepted`); `getTeamCore` returns `terms` (`acceptedByMe`, `acceptedByAnOwner`); `requireTeamMoneyIdentity` holds payouts and payout account changes until accepted (`teamTermsPending`). Website `TermsConfirm` + the team page banner; app `TeamSheets.TermsConfirm` + the team screen; `POST /api/mobile/teams/:teamId/terms`.
- Admin › Teams: Team terms (version, path), "Before opening to everyone" (terms published, counsel's approval of N4/N5/N9/K7 recorded as `launch_cleared_at` / `_by` / `launch_clearance`, ID checks for payouts shown); `updateTeamSettingsCore` refuses audience all without both and refuses removing the terms while open.
- Help page `organizers/team-accounts` (5 languages, `listed: no`); draft wording and questions for counsel in the N4, N5, N9 and K7 register rows.
- **Checked**: `teams-terms.integration.test.ts` (2 tests) and every team suite (53 tests).

### 75.14 The team's profile, deleting a team, usernames that change (2026-11-25)

Branch `feat/team-profile-and-delete-2026-11-25`, migration `20261125100000_team_profile_and_delete` (fingerprinted: replaces `anonymize_deleted_account`; checks `account_deletion_blockers`, `credit_close_account`, `_team_require`, `_team_log`). Found by the founder: an Owner could not change the team's @username, and nobody could delete a team. Design: `docs/architecture/team-accounts.md` §4n–§4p.

- **Profile** (Owners, `team.profile`): username, photo, bio, website, social links through `team_update_profile` (service role; `_team_require`; activity `team.username_changed` from/to, `team.profile_updated` fields). Photo: a signature for `user_profiles/<team>/` issued after the Owner check (`buildCloudinaryUploadSignature(…, { folderOwnerId })`), saved with the team's `user_image_history` row. `@abonten/services/teams/teamProfileCore`; website `EditTeamProfileDialog`, `TeamPhotoButton`; app `features/teams/TeamProfile.tsx`; `PATCH /api/mobile/teams/:teamId/profile`, `POST …/photo/signature`, `PUT …/photo`.
- **Usernames, people and teams**: one rule `@abonten/core/usernames/usernames` (= `user_info_username_check`, no `deleted_`); as-you-type check with 2–3 free suggestions (`checkUsernameAvailabilityCore`, 30/min and 200/h per person, `username_states` service role only; website `checkUsernameAvailability` + `UsernameAvailabilityHint` in Edit profile, Make a team and the team profile; app `useUsernameCheck` + `UsernameHint`; `POST /api/mobile/usernames/check`). Old handles: `username_history` (trigger), held 30 days for the account that gave them up (trigger `user_info_username_hold`, a unique violation → "taken"), `/user/<old>/…` 308 → `/user/<new>/posts` for 30 days (`username_redirect`, callable by anyone; the app follows it too). Not held: a handle passed on in the same transaction (make this a team), a deleted account's, sign-up's generated ones.
- **Deleting a team** (founder: every Owner agrees): `team_deletion_request` / `team_deletion_approval` (service role only); an Owner asks (typed name, fresh sign-in), the other Owners approve (fresh sign-in), any Owner stops it; ends after 7 days, when the Owners change (trigger `team_member_owners_end_deletion`) or when something now stops it (job `team-delete-requests-sweep`, */15). Blockers `team_deletion_blockers`: a person's three (attendees, payout in flight, balance owed) plus Pay small small plans running, payments in progress, Spotlight promotions running, and an Owner removed or demoted by someone else in the last 7 days (that Owner is told who: `team_owner_removed` / `team_owner_demoted`). Effects (`team_delete_finish` → `_team_delete_apply`): credit closed, `anonymize_deleted_account` on the team, invitations withdrawn, members removed, team `closed` / `closed_by_owner`, `team.deleted` logged; then the auth user soft-deleted and every member told (`team_deleted`). "Managing as" a deleted team falls back to the person (`resolveActingAccount`). Staff: Admin › Teams › **Delete team** (`teams.manage`, step-up, reason, audited `teams.delete`; `admin_team_delete`, reason `staff`; `team_deleted_by_staff`); deleted teams show read-only as **Deleted**.
- **A deleted account, person or team** (`anonymize_deleted_account`): now also removes the follows of the account, ends the alerts set on it and closes its conversations. Its public profile reads "This account is no longer on Abonten" (website and app) without Follow or the alert bell; a missing profile is not indexed.
- **Words**: `teams`, `common` (username check, deleted account), `server` and six `core:notices.team_*` in en, fr, es, de, pt (Akan in English); help `organizers/team-accounts` in five languages (still `listed: no`).
- **Checked**: `teams-profile-delete.integration.test.ts` (10 tests), `usernames.integration.test.ts` (7 tests), `function-grants`, and the whole integration suite on a stack replayed from scratch; unit tests (`usernames`, `teamDeletion`, `roles`, `teamDeletionCore`); type checks; `check:i18n`, `check:docs`, `check:action-calls`, `check:api-parity`, `check:mobile-boot`. Not walked on a device or a browser.

### 75.15 What a deleted account leaves behind (2026-11-25)

Branch `fix/deleted-account-gaps-2026-11-25`, migration `20261125140000_deleted_account_gaps` (fingerprinted: replaces `anonymize_deleted_account`, `account_deletion_blockers`, `open_conversation`; checks `verification_transition`, `content_campaign_transition` (production's copy lacks one comment line; both accepted), `team_deletion_blockers`). The three gaps recorded in §75.14 / `docs/architecture/team-accounts.md` §8, fixed for people and teams alike (the founder: "go ahead and fix the three gaps").

- **One clean-up** `public._deleted_account_cleanup(account)` (service role, idempotent), called by `anonymize_deleted_account` before the profile is scrubbed and run once by the migration for every account already deleted: Spotlight posts and Stories set to `deleted` with unpaid promotion drafts cancelled; their media marked deleted and queued for Cloudinary (`draft_asset_cleanup_queue`) unless a listing, draft, gallery photo or avatar uses the asset or the post has an open report (then the usual 30-day retention); the account's places unclaimed, badge off, an open verification of the place withdrawn and an approved one revoked (what an owner change does); follows of AND by the account removed, alerts on it ended, its conversations closed.
- **Money**: a paid Spotlight promotion is never ended silently. `account_deletion_blockers` gains `promotions_running` (paid, not over) and `payments_in_progress` (waiting for payment), for campaigns of the account or on its posts, as a team already had; `deleteAccountCore` answers 409 `deleteAccountBlockedPromotion` / `…Payment`. A post that still has one (only an account deleted before the fix) stays up until staff settle it.
- **Places with nobody behind them** (`@abonten/core/placeOwner`: the owner account is deleted; `owner_id` keeps it, the column is required): `open_conversation` refuses a NEW conversation with such a place, or with an event whose organizer is deleted (a database message, translated at the edge); an existing one still opens, closed. `requestPlaceBookingCore` refuses a booking. The place page shows "Nobody manages this place on Abonten yet" with Claim this place where Message and Book were (website `PlaceActionButtons` + `ClaimPlaceButton variant="inline"`, data from `getPlaceBySlug`'s `owner` embed; app place screen via `usePlaceDetail`). Claiming works as for any place.
- **Names**: the lists that embed a review's author from `user_info` (profile Reviews tabs, owner and organizer review lists, web and app) map it with `withReviewAuthors` and show `reviewAuthorName` ("Former Abonten member", default picture, no handle); an event of a deleted organizer says "Hosted by Former Abonten member" without a profile link or Message (`hostName`). Spotlight comments, conversation rows and attendee lists already used `personName`. Left: a place owner's bookings list shows a deleted customer's handle; admin shows "Deleted user".
- **App**: `QUERY_CACHE_VERSION` 6 (place detail `owner`, reviewer `deleted`). Reaches phones with the next update.
- **Checked**: `deleted-account-gaps.integration.test.ts` (7 tests) and the whole integration suite on an isolated stack with the migration applied (1135 passed; `social-queue`'s cap test failed locally because the stack's own `social-queue-listings` cron job moved the watermark mid-run, unrelated) and in CI on a fresh stack (149 files passed); unit tests (`reviewAuthor`, `placeOwner`, `hostDisplayName`, `deleteAccountCore`); type checks; `check:i18n`, `check:docs`, `check:action-calls`, `check:api-parity`, `check:mobile-boot`. Not walked on a device or a browser.

## 76. Share kit (2026-11-16)

Branch `feat/share-kit-2026-11-16`, no database change. Design: `docs/architecture/share-kit.md`.

- **What**: every public event and place has ready-made images its owner posts to their own socials: `story` (1080×1920) and `post` (1080×1350) for events and places, `welcome` ("Now on Abonten", 1080×1350) for places and organizer profiles. Picture, name, date or category, place, price line ("Tickets from …", "Free entry"), call to action, the listing's address and a QR code for it, the Abonten mark.
- **How**: `GET /api/share/<events|places|profiles>/<key>/<format>?hl=` draws them with `next/og` from the anonymous (public) read, so drafts, hidden, removed and cancelled listings answer 404. CDN-cached (`s-maxage=3600`), 40 per visitor per minute after the cache, outside the proxy. Font: the receipt's Noto Sans subset (Ghanaian letters, cedi sign). Flyers are fetched as JPEG (`buildCloudinaryUrl` gained a `format` option).
- **Where**: website `ShareKitCard` on the Promotion tab of `ManageEventView` and `ManagePlaceView`; app `ShareKitSection` on the organizer event screen and both place screens (person and team). Kinds, formats and paths: `@abonten/core/shareKit/shareKit` (unit-tested).
- **Words**: `server.json` › `shareKit` (image text) and `manage.json` › `shareKit` (controls) in en, fr, es, de, pt; Akan carries English until translated.
- **Checked**: images rendered from production listings on a local build (event story and post, place story and welcome, organizer welcome; English and French); 404s for unknown kinds, formats and keys (also in `e2e/smoke.spec.ts`); core unit tests; website and app type checks; `check:i18n`. Walked on the Android emulator against production as the pilot test organizer, in English and French: the event and place sections, the previews, and the share sheet opening with the story image (the website card itself not yet seen signed in).

## 77. Refund policy per event; no buyer cancel after the show starts (2026-11-19)

Branch `feat/refund-policy-2026-11-19`, migration `supabase/migrations/20261119120000_event_refund_policy.sql`.

- **Why**: a buyer could cancel any ticket that had not been scanned and get the ticket price back up to the end of the show, and the server had no time check at all (only the app and the website hid **Cancel** after the event ended), so a direct API call could refund a no-show even after the organizer was paid. Theatre and concert organizers usually sell with no refunds or a cut-off.
- **The rule** (`@abonten/core/refundPolicy`, unit-tested): `event.refund_policy` is `until_start` (default, how every event behaved), `until_cutoff` with `event.refund_cutoff_hours` in 24/48/72/168, or `none`. A buyer can't cancel any ticket once its show has started (the ticket's own `occurrence_id` date, else `event.starts_at`, else the first date); a free ticket can be cancelled until then; a paid one only before the policy's deadline, never under `none`. The organizer cancelling the event or a ticket, staff refunds (Admin › Finance) and Pay small small plan releases are not bound by it.
- **Server**: `@abonten/services/tickets/buyerCancelGate` (service-role read of the tickets, their payments and events) runs before anything moves in `cancelUserTicketCore`, `cancelEventTicketsCore` and both quote cores, so website, app and a direct call answer the same 409 with a translated reason (`server.json` `refundShowStarted` / `refundNoRefundsEvent` / `refundCutoffPassed`). `issueRefundCore` is unchanged: it only refunds tickets already cancelled.
- **Setting it**: create form (web `RefundPolicySelect`, app `RefundPolicyPicker` on the ticket step; free events keep the default), edit form (web `ManageEventDetailsSection`, app edit screen; shown when the event has paid tickets). `postEventCore` writes it with the service role straight after `create_event` (whose signature is untouched; a failed write answers 500 `refundPolicyNotSaved` and a retry with the same `clientRequestId` writes it again); `updateEventCore` takes it (omitted = keep, so older app builds don't reset it) and refuses a stricter one once the event has confirmed tickets. The database says the same for any client session: trigger `guard_event_refund_policy` (BEFORE UPDATE OF the two columns) with the SECURITY DEFINER helper `event_has_live_tickets(uuid)` (execute: authenticated, service_role). Check constraints keep the two columns consistent. Drafts keep the choice (`eventDraftPayloadSchema.refundPolicy`, the select's value such as `until_cutoff:48`).
- **Showing it**: the event page (web ticket panel, app tickets card) says the policy before anyone pays (`events.refundPolicyLine.*`); the ticket screens hide **Cancel** by the same rule (`ticketCancelDecision`) and the app's ticket screen and the web list say why (`events.refundClosed.*`, the cut-off on the venue's clock).
- **Docs**: help `customers/refunds-and-cancellations` and `organizers/selling-tickets-and-promo-codes` (five languages); Terms 1.5-draft §7 and §8; legal item E10.
- **Checked**: core and services unit tests (`refundPolicy.test.ts`, `buyerCancelGate.test.ts`); integration suite `refund-policy.integration.test.ts` (constraint, guard both ways, paid refusal under no refunds, refusal after the start) plus `payment-gate` and `ticket-transfers` on the local stack; type checks of core, services, web and app; `check:i18n`; `check:docs`. Not walked in a browser or on a device.

## 78. Group tickets and group prices (2026-11-19)

- **What**: a ticket type can admit several people (`ticket_type.admits`, 1–20: a Couple, a table); one purchase at the type's price issues one ticket per person (decision X39). An event can offer up to three automatic group prices by the number of tickets in one order (`event_group_discount`); a promo code never adds to them — each ticket gets the larger, and a code that is not better is not used or spent. Part 1 of the shows, seats and pricing plan (`docs/specifications/shows-seats-and-pricing.md`, decisions Y1–Y12; runs of shows, assigned seats, passes, complimentary tickets and copying a listing come next).
- **Counting**: every stored count stays people (`ticket_type.quantity` places, `ticket_checkout.quantity` tickets, a multiple of the line's `admits`; `unit_price` is one purchase), so capacity, issuance, restock and per-ticket refunds (`total_price / quantity`) are unchanged. Screens and API inputs speak in purchases; the services multiply by `admits`.
- **Pricing**: `@abonten/core/checkoutPricing` `priceOrder` is the one rule for `validateCheckoutCore`, the basket, Pay small small (no discounts there) and both live previews. `create_ticket_checkout` now refuses a ticket type of another event and a line that is not whole purchases.
- **Switch**: the feature flag `tickets.group_pricing` (off; Admin › Markets › Feature flags, `allowSubjects` = the organizer or team id plus the person's id). Ordinary tickets need nothing; a listing already set up keeps selling if the flag goes off.
- **Docs**: `docs/architecture/group-tickets-and-prices.md`. Migration `20261119200000_group_tickets_and_group_prices`. Tests: `packages/core/src/groupPricing.test.ts`, `packages/services/src/__integration__/group-pricing.integration.test.ts` (a Couple paid end to end).

## 79. Runs of shows and copying a listing (2026-11-19)

- **What**: on a published listing the organizer adds shows on a weekly pattern (days, times, first and last day, length; `@abonten/core/showRuns`, up to 60 a request, venue time) or makes a separate copy on a new date. Website Manage › Details › Shows; app Shows and copies (`organizer/events/[eventId]/shows`).
- **How**: a run is a series of ordinary events (`event_series`, `event.series_id`), each made by `event_add_show` (service role, one transaction, idempotent per show): details, venue, ticket types at full stock with sale windows moved, group prices, refund policy, running promo codes, promoter terms, Pay small small and sending switches. Each show therefore has its own seats, door list, cancellation and payout 48 hours after it — nothing on the money path changed.
- **Listed once**: `_explore_event_candidates`, `search_events` and `search_suggest` keep one row per run (the earliest matching show); `get_event_shows` (public) feeds the show picker on each show's page. Clients cannot set `series_id` (`guard_event_series_column`).
- **Docs**: `docs/architecture/show-runs.md`. Migration `20261119210000_show_runs`. Tests: `packages/core/src/showRuns.test.ts`, `packages/services/src/__integration__/show-runs.integration.test.ts`.

## 80. Assigned seats (2026-11-19)

- **What**: seating plans (`seating_plan` → `seating_section` with `rows` jsonb, front first) owned by the organizer or team; an event uses one (`event_seating`) and each ticket type sells a section (`ticket_type.seating_section_id`). Website Manage › Details › Seating (`ManageEventSeatingCard`); the app shows seats on tickets and the attendee list.
- **How**: an AFTER INSERT trigger on `ticket` (`ticket_assign_seat`, advisory lock per event) seats every issued ticket whatever the path: beside its order's seats, else the centred run for the whole order in the frontmost row with room, else the best single seat; `ticket_seat` (primary key per seat) makes double seating impossible; `ticket_release_seat` frees a cancelled ticket's seat. `ticket_type_section_check` (deferred) keeps a section's places for sale plus seats given within its seats, so issuance is never refused for want of a seat.
- **Seating after the first sale (2026-11-24)**: an event's seating can be set or changed until a seat is given to one of its tickets (before: until its first confirmed ticket). `event_seating_set()` (service role only, one transaction, called by `setEventSeatingCore` after the organizer check) holds the event, its ticket types and live tickets without waiting (retried ~3 s, so a sale, refund or move in flight never deadlocks with it), refuses when seats are given or a section can't hold what is sold or held for it, sets the plan and sections, then seats every active/checked-in ticket of a now-seated type earliest purchase first with the same chooser as at issue (`_ticket_seat_give`, which `ticket_assign_seat` now calls), and writes one `ticket_seat_assigned` notice per holder (pushed by `trg_notification_queue_app_push`, worded in the holder's language). The website card says beforehand how many sold tickets will be seated. Migration `20261124090000_seat_sold_tickets` (fingerprinted); tests `seat-sold-tickets.integration.test.ts`.
- **Docs**: `docs/architecture/assigned-seats.md`. Migration `20261119220000_assigned_seats`. Tests: `packages/services/src/__integration__/assigned-seats.integration.test.ts`.

## 81. Complimentary tickets (2026-11-20)

- **What**: an organizer (or a team member with `events.manage`) gives free tickets of one of an event's types to a named person (username or phone of an account): website Manage › Details (`GiveComplimentaryCard`), app `organizer/events/[eventId]/comps`. Real tickets on the recipient's account — own codes and QR, seated, checked in, transferable — taken from the type's stock and the event capacity; no payment, earning or fee; never refunded. The recipient gets the `complimentary_tickets` notice; the door list marks them "Free ticket" (`@abonten/core/complimentary`).
- **How**: `giveComplimentaryTicketsCore` (`@abonten/services/comps`) checks the acting account owns the event, finds the recipient, makes a code + QR per ticket, then `issue_complimentary_tickets()` (service role only) writes one `ticket_checkout` (`paid`, price/discount/total 0, `complimentary_by`, `complimentary_note`), the tickets (`metadata.complimentary`, no transaction) and the attendance rows in one transaction. Inserted already paid, so the reward triggers (on a change of status) never count a gift as a purchase.
- **Docs**: `docs/architecture/complimentary-tickets.md`. Migration `20261120090000_complimentary_tickets`. Tests: `packages/services/src/__integration__/complimentary-tickets.integration.test.ts`.

## 82. Passes for several shows (2026-11-20)

- **What**: on a run of shows (§79), an organizer sells a pass — a ticket type with `pass_shows` = N on every show still to come (website `ManageEventPassCard`, app Shows and copies). The ticket bought admits to its show and its money settles with that show; the holder chooses N − 1 other shows from the ticket (website `PassShowsPanel` in the ticket view, app `features/passes/PassShowsPanel`), each a ticket of its own from that show's pass stock and seats, with no money moved.
- **How**: `event_series_add_pass`, `ticket_pass_state`, `ticket_pass_claim` (service role only) through `@abonten/services/passes/showPassCore`; a choice is a `paid` checkout of price 0 with `pass_ticket_id` (no foreign key, to keep Data API embeds between `ticket` and `ticket_checkout` unambiguous) and a ticket with `metadata.pass`. `ticket_pass_host_cancelled` cancels chosen shows still to come when the pass is cancelled; `buyerCancelGate` refuses a buyer cancelling a pass once a chosen show has started; `event_add_show` copies `pass_shows`; `updateEventTicketTypesCore` keeps a pass a pass by name.
- **Docs**: `docs/architecture/show-passes.md`. Migration `20261120100000_show_passes`. Tests: `packages/core/src/showPasses.test.ts`, `packages/services/src/__integration__/show-passes.integration.test.ts`.
- **Fixes (2026-11-20, migration `20261120120000_pass_choices_and_show_copies`)**, found walking the app on a phone: a ticket chosen with a pass is not a pass itself (`ticket_pass_state` / `ticket_pass_claim` check that the ticket's checkout names no pass; before, choices could chain into every show of the run); `event_add_show` copies the seating plan and each type's section to a new show or copy, and refuses a listing Abonten has hidden or removed (its shows came out visible). `addEventShowsCore` passes a database refusal on as 409.

## 83. Ticket holders and hidden listings (2026-11-20)

- **What**: when Abonten hides a listing (`moderation_state = 'hidden'`), the people holding tickets for it still read the event, so their tickets keep it in My Tickets (web and app) and they can open their QR codes and refunds. Before, hiding a listing made its tickets vanish, because the ticket lists join ticket → ticket_type → event and `event_select` (and `ticket_type_select` through it) hid the event. Removed listings stay invisible to holders. Owner's decision.
- **How**: a second permissive SELECT policy on `event`, `event_select_ticket_holder`, for `authenticated` only: `moderation_state = 'hidden' and id = any((select public.ticket_holder_event_ids())::uuid[])`. `ticket_holder_event_ids()` is SECURITY DEFINER (reading `ticket` under RLS would read `event` again), STABLE, read once per statement, executable by `authenticated` and `service_role`, not `anon`. Discovery is unchanged (lists and search filter moderation themselves); a holder only gains the events they hold tickets for.
- **Passes**: a pass no longer offers or takes a show Abonten has hidden or removed (`ticket_pass_state`, `ticket_pass_claim`, migration `20261120150000_pass_skips_hidden_shows`); its own show and shows already chosen stay listed.
- **Docs**: `docs/admin/reports-and-moderation.md`. Migration `20261120140000_ticket_holders_see_hidden_events`. Tests: `packages/services/src/__integration__/hidden-event-ticket-holders.integration.test.ts`.

## 84. Moving an event to a new date (2026-11-20)

- **What**: an organizer (or a team member with `events.manage`) moves a published single-date event that has not started, and that people hold tickets for, to a new date with a message (website Manage › Details › `ManageEventRescheduleCard`; app `organizer/events/[eventId]/reschedule`). Every holder gets an urgent pushed notice (`event_rescheduled`) and an email (`EventRescheduledEmailTemplate`, after the response); on their ticket (`RescheduleNotice`, web and app) they keep it or give it back for the ticket price **and the service fee**, whatever the refund policy, for 7 days and no later than 48 hours before the new date. At most two moves.
- **How**: `event_reschedule()` (service role) checks and moves the event, every live ticket's `expires_at` and running Pay small small plans, records `event_reschedule` and writes the notices; `@abonten/services/events/eventRescheduleCore` wraps it and the holder side (`refundAfterRescheduleCore` → `cancelEventTicketsCore` with `afterReschedule`: no policy gate, `ticket.refund_includes_fee`). `refund_prepare` adds the fee share of such tickets (`_refund_fee_share`), recorded in `transaction_refund.fee_amount` and as negative fee revenue by `_refund_fee_adjustment`. Credit and Pay small small payments keep their whole-payment path (fee kept). The app re-arms its own reminders from the live date (`useRemindersSync`). `updateEventCore` rewrites a multi-date schedule only when it changed (an unchanged save used to null `occurrence_id` on tickets, checkouts and plans).
- **Docs**: `docs/architecture/event-reschedule.md`; decisions RS1–RS4; legal E11. Migration `20261120170000_event_reschedule`. Tests: `packages/core/src/eventReschedule.test.ts`, `packages/services/src/__integration__/event-reschedule.integration.test.ts`.

## 85. Tours: shows of a run at other venues (2026-11-20)

- **What**: a run of shows (§79) can tour. On the Shows card (website Manage › Details) and the app's Shows and copies screen, "Where" is *At this venue* or *At another venue* (an Abonten place, or an address from the suggestions or the map); the shows and copies made next go there. "Add one show" adds a single date beside the weekly pattern. Buyers see the run once, at the show nearest them when the list knows where they are, and the show picker groups a tour by venue.
- **How**: `@abonten/services/events/eventShowsCore` resolves the venue (a published, visible place; or an address whose country and time zone come from its point via `resolveListingLocation`) and refuses another country; `event_add_show` gained `p_place_id`, `p_latitude`, `p_longitude`, `p_address`, `p_country_code`, `p_timezone`, re-checks the place and country, uses the new venue's zone, and does not copy the seating plan to a venue more than 100 m away. The same-time rule is per venue. `get_event_shows` returns `place_id`, `venue_name`, `venue_address`, `city`; `@abonten/core/showRuns` `groupShowsByVenue`. `_explore_event_candidates`, `search_events` and `search_suggest` order a run's shows by distance to the reader (whole kilometres) before the start time.
- **Docs**: `docs/architecture/show-runs.md` §3a. Migration `20261120190000_tours`. Tests: `packages/core/src/showRuns.test.ts`, `packages/services/src/__integration__/tours.integration.test.ts`.

## 86. Moving an event: a new venue, one date, postponed (2026-11-20)

- **What**: Move or postpone (§84) now covers a new venue in the same country (alone or with a new date; never for a seated event), one date of an event with several dates (only its holders told and refunded), and "postponed, new date to come" for a single-date event. While postponed the event keeps its old dates with `event.postponed_at` set: nothing is sold, it leaves every list and search, sends no reminder, admits nobody, is not settled or retired, and its Pay small small plans wait; holders may give tickets back (ticket price and fee) until the organizer sets the new date with an ordinary move.
- **How**: `event_reschedule()` takes `p_occurrence_id`, `p_postpone` and the venue (`p_place_id`, or `p_latitude`, `p_longitude`, `p_address`, `p_country_code`, `p_timezone` resolved by `@abonten/services/events/resolveEventVenue`); `event_reschedule` records `kind`, `occurrence_id`, `venue_moved` and the old and new venues; `cancelEventTicketsCore` takes `occurrenceId`. The postponement is checked in `create_ticket_checkout`, `issue_free_ticket`, `ticket_pass_claim`, `_explore_event_candidates`, `_search_event_pool`, `event_reminders_enqueue`, `ticket_plan_work_due`, `is_event_settled`, `_event_settles_at`, `retire_ended_events`, `checkInTicketCore`, the plan sweep and the ticket lists and event pages. Clients cannot set or lift it (`guard_event_postponed_column`).
- **Docs**: `docs/architecture/event-reschedule.md` 1.1; decisions RS5–RS8; legal E11. Migration `20261120210000_reschedule_venue_dates_postpone`. Tests: `packages/core/src/eventReschedule.test.ts`, `eventCta.test.ts`, `notifications/notices.test.ts`, `packages/services/src/__integration__/event-reschedule-more.integration.test.ts`.

## 87. Texts when an event moves (2026-11-20)

- **What**: when an organizer moves or postpones an event (§84, §86), every holder with a verified phone in a market whose text rail is Hubtel also gets one short text in their language with a link to their tickets (decision RS3 changed at the founder's request).
- **How**: `rescheduleEventCore` queues the texts (`event_reschedule_queue_texts()` → `event_reschedule_text`, service role only, no phone stored); `@abonten/services/events/rescheduleTextsCore` sends them after the response (web action and app route) and from the `reschedule-texts` pg_cron job (`run_reschedule_text_dispatch()` → `POST /api/jobs/reschedule-texts`, notification-delivery token). Rows are claimed with row locks; at most 1,000 per move; refused or unanswered texts are not retried. `RESCHEDULE_TEXTS_KILL_SWITCH` stops them.
- **Docs**: `docs/architecture/event-reschedule.md` §4a. Migration `20261120220000_reschedule_texts`. Test: `packages/services/src/__integration__/reschedule-texts.integration.test.ts`.

## 88. The fee back for Abonten Credit and Pay small small after a move (2026-11-20)

- **What**: after an organizer moves or postpones an event (§84, §86), every holder who gives tickets back gets the ticket price and the service fee, whatever they paid with: cash (§84), Abonten Credit (partly or wholly), or a finished Pay small small purchase; and a running Pay small small plan cancelled while the move's refunds are open gives back everything paid.
- **How**: `whole_payment_fee(p_transaction_id, p_require_flags)` (service role) is the payment's service fee when every ticket of it was given back after a move (`ticket.refund_includes_fee`); `issueRefundCore` adds it before splitting by tender, `cancelEventTicketsCore` adds it to the holder's quote, and the replaced `record_fee_refund_adjustment()` records it as fee revenue given back. Plans: a new end reason `event_moved` (constraint widened), chosen by `cancelTicketPlanCore` when `@abonten/services/events/rescheduleWindow` `moveRefundOpenFor` says the move's window is open; the replaced `ticket_plan_release()` then refunds everything paid.
- **Docs**: `docs/architecture/event-reschedule.md` 1.3 §4, `docs/architecture/ticket-plans.md`. Migration `20261120230000_reschedule_fee_refunds`. Tests: the after-move cases in `credits-ticket-redemption.integration.test.ts` and `ticket-plans.integration.test.ts`.

## 89. Social distribution: tagged links, the Monday views note, install then open (2026-11-21)

- **What**: Abonten posts every new event and place on its own channels so listers get reach, and shows them it worked. Links it posts carry `?src=<channel>` (`@abonten/core/social/linkSources`: ig, x, wa, tt, fb). A listing's page view on the website or in the app records the channel (`event_analytics_event.source`, `place_analytics_event.source`; unknown tags stored as none). Every Monday at 09:00 UTC each account whose listings were viewed in the past week gets one notice ("Your listings had N views this week", the most viewed listing, how many came from Abonten's own posts) in the inbox and as an optional `social` push; a team's Owners get copies.
- **How**: website `EventViewLogger` / `PlaceViewLogger` → `logEventView` / `logPlaceEngagement`; app `useLogEventView` / `useLogPlaceView`, the tag carried by `app/+native-intent.ts`. `listing_views_weekly_notices()` (service role only; once a week via `listing_views_weekly_run`), pg_cron `listing-views-weekly`. The notice id `listing_views_weekly` is in `SOCIAL_TYPES` and `_notification_optional_category` (kept identical).
- **Admin › Social posting queue**: `social_queue_setting` / `social_post` (service role only). Job `social-queue-listings` (*/15, `social_queue_listings()`) queues newly published public listings (the Explore rule for events, a run once) for `ig_story`, `x`, `wa_channel`, up to `daily_cap` (12) a day; job `social-queue-roundups` (07:00 UTC Mon/Fri, `social_queue_roundup()`) queues "What's on in Accra this week" / "This weekend in Accra" (up to 10 events inside the Accra city radius) for `ig_feed`, `x`, `wa_channel`. Captions, `withLinkSource`-tagged links and share-kit pictures are computed on read in `@abonten/services/admin/social`, never stored. Instagram is posted by hand by the founder; X and the WhatsApp Channel by an operator; each item marked posted/skipped (audited). Permissions `social.view` / `social.manage`. Nothing posts automatically.
- **Install then open the listing**: event and place pages carry Safari's Smart App Banner (`smartAppBanner`) and, on Android phones only, "Get the Abonten app" → `/go/app?open=<listing path>&src=<code>`, whose Play link carries the pair as its install referrer; the app opens that listing once on its first start, within 48 hours of the install (`useInstallListingOpen`, reading through `apps/mobile/src/lib/installReferrer.ts`, which friend invites share, each with its own once-per-install flag). Only `/events/<code>` and `/places/<slug>` are accepted (`appOpenTarget`, `@abonten/core/social/appLinks`). On the 1.0.0 binary the listing opens on the second start. No native build.
- **Lister handles and the roundup video (2026-11-22)**: Abonten's own accounts are small, so posts borrow the lister's audience. Organizers add Instagram, X, TikTok and Facebook in Edit profile (website `updateUserDetails`, app `PATCH /api/mobile/profile` / `api.profile.update`, both `@abonten/services/profile/updateProfileCore`, written with the person's own session) into `user_info.social_links` (migration `20261122100000_organizer_social_links`): only https profile addresses on the network's own domains or an @handle, stored canonical (`@abonten/core/social/listerSocialLinks`), the database check `social_links_valid()` refusing any other shape, cleared when an account is deleted. Admin › Social shows each listing's lister accounts with Copy (a place's `place.social_links`; an event's organizer's, else its venue's), adds `via @handle` to X captions (kept before hashtags within 280) and a mention / Collab tip to Instagram items; never an invented handle. Each roundup gets **Make video (Reel / TikTok)**: a 1080×1920 slideshow (cover 3 s, each event's Story picture 2.5 s, crossfade, ≤ 30 s, no sound) recorded in the browser with MediaRecorder, MP4 preferred (`@abonten/core/social/roundupReel`, `RoundupReelMaker.tsx`). Not yet: links on the public profile, a team's own links. The app's Edit profile needs an app update (`QUERY_CACHE_VERSION` 3). Test: `organizer-social-links.integration.test.ts`.
- **Docs**: `docs/architecture/social-distribution.md`. Migration `20261121230000_listing_view_sources`. Tests: `packages/services/src/__integration__/listing-views-weekly.integration.test.ts`, `apps/web/e2e/app-links.spec.ts`, `packages/core/src/social/appLinks.test.ts`.
- **Follow links** (2026-11-22, founder's decision; `docs/architecture/social-distribution.md` §7): the WhatsApp Channel joined X, Instagram and TikTok in `SOCIAL_LINKS` (`@abonten/core/brand/socialLinks`, key `whatsapp`; footers and the app drawer show it; the homepage `Organization` `sameAs` lists only links marked `profile`, so not the channel, whose invite-code address identifies nothing). A "Follow Abonten for what's on in Accra" block (city = `ROUNDUP_CITY`) with the four channels comes after the main content: website checkout once a ticket payment succeeded and nothing else is left to pay, the event page after a free registration, a completed Pay small small plan, every Abonten Weekly page (static, the pages stay cached) — `apps/web/src/components/molecules/FollowAbonten.tsx`; the app's payment screen after a ticket payment, the free registration card, a completed plan — `apps/mobile/src/components/app/FollowAbonten.tsx`; the ticket email (purchases and free registrations) as plain text links — `EmailFollowAbonten`. Words `common:followAbonten.*`, `common:abontenOnNetwork.whatsapp`, `emails:common.followAbonten`. App part needs an app update (JS only).

## 90. Ticket notes and holiday hours (2026-11-23)

- **What** (founder's decision of 23 Nov 2026, for venues such as an amusement park): (A) a ticket type can say what it includes, a one-line note under its name ("Kids: ages 3–12", "Entry + 50 ride credits"); (B) a place can set special dates in its opening hours (a holiday closed all day, or other hours, with an optional name such as "Christmas Day") that replace that day's weekly hours for the place page and for "open now"; (C) a place service priced 0 shows as "Free" (whether or not prices are shown).
- **Data** (migration `20261123091000_ticket_notes_holiday_hours`): `ticket_type.description` (≤ 140 characters, one line, no links: CHECK `ticket_type_description_check`, the rule `@abonten/core/ticketTypeNote` on `plainNote`); `place_special_hours` (one row per place and date of its own calendar, unique `(place_id, special_date)`, `is_closed` or both times, an optional `label` ≤ 60, the same plain-text rule). `place_special_hours` is protected like `place_opening_hours`: public read for a published place, writes by the owner or a team acting with `places.manage` (`acting_accounts`), `guard_restricted_account`, anon select only.
- **Ticket notes**: written by `create_event` (from `p_ticket_types[].description`), the full editor `updateEventTicketTypesCore` before the first sale, and the notes-only `updateTicketTypeNotesCore` at any time (web `updateTicketTypeNotes`, `PUT /api/mobile/organizer/events/:eventId/ticket-types/notes`): the note changes no money, so it stays editable after the first sale (no `guard_*` trigger touches it). Copied by `event_add_show` (a run's new show or a copy). Shown under the ticket's name in the event page picker and checkout (web and app), the organizer's ticket editor and Insights › Ticket types (web), the app's event overview and passes; kept in drafts.
- **Special dates**: `@abonten/services/places/placeSpecialHoursCore` (owner's own client; today or later, ≤ a year ahead, ≤ 60 upcoming; adding a date replaces it; past rows cleared when the owner adds one, no job) via web `addPlaceSpecialHours` / `removePlaceSpecialHours` and `POST /api/mobile/organizer/places/:placeId/special-hours`, `DELETE …/special-hours/:id`; owner editors on the website (Manage › Hours & Status) and the app (Edit place); the public place page (web and app) lists the next 30 days' special dates and uses them for "Open now / Closed".
- **Open now**: a special date replaces only its own date's weekly hours; yesterday's hours that run past midnight still count after midnight, whichever kind. All four SQL copies (`place_is_open_now`, `_place_open_now`, the bodies written into `get_filtered_places` and the "Open now" row of `get_explore_place_sections`) read today's and yesterday's special dates first, still one lookup a place, never a function call a place; `@abonten/core/computePlaceOpenStatus` / `isPlaceOpenNow` mirror them (6th / 5th argument). `place_is_open_now` now sets `plan_cache_mode = auto` (it is called once a card inside list functions that force custom plans). The long functions were changed at named anchors, each checked against its fingerprint; `create_event` and `event_add_show` at anchors only, so a later migration that replaces either whole must keep `description`.
- **Docs and tests**: `docs/architecture/ticket-notes-and-special-hours.md`; `explore-lists.md` 1.2; help pages `organizers/selling-tickets-and-promo-codes` and `place-owners/managing-your-place` in five languages. Tests: `packages/core/src/placeSpecialHours.test.ts`, `ticketTypeNote.test.ts`, `packages/services/src/__integration__/ticket-notes-holiday-hours.integration.test.ts`, the five-way "open now" agreement in `explore-lists.integration.test.ts`. The app part needs an app update (JS only; `QUERY_CACHE_VERSION` 4) and the migration live first: the app reads `place_special_hours` directly.

## 91. Same-day sales: keep selling while it's on (2026-11-23)

- **What**: the founder's decision of 23 November 2026. An amusement park open 11:00–19:00 with a daily entry could not sell today's entry online once it opened, because a ticket was only sold for a session that had not started. An organizer now chooses, per event, when online sales close for each session (a date of an event with several dates, a single-date event, a show of a run): **when it starts** (the default, unchanged for every existing event) or **when it ends / 30 minutes / 1 hour / 2 hours before it ends**, never earlier than the start. Free registration follows the same rule.
- **How**: `event.sales_close_before_end_minutes` (null or 0/30/60/120, CHECK). One rule in `@abonten/core/eventPurchaseEligibility` (`sessionSalesCloseAt`, `isSessionOnSale`; `resolveOccurrenceState(starts, ends, occurrences, { now, salesCloseBeforeEndMinutes })` now returns `nextPurchasable` = a session on now that still sells before the next one to come, plus `salesCloseAt` and `onNow`; `validatePurchaseOccurrence` takes the same options; a plain number keeps the default rule) and its SQL twin `public.event_session_sales_close_at(starts, ends, minutes)`. Enforced by `create_ticket_checkout`, `issue_free_ticket`, `ticket_pass_claim` and `ticket_pass_state` (`started` now means "no longer on sale"), each made again whole and fingerprinted, and by `validateCheckoutCore` / `registerForFreeEventCore`. `ticketPlanCore` passes the default on purpose (Pay small small needs 48 h before its date). The payment attempt and the basket don't check the time (a 30-minute hold opened before the cut-off can be paid, as before). Written by `postEventCore` after `create_event` and by `updateEventCore` (omitted = kept, so older app builds don't reset it; a value off the list is a 400), copied to new shows by `addEventShowsCore` after `event_add_show` (that function was not made again).
- **Screens**: website create/edit forms (`SalesCloseSelect`, outside the edit form's locked fields: it only changes sales to come), app wizard ticket step + review and the edit screen (`SalesClosePicker`); `POST /api/mobile/events`, `PATCH /api/mobile/organizer/events/:id` and `@abonten/api-client` carry `salesCloseBeforeEndMinutes`, drafts the choice (`salesClose`). The event page (website `EventDateSelector` / `AttendingButton` / `EventStatusBanner`; app `event/[id]`, `buy/[eventId]`, `useFreeRsvpFlow`) lets a session that is on be picked and says "On now — tickets on sale until 18:00" on the event's clock (`salesCloseClock`). Words `events:salesClose.*`, `server:salesClose*` in six languages (Akan in English).
- **Unchanged**: no buyer cancels once the show has started (`buyerCancelGate`), postponed events sell nothing, capacity / seats / ticket-type sale windows, the ticket's `expires_at` (the event's end), check-in, settlement 48 h after the end, complimentary tickets (already until the end).
- **Docs**: `docs/architecture/ticket-sales-window.md`. Migration `20261123090000_same_day_sales`. Tests: `packages/core/src/eventPurchaseEligibility.test.ts`, `packages/services/src/__integration__/same-day-sales.integration.test.ts`. The app part needs an app update (JS only).

## 92. Open-amount tickets: the buyer chooses the amount (2026-11-23)

- **What** (founder's decision of 23 Nov 2026, for Shornaa Island, an Accra amusement park that sells ride credits at its gate): a ticket type can let the buyer **choose the amount**. The organizer sets a lowest amount, a highest amount and a step; the buyer types an amount (or taps a quick pick) and gets **one ticket, one QR code, for that amount**; the door shows "Paid GH₵150" so staff load that many credits. The same mechanism serves "pay what you want (minimum X)" entry and table deposits; the type's one-line note (§90) says what the amount buys. **Switched off** behind the feature flag `tickets.open_amount` (per organizer, like `tickets.group_pricing`); legal item M6 (prepaid venue credits, e-money) must be answered before it is switched on for a credit seller.
- **Data** (migration `20261123120000_open_amount_tickets`): `ticket_type.amount_mode` (`fixed` default | `open`), `min_amount`, `max_amount`, `amount_step` (major units; `price` holds the minimum, so "From GH₵X" keeps working); CHECKs for the range and the shape (an open type admits 1, is never a pass, a seating section or the FREE tier); trigger `ticket_type_amount_precision` (the currency's decimals, whole steps counted in minor units with `major_to_minor`); `guard_ticket_type_amount` (a client session cannot change the mode or range once a checkout line exists); `ticket_checkout.open_amount` (stamped by `create_ticket_checkout`, CHECK one ticket, no discount, `total_price = unit_price`).
- **Money path**: `validateCheckoutCore` takes `amounts` beside `quantities` (web `validateCheckout`, `POST /api/mobile/checkout/validate`), checks the amount with `@abonten/core/openAmountTickets` and prices with `priceOrder`: an open line is one ticket at the amount, never discounted by a promo code or a group price and not counted towards a group (`discountableTickets`). `create_ticket_checkout` (made again whole, fingerprinted) re-checks the range, steps, decimals, quantity 1 and no discount; fixed lines keep the price check. The service fee goes on top as usual (`platform_fee_config`); a ticket's share stays `total_price / quantity` = the amount, so issuance, refunds (refund policy, `buyerCancelGate`) and the organizer's earning need nothing new. Refused: Pay small small (`startTicketPlanCore`, `ticket_plan_create`), complimentary tickets, seating sections, the basket stepper. `create_event` and `event_add_show` write / copy the four columns (anchored in-place change).
- **Screens**: organizer editors (website event form + Manage › Details; app wizard + Edit event) offer **Price: Fixed / Buyer chooses the amount** when the flag is on (`getEventForEditCore.open_amount_enabled`); the website checkout dialog and the app buy screen show an amount field with the range and quick-pick chips; order summary, checkout and the ticket show the amount; the door (`checkInTicketCore` → `ticket.paidAmount`, read with the service role before the ticket moves) shows "Paid GH₵150" and the note on the website and in the app. Words `core:openAmount.*`, `server:openAmount*` in six languages (Akan in English).
- **Docs and tests**: `docs/architecture/open-amount-tickets.md`; legal M6; design-only follow-up `docs/specifications/venue-credit-vouchers.md` (vouchers sold from a place page, not built). Tests: `packages/core/src/openAmountTickets.test.ts`, `packages/services/src/__integration__/open-amount-tickets.integration.test.ts`. The app part needs an app update (JS only) and the migration live first.
- **Follow-up fixes (same day, founder-approved)**: an open type's price shows its range wherever one type's price stands alone (`openAmountRangeLabel`: Insights › Ticket types on the website and in the app; the website's event page says "From" when a type is open); the holder of a ticket someone sent them sees the amount paid, read by `@abonten/services/tickets/heldTicketPaidAmountsCore` with the service role for the current `ticket.user_id` only (website ticket lists; app `GET /api/mobile/tickets/:ticketId/paid-amount`), `ticket_checkout` stays the buyer's; the promo code entry is hidden while every line is an open amount (`promoCodeEntryShown`); the door's words are one rule, `checkedInTicketLines` (`core:openAmount.paidAtDoor`), for the website's check-in and the app's scanner; the app's amount field carries the currency inside it (`Input` `prefix`). Alongside: the website's ticket editor edits notes in place before the first sale (§90), and "Remind me" is offered only while a date is still to come (`@abonten/core/reminderStart`, app event screen and card menu). No migration; the app part needs an app update (JS only).

## 93. The On Abonten showcase (2026-11-26)

- **What** (the founder's idea of 26 Nov 2026, approved the same day: "go with your picks and build the showcase"): a moving wall of the hosts (organizers, people or teams) and places that are on Abonten. Two rows, **Hosts** and **Places**, drift slowly in opposite directions; each tile shows the picture, the name with the existing Verified mark (organizer/team badge, `place.verified`), a "next up" line (a host's next event "Fri, 4 Dec · Afro-house night" on the event's own clock; a place's next event there, else "Open now", else its kind and area), a pulsing dot when something of theirs is on today or this weekend, and the existing Follow button. Tapping opens the profile or place page. Titled "On Abonten", never "partners" or "trusted by" (legal P1, P2). **Ships off** (`showcase_program_setting.enabled = false`, audience `staff`, plus `SHOWCASE_KILL_SWITCH`); nothing seeded.
- **Where**: the website's landing page (below "Explore a city"), web Explore and the app's Explore tab (Events and Places tabs, after "Around you"), and "See all" (`/on-abonten`, app `on-abonten` screen). The wall for a point is its market's, plus that launched city's entries.
- **Data** (migration `20261126100000_on_abonten_showcase`; new tables and functions only, none replaced): `showcase_program_setting` (switch, audience staff/beta/all, `min_per_row` 4, `max_per_row` 24), `showcase_entry` (host account or place, market, optional `market_region`, staff order, note; once per market), `showcase_daily_count` (taps, follows per entry per market day). Functions (service role only): `_showcase_subject_state` (why each host/place would not show: deleted, suspended/banned, frozen team, no upcoming event by the Explore rule (postponed, hidden, removed, restricted and ended events don't count), ownerless, banned owner, staff-listed and unclaimed, not published, moderated, permanently closed, market not live; the Explore rule called once per kind, never per row), `showcase_wall` (picks the entries that show in staff order, then builds tile fields only for those, with the viewer's follow state), `showcase_admin_entries`, `showcase_subject_check`, `showcase_entry_add`, `showcase_entry_move`, `showcase_count`. All tables RLS on, no policies, no client privileges (the migration checks it).
- **Code**: types `packages/types/src/showcaseType.ts`; pure rules `packages/core/src/showcase/rules.ts` (rows below the minimum, the next-up line, today or this weekend in a zone, the audience); validation `packages/validation/src/showcaseSchemas.ts` and the console's in `adminSchemas.ts`; services `packages/services/src/showcase/` (programme, wall, directory, tap and follow counting) and `packages/services/src/admin/showcase/`. Web: actions `apps/web/src/actions/showcase/`, components `apps/web/src/showcase/` (CSS drift `showcaseDrift` in `globals.css`), the `/on-abonten` page; mobile API `GET /api/mobile/showcase`, `GET /api/mobile/showcase/directory`, `POST /api/mobile/showcase/tap` (`api.showcase`). App: `apps/mobile/src/components/showcase/` (Reanimated frame callback on the UI thread), `src/features/showcase/useShowcase.ts`, `app/(app)/on-abonten.tsx`; not in the offline persist allowlist (follow state is personal). The follow paths take `showcaseEntryId` (`followSchema`, `setFollowCore`, both FollowButtons, `api.content.setFollow`) and count only a new follow, once a day per person and entry. Admin: `apps/admin/src/app/(console)/showcase/`, actions `apps/admin/src/server/actions/showcase.ts`, sidebar "Showcase"; permissions `showcase.view` / `showcase.edit` (live matrix seed + `@abonten/core/adminPermissions`), settings changes behind step-up, everything audited.
- **Motion manners** (WCAG 2.2.2): slow drift; paused under the pointer, on focus, under a finger, off screen (web) / when Explore is not in front or the app is in the background (app); a Pause/Play button on the website; still under reduced motion (and a screen reader in the app); the repeated copies hidden from screen readers and focus.
- **Docs and tests**: `docs/architecture/showcase.md`, `docs/admin/showcase.md`, legal P1–P2, decisions SC1–SC4. Tests: `packages/core/src/showcase/rules.test.ts`, `packages/services/src/__integration__/showcase.integration.test.ts`, rows in `function-grants.integration.test.ts`, `apps/web/e2e/seo.spec.ts` (`/on-abonten` is a 404 while off). **Not done**: telling hosts their taps and follows in the Monday note (SC4), paid Featured placement (SC1), an app link for `/on-abonten`. The app part needs an app update (JS only) and the migration live first.

## 94. Claiming a place: invites and ownership disputes (2026-11-26)

- **Why** (founder's approval of 26 Nov 2026, "in the best possible way"): every place page, including places with a real owner and Verified places, invited every visitor to "Claim this Place". That read as if the business did not run its own page, invited hijack attempts and undercut the Verified badge.
- **One rule, web and app** (`@abonten/core/placeClaimInvite`, unit-tested): `placeStewardship` says who is behind a place: `owner_deleted` (the owner's account was deleted, §75.15), `listed_by_abonten` (not claimed and owned by an active staff account: `user_info.is_admin`, kept in step with `admin_user`, now read by `PLACE_OWNER_EMBED`), else `owner`. `placeClaimInvite` gives the viewer `none` (owner, or a member of the owning team: web `useActingContext`, app `useActingTeams`), `pending` (their own waiting request), `claim` (nobody is behind the place: the prominent "Claim this place" in the website's hero and the app's card; the deleted-owner card of §75.15 stays) or `dispute` (someone runs it, claimed or not, Verified or not: no button, a quiet "I own this business" in the place's "…" menu; the website's hero flag became `PlaceMoreMenu` with Report and the dispute item, the app's header flag a ⋯ with `PlaceActionsSheet`). A suspended or banned owner is still the owner. Signed-out visitors see the entry and sign in first. Unknown state (an older cached place without `is_admin`, the viewer's request or teams not loaded) never invites a claim.
- **The form** (`ClaimPlaceModal` / `ClaimPlaceSheet`, `mode: "claim" | "dispute"`): dispute wording ("Another account manages this place… nothing changes while staff review it"), an explanation of at least 10 characters (`DISPUTE_NOTE_MIN_LENGTH`; the website's action checks too), and a "you can ask again from {date}" notice instead of the form while a refusal keeps the person waiting. The website's form now uploads up to three proof documents like the app (`@abonten/core/placeClaimDocuments`, `apps/web/src/places/utils/uploadClaimDocument.ts`; the action answers the new claim's id). The app's refusals are translated (`placeClaimRefusal`).
- **Database** (migration `20261126140000_claim_invite_disputes`, all service-role only): `place_listed_by_abonten(owner, claimed)`, which the On Abonten showcase's `not_claimed` (§93) now calls too: `_showcase_subject_state` is replaced after a fingerprint check (2490da71… → 3f316176…, only that line changes), so the migration needs `20261126100000_on_abonten_showcase` applied first; `place_claim_situation(place, claimant)` → `owner` / `team_member` / `owner_deleted` / `listed_by_abonten` / `dispute`; trigger `place_claim_request_guard` (before insert, every path: website action, the app's direct insert, Field Ops claim assistance) refuses `place_claim:runs_place` (owner or team member) and `place_claim:dispute_wait` (a dispute by someone whose latest request for the same place was rejected less than 30 days ago, `DISPUTE_RETRY_DAYS`; the retry date in DETAIL); `admin_place_claims_page(...)` lists claims with each waiting one's situation worked out on read, disputes first among waiting claims (keyset on rank, created_at, id) and a disputes-only view. The one-pending-claim index and the website's 5-an-hour limit are unchanged.
- **Admin › Claims** (`claimsAdminCore`): Pending lists disputes first with a Situation column; a Disputes tab; the detail's "Who runs the place now" card (account state, a team's state and active Owners, and since when: approved claim, team made from the person, or listed); approving a dispute needs the place's name typed (`confirmPlaceName`, checked by the server, case and spacing aside) and a confirmation naming who loses the place; the audit entry records `before.situation`, `before.owner_id`, `after.dispute`. A claim filed when nobody ran the place becomes a dispute once another claim is approved. **Nobody is told when a dispute is filed** (it would invite harassment); staff decide whether to contact the owner (`docs/admin/claims.md`). **When staff approve a dispute and the place has moved**, the account that ran it is told (the founder's addition, "yes, with the notice"): `reviewClaimCore` writes notice `place_ownership_moved` (`{ place, supportEmail }`, words in `core:notices.*`, rendered in the recipient's `user_info.locale` and re-worded in the reader's language later) through `createNotificationCore` (in-app row + push), only after the approval call succeeded and the place's owner is now the claimant, never naming the new owner; to a team account, whose Owners get a copy through `notification_fan_out_to_team` (an unlisted type maps to `team.profile`, Owners only) queued for push and worded per Owner by the delivery job. Ordinary claims tell nobody new. The audit entry's `after.previous_owner_notified` says whether it was written. No email (no email path in the admin console; every existing email is its own template).
- **Tests**: `packages/core/src/placeClaimInvite.test.ts`, `placeClaimDocuments.test.ts`; integration `claim-disputes.integration.test.ts` (situations, team member refused, labels and order across pages, disputes view, a claim turning into a dispute, the 30-day wait on every path, typed-name approval and audit; the previous owner's one notice in their language, a team's Owners' copies, no notice for filing, rejecting or an ordinary claim); `function-grants` lists the three functions; the staff-access fixture now files its claim as someone other than the owner. The migration must be live before this code: Admin › Claims calls its functions. The app part needs an app update (JS only).

## 95. Book directly with the organizer (2026-12-03)

- **Why** (the founder's request, "build the book directly option"): organizers who already sell elsewhere (a multi-day tour priced in dollars, brunches booked on WhatsApp, events whose gate runs on another ticketing system) could only be listed with no ticket types, and every list, card, price filter and share image then called them **Free**.
- **What**: a fourth ticket option beside Free, one price and several types: a **booking link** (https; a bare address gets `https://`, `http://` is raised; WhatsApp links are named "WhatsApp") and a **"from" price** in the event's currency (0 = free). The event page (website and app) shows "From {price}" and a "Book on WhatsApp" / "Book on {host}" button opening the link (new tab, `noopener noreferrer nofollow`; the app opens it with `Linking`), with the note "Booked directly with the organizer. Abonten doesn't sell tickets, take payment or give refunds for this event." CTA kind `book_direct` (`@abonten/core/eventCta`), after canceled / ended / under way. No promo codes, group prices, capacity, refund policy or sales-close setting for these listings.
- **Database** (migration `20261203100000_book_directly`): `event.booking_url` (https pattern, ≤ 500) and `event.booking_price_from` (0..1e9), set together (`event_booking_pair`); trigger `trg_event_booking_mode` forces `require_registration` false and refuses switching an event that still has ticket types; `trg_ticket_type_booking_mode` refuses a ticket type and `trg_promo_code_booking_mode` an active promo code on a booking event (all three guards `SECURITY DEFINER`). Patched in place after fingerprint checks: `_event_cards` (min price falls back to the "from" price), `_explore_event_candidates` and `search_events` (price filters by it; "no tier = free" only without a link), `weekly_edition_document` (price, currency, `booking_url`), `event_add_show` (copies both), `create_event` (two new trailing arguments, still service role only; the old signature dropped).
- **Code**: one rule `@abonten/core/bookDirectly` (`readBookDirectly`, `normaliseBookingUrl`, `bookingDestination`, problem words in `core:bookDirectly.*`); share images and Admin › Social (`eventShareOffer` / `eventShareAction` with the booking), structured data (`eventJsonLd` offers the price at the link). Services: `postEventCore` and `updateEventTicketTypesCore` take `bookDirectly: { url, priceFrom }` (refused with tickets, promo codes or group prices; switching to it deletes tiers, retires promo codes and group prices, clears capacity; switching back clears the link first; both locked after the first confirmed ticket like any ticket change), `updateEventCore` keeps capacity null, Field Ops `eventOnboardingCore`. Web: create form (`TicketType`, `BookDirectlyFields`, `useEventUploadForm`), Manage › Details ticket editor, Field Ops wizard checkbox, event page, profile and favourites prices. Mobile API: `bookDirectly` on `POST /api/mobile/events` and `PUT /api/mobile/organizer/events/:id/ticket-types`. App: wizard chip and fields, review line, edit screen, event screen, profile tabs. The website's Manage page hides promo codes, seating, free tickets, passes, promoter commission, Pay small small and transfers for these listings; the app's event screen hides promo codes, free tickets and commission (`useEventBookedDirectly`).
- **Docs and tests**: `docs/architecture/book-directly.md`; help `organizers/selling-tickets-and-promo-codes` and `creating-and-publishing-events` (five languages). Tests `packages/core/src/bookDirectly.test.ts`, `packages/services/src/__integration__/book-directly.integration.test.ts`. The migration must be live before this code (the services write the new columns and `create_event` arguments). The app part needs an app update (JS only).


## 96. Event photos besides the flyer (2026-12-05)

- **Why** (the founder: "what if an event organizer has more than one flyer to show… pictures and videos of how the last one looked"): an event page had one flyer; what sells a night people have not been to is seeing it. Part 1 of the proposal (photos); videos through Spotlight and a "last time" link are later parts.
- **What**: up to 8 photos besides the flyer (`MAX_EVENT_PHOTOS`), each **About this event** or **From a past edition**, shown only in a Photos section on the event page (website and app, the whole flyer first); lists, cards, share images, structured data and Weekly keep the flyer. Not locked by ticket sales.
- **Who**: the organizer or a team member with `events.manage` (website Manage › Details; app Organizer › the event › Photos besides the flyer; `GET/PUT /api/mobile/organizer/events/:id/photos`), and Field Ops members in the event wizard or, after submission, on the onboarding's Submissions page for 30 days after the organizer's code (they may remove only their own: `fieldOps/member/eventPhotosMemberCore`, `/api/mobile/field-ops/onboardings/:id/photos`). Uploads are signed into `event_photos/<acting account or member>/` (kind `event_photo`); adding needs the rights box ticked.
- **Database** (migration `20261205150000_event_photos`): `event_photo` (kind, position, moderation_state, rights timestamp, added_by), read rule for visible photos of visible events, no client writes; `event_photos_set()` (service role) replaces the visible list atomically and returns what was taken off. Staff hide/remove/restore one photo in Admin › Events (`moderateEventPhotoCore`, audited). The legacy `event_media` table stays unused.
- **Code**: `@abonten/core/eventPhotos`, `@abonten/services/events/eventPhotosCore`, `event_photo.public_id` in `media/assetReferences`; event deletion deletes the photo files; app offline cache version 7.
- **Docs and tests**: `docs/architecture/event-photos.md`, legal F7, help `organizers/creating-and-publishing-events` (five languages). Tests `packages/core/src/eventPhotos.test.ts`, `event-photos.integration.test.ts`, Field Ops photos in `fieldops-events-claims.integration.test.ts`.

## 97. Event videos and "Last time" (2026-12-05)

- **Why**: parts 2 and 3 of the founder's "more than one flyer" idea (after event photos, §96): show what an event looks like through its own videos, and turn the last edition's reviews, photos and videos into proof for the next one.
- **Videos**: the event page (website and app) shows the Spotlights linked to the event (`listEventPostsCore`, at most 12, same visibility as a profile tab, hidden when Spotlight is off for the visitor or there are none). Only the organizer, the venue or Abonten can link a post to an event, while it is live. "Post a video for this event" opens the composer with the event linked (website `?event=`, app `eventId`). Web action `listEventContent`, `GET /api/mobile/content/event`.
- **Last time** (migration `20261205190000_event_previous_edition`): `event.previous_edition_id`, checked for every writer by `guard_event_previous_edition` (same organizer, earlier first start via `_event_first_start`); `event_edition_links()` (security invoker, anyone) answers the previous edition (date, zone, rating, its photos, its reviews' photos) and the newest upcoming, not-postponed next edition. Organizer picks it on Manage › Details (website) or Organizer › the event › Last edition (app), likeliest first (`@abonten/core/eventEditions`); `eventEditionsCore`; `/api/mobile/organizer/events/:id/last-time`. The new page shows "Last time", the old page "This event is back!".
- **Docs and tests**: `docs/architecture/event-videos-and-last-time.md`; help `organizers/creating-and-publishing-events` (five languages). Tests `packages/core/src/eventEditions.test.ts`, `event-editions.integration.test.ts`, the event list in `content-platform.integration.test.ts`.

## 98. Payout notices (2026-12-12)

- **Why** (the founder: "why don't we have some sort of notification system that sends out notifications to organizers after the 48 hours of the event that they can successfully withdraw their funds"): an organizer's money became available 48 hours after their event and nothing said so; payouts' outcomes were never told either (the help page said they were), and finance staff were not told a payout had been asked for while transfers are manual.
- **Ready + reminders** (migration `20261212100000_payout_notices`): `payout_notices_run()` (job `payout-notices`, hourly at :17) tells each account, per currency, when its events' earnings settle (`_event_settles_at`, cancelled events never), capped by `_payout_available`; waits while another of its events with sales settles within 36 h (never past 72 h), at most one a day, 09:00–19:59 on the account's clock (`_user_timezone`); paused teams wait, closed/restricted accounts are recorded silently. Reminders 7 and 30 days later while money waits and no payout was made since. State: `payout_ready_event` (every event looked at; a 21-day `baseline` written at migration), `payout_notice`.
- **Outcomes**: trigger `payout_status_notice` on `payout.status` (sent, failed, cancelled, reversed) — every path (admin, webhook, reversal) tells the account.
- **Delivery**: notices `payout_funds_ready`, `payout_funds_reminder`, `payout_sent`, `payout_failed`, `payout_cancelled`, `payout_reversed` (`data.kind = 'payout'`, link `/finances`); push (source `app`, people only) + email (new source **`money`**, exempt from the 12-hour gap in `_notification_delivery_due`, not switchable). Teams via the existing fan-out (`payout.view`: Owners, Finance) and email copy. `deliveryCore` `sendMoneyEmail` → web `sendMoneyNoticeEmail` / `MoneyNoticeEmailTemplate` (sender `payouts@`). A person's own payout notice opens their own Finances (web bell + `/notifications/open` clear `abn_team`; app `manageAsNoticeTeam`).
- **Staff**: trigger `payout_staff_alert_queue` queues organizer-requested payouts; `alertPayoutRequestsCore` (after each health run, production only) emails `payout_alert_recipients()` (admins holding `finance.payout`) once, with retry.
- **Docs and tests**: `docs/architecture/payout-notices.md`; help `organizers/finance-payouts-and-settlement` (five languages). Tests: notices in `packages/core/src/notifications/notices.test.ts`, `payoutRequestAlertsCore.test.ts`, `payout-notices.integration.test.ts`.

## 99. The Shop (2026-12-22)

- **Why** (the founder: "a place wants to do sort of listing like a market place where people can actually come and buy stuff over there"; decisions BT1–BT4 chosen the same day): places and organizers (people and teams) sell goods. **Ships off** (`shop_program_setting.enabled = false`, audience `staff`, plus `SHOP_KILL_SWITCH`); opening it to everyone waits on legal Q1–Q9 (decision BT14).
- **Model** (migration `20261222100000_shop_foundation`): `shop` (one per place, or one of an account's own; market, currency and zone fixed at opening; `trusted_at` after staff approve the first product, BT3), `shop_product` + `shop_product_option` (a product with **Sell online** off is a **menu item**: priced, never in a cart; may be linked to one of the seller's events, shown under Extras), `shop_order` + `shop_order_item` (copied names and prices) + `shop_order_event` (append-only). All service role only, through `@abonten/services/shop`.
- **Money**: priced by `shop_order_create()` from the rows, the buyer paying Abonten's service fee on top at the ticket rate (BT1); stock held 30 minutes while unpaid. `payment_attempt.shop_order_id` → `finalizePayment` → **`shop_order_record_payment()` only**: `transaction` (reason `Shop_Purchase`), `platform_fee_entry`, the seller's `shop_sale` ledger row (price + delivery fee). Payable 48 h after completion through **`shop_order_settled()`**, which `ledger_entry_settled()` puts beside `is_event_settled()` in every balance and payout function. Every cancellation of a paid order refunds everything through the order's own charge (`shop_refund` row, fee reversal, refund planned, asked once by the job, confirmed by the webhook; a stalled request goes to staff). The hourly `payout-notices` job also tells sellers (`shop_payout_notices_run`, `payout_shop_funds_ready`).
- **Orders**: pickup (six-digit code + QR, at the place, an address or an event) or the seller's own delivery (flat fee, areas; Abonten is never the courier, BT2). `shop_order_transition()` is the only state machine (accept, ready, out for delivery, complete with the code, decline, cancel, buyer cancel before accept, auto-cancel after 24 h, staff cancel, problem report and resolution). Job `shop-dispatch` (*/5, only while `shop_work_due()`) → `POST /api/maintenance/shop` → `runShopMaintenanceCore`.
- **Teams**: `shop.manage` (Owner, Manager), `orders.fulfil` (Owner, Manager, Front desk; limited places respected), in `@abonten/core/teams/roles` and `team_role_can()`.
- **Screens**: website `/shop` (Explore › Shop), `/shop/<slug>`, product, checkout, `/orders`; Manage › Shop (`/manage/shop`); the place page's Shop / Menu tab and the event page's Extras. App: `shop/`, `orders/`, organizer › Shop. Ordering works in the iPhone app (physical goods, App Review 3.1.3(e)). Admin › Shop: first checks, shops, orders with the full trace, refunds, settings (`shop.view` / `shop.review` / `shop.manage`).
- **Docs and tests**: `docs/architecture/shop.md`, handbook `docs/admin/shop.md`, design `docs/specifications/business-tools-and-shop.md`; `shop.integration.test.ts`, the Shop rows of `function-grants.integration.test.ts`.

## 100. Tools and the business tools (2026-12-23)

- **Why** (the founder: "why don't we have a tools feature, where users can go there and customize things how they want it, but with some of the features in tools maybe they will pay for it"): one **Tools** area (website `/tools`, app organizer › Tools) lists every tool an organizer or place has, grouped by goal, for the account the person acts for and their team role (`toolsOverviewCore`, `GET /api/mobile/tools`). Existing tools stay where they were; the cards link to them.
- **New tools** (migration `20261223100000_business_tools`, every one **off**, one `tool_program_setting` row each, audience `staff`, plus `ANNOUNCEMENTS_` / `WAITLIST_` / `PAGE_EXTRAS_` / `PAID_TOOLS_KILL_SWITCH`):
  - **Announcements**: a short update (photo, a link to one of the account's own events, places or products) to the account's or a place's followers: a notice each, a push only while the follower had fewer than one announcement push in 24 hours; shown under **Updates** for 30 days; 2 free a week per account, deletions still counted (`announcement_publish()`, BT10). `announcements.post` (Owner, Manager, Content).
  - **Waiting lists**: on a sold-out event (`_event_sold_out`, the app's rule) buyers join; when tickets come back the job tells the first 50 at once and the rest 15 minutes later, once per release (`event_waitlist_dispatch`, BT11). Never a reservation.
  - **Page extras**: up to 6 https links (WhatsApp numbers stored as `wa.me`) on a profile or place, up to 10 questions on a profile, place or event (`page_extras_set()`).
  - **Paid tools** (pay per use, BT4): **boost** an announcement (a **Sponsored** card in Explore and For you near the account's area, 3 or 7 days, never a push to non-followers) and **feature** a shop (the Featured row of Shop, 7 or 30 days). One price table `tool_price_tier` (per market, minor units, Admin-editable, BT12) and one `tool_purchase` table; `payment_attempt.tool_purchase_id` → `finalizePayment` → **`tool_purchase_record_payment()` only** (`transaction` reason `Tool_Purchase` and the window). Abonten's money: no ledger row, no service fee. Bought by `promotions.buy` members with their own card; never sold in the iPhone app (D6, `paidToolsSoldOn`). Staff refund in full (`tool_purchase_refund_plan`; the `shop-dispatch` job asks the provider; the webhook confirms).
- **Job** `business-tools-tick` (*/2): expire unpaid purchases, waiting-list dispatch, 90-day purge of `announcement_delivery`. A deleted account's links, questions, waiting places and published announcements go (`_business_tools_forget_account`).
- **Admin › Tools** (`tools.view` / `tools.manage`, step-up): overview, settings, prices, Updates (announcements; moderation through Reports, target `announcement`), purchases and refunds.
- **Docs and tests**: `docs/architecture/business-tools.md`, handbook `docs/admin/tools.md`; `business-tools.integration.test.ts`, `packages/core/src/tools/rules.test.ts`.
