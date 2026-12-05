# Field Ops: the regional promotion & field operations programme

_Phases 0-7 shipped 2026-09-11/12 (branches `feat/field-ops-p0` … `-p4`).
The owner approved the full plan and the four gating decisions: team leads
and workers use the web app (`/field`, Phase 1); business ownership is
proven by an OTP the owner enters (Phase 2); a commission needs the team
lead's review plus a holding period re-checked by a sweep (Phase 3); payouts
are weekly manual MoMo batches approved by a second admin (Phase 4). Events
and claim assistance joined in Phase 5, the content creator in Phase 6, the
figures in Phase 7. The full architecture is in the approved plan; this file
is the reference and runbook for what is live._

## What it is

A time-boxed, region-by-region programme: a team (team lead, content creator,
offline field members, online members) is assigned to the towns of one
region, onboards businesses and organizers onto Abonten, and earns a
configurable commission per successful onboarding. The onboarded place or
event is an ordinary Abonten place/event owned by the business owner from
the start; Field Ops only records *how it was acquired*.

## Naming and boundaries

- Everything is prefixed **`fieldops`**: tables and functions `fieldops_*`,
  permissions `fieldops.*`, admin route `/field-ops`, code folders
  `fieldOps/`, env `FIELD_OPS_KILL_SWITCH`. "promotion", "campaign" and
  "commission" already mean other things here (paid featuring,
  `reward_campaign`, `event_promoter_commission`).
- Team leads and workers are **ordinary Abonten accounts** with a
  `fieldops_team_member` row. They are never `admin_user` rows (that would
  flip `user_info.is_admin` and grant the staff bypasses in
  `guard_staff_managed_columns` / `place_admin_update` /
  `approve_place_claim`). `addTeamMemberCore` refuses admins.
- Commissions are their own ledger (`fieldops_commission`): never organizer
  money (`organizer_ledger_entry`), never user credit (`credit_*`).
- No core table gains a column. Field Ops tables point at `place`, `event`
  and `auth.users` with FKs; member/owner user ids are stored without an FK
  so history outlives a deleted account.

## Model (Phase 0)

| Table | Role |
|---|---|
| `fieldops_program_setting` | One row: `program_enabled` (ships **false**), verification defaults (holding days, spot-check share, GPS tolerance, daily cap), duplicate-detection thresholds, housekeeping, push switch. `worker_ui_enabled` / `commission_generation_enabled` / `payouts_enabled` exist but are refused by the service until their phases ship. |
| `fieldops_region` | Where a campaign runs (e.g. Ashanti). Optional centre; `centre_lat/lng` are generated columns for PostgREST reads. |
| `fieldops_territory` | A town or area: `centre` + `radius_m` (default model) and an optional `boundary` polygon that wins when set (`boundary_geojson` generated). `fieldops_territory_contains(territory, lat, lng)` is the single containment rule. |
| `fieldops_campaign` | One region run: status, currency, dates, budget cap, holding-period override. One live campaign per region (partial unique index). |
| `fieldops_team`, `fieldops_team_member` | One team per campaign in v1. Members have a role (`team_lead`, `content_creator`, `offline_member`, `online_member`) and status (`invited`, `active`, `suspended`, `left`); one membership per person per campaign; one active lead per team. Phone invitations bind when the person with that verified phone appears (`fieldops_bind_invited_memberships`). Payout columns are column-level revoked from clients. |
| `fieldops_commission_rule` | Versioned, immutable (only `is_active` may change; no deletes). Programme defaults (`campaign_id null`) or a per-campaign override. Seeded at GH₵ 5 for place/event onboarding, GH₵ 2 for claim assistance, placeholders for content and stipends; **all inactive**. |

## Model (Phase 1)

| Table | Role |
|---|---|
| `fieldops_assignment` | One member working one territory over a date range (a day when `starts_on = ends_on`). `assigned → started → completed \| cancelled`; reassignment = cancel + new row; one open assignment per member per territory. Offline members check in with GPS on start (`start_location`, `start_accuracy_m`, `start_distance_m` to the territory centre — informational, shown to the lead). `fieldops_assignment_check` keeps member/team/campaign/territory/role/mode consistent. |
| `fieldops_prospect` | A business or organizer a member identified in a territory: `identified → contacted → interested \| declined \| converted`, a `contact_attempts` log, optional `matched_place_id`. Needs an open assignment in that territory. |

Both: SELECT for the member's own rows or the lead's team; no client writes.

## Model (Phase 2)

| Table | Role |
|---|---|
| `fieldops_onboarding` | One business onboarding from wizard start to review: who, where, the owner (OTP-verified `owner_user_id`), the real `place_id` (created through `create_place` with the onboarding's `client_request_id`), the member's position at submission, the duplicate-search snapshot, `draft → submitted → verified \| needs_changes \| rejected` (+ `withdrawn`; `verified → succeeded \| flagged` belongs to the Phase 3 sweep). Owner ≠ member and reviewer ≠ member are CHECKs; a place is onboarded once, an owner once per campaign. |
| `fieldops_onboarding_evidence` | Storefront / interior / consent photos in the private `fieldops-evidence` bucket, with GPS + accuracy. Written and read only through service-issued signed URLs. |
| `fieldops_onboarding_event` | Append-only timeline (trigger-enforced). |

`fieldops_transition_onboarding` is the only way a status changes;
`fieldops_find_similar_places` (pg_trgm + radius, or same phone) is the
duplicate search; `fieldops_phone_belongs_to_member` backs the "owner is
never a team member" rule.

## Model (Phase 3)

| Table | Role |
|---|---|
| `fieldops_commission` | One earned commission in minor units, or a negative reversal offset. `pending → approved → in_payout → paid`, plus `rejected` and `reversed`. The amount, currency and `rule_id`/`rule_version` are frozen at verification, so a later rate change never rewrites history. `idempotency_key` (`onboarding:<id>`, `reverse:<id>`) makes a repeated posting a no-op. A trigger allows only the status and its stamps to change and only along that lifecycle; there is **no DELETE grant at all**, not even for `service_role`. |
| `fieldops_commission_event` | Append-only status trail (trigger-enforced), with the actor and reason behind every move. |
| `fieldops_job_run` | One row per sweep / housekeeping run: what it processed, how it ended, the last error. `fieldops_health()` reads the latest row per job. |

Clients read their own rows (a lead reads the team's) and write nothing.

## The eligibility sweep

`fieldops_run_eligibility_sweep(limit)` runs every 15 minutes
(`fieldops-eligibility-sweep`) and is a no-op unless both `program_enabled`
and `commission_generation_enabled` are on. For each `verified` onboarding
whose `holding_until` has passed, in a campaign that is active, winding down
or completed, it calls `fieldops_evaluate_onboarding` and then:

| Outcome | Onboarding | Commission |
|---|---|---|
| Every check passes | `succeeded` | `approved` (approver `null` = the sweep) |
| A **hard** check fails — the listing is gone, unpublished, moderated away, or no longer owned by the verified owner | `rejected` with the failed keys in `flags` | `rejected` |
| A **soft** check fails (photos, description, contact, opening hours, territory, on-site distance, an older duplicate) | `flagged` | left `pending` |
| Sampled by `spot_check_bps` although everything passed | `flagged` with `spot_check` | left `pending` |
| The campaign's `budget_cap_minor` would be exceeded | stays `verified`, flag `budget_exhausted` | left `pending` |
| Its rule pays on something later phases own (`event_started`, `claim_approved`) | stays `verified`, flag `awaiting_release_policy` | left `pending` |

A per-row exception handler keeps one bad row from stopping the run; the
failure count and message land in `fieldops_job_run` and then in
`fieldops_health()`. `@abonten/core/fieldOps/eligibility` is the TypeScript
copy of the same checks and drives the review checklist — the SQL is the
authority, because only it moves money.

Admins resolve a flag with `fieldops_decide_flag` (approve → the commission
becomes payable with the admin recorded as approver; reject → both are
rejected; the admin who verified a row may not decide its flag). A
commission is taken back with `fieldops_reverse_commission`: the original
row is never edited, and one that was already **paid** gains a negative
offset beside it so the money that actually left stays on record.

`fieldops_run_housekeeping` (daily, 02:25) closes reviews left open past a
completed campaign's grace period and counts evidence due for purging.

## Model (Phase 4)

| Table | Role |
|---|---|
| `fieldops_payout_batch` | One payout run for one campaign: `draft → approved → paid`, or `cancelled`. A DB CHECK refuses `approved_by = created_by`, so a second admin always signs off. Only one batch per campaign may be open at a time, so two admins can never split the same commissions. Totals are frozen once it leaves draft. |
| `fieldops_payout_item` | One member's share of one batch, with the destination as it stood when the batch was built (the number is **masked** in the snapshot; the full value lives on the team-member row). `pending → paid \| failed`. |

`fieldops_build_payout_batch` sums every `approved` commission per member
and moves them to `in_payout`; a member with no mobile-money number on file
is left out, and their money simply waits for the next batch.
`fieldops_approve_payout_batch` is the second signature.
`fieldops_mark_payout_item` records one transfer: **paid** (with a
reference) pays its commissions and notifies the member, **failed** (with a
reason) puts them straight back to `approved` so nothing is stranded. The
batch closes itself once nothing is pending.
`fieldops_cancel_payout_batch` unwinds a batch that has paid nobody yet.

A member sets their own destination on `/field/earnings`; it is read back
masked, and it cannot be changed while a payment to the old number is
already in flight. The finance CSV (`fieldops.commissions.pay` **plus**
`users.view_pii`, audited) is the one place a full number leaves the
console, and it is built in the browser from the action's reply rather than
served as a URL.

`fieldops_payout_reconciliation` and the Phase 4 keys in `fieldops_health()`
keep the two sides honest: what the ledger says was paid must equal what the
payout items say was sent, nothing may sit in `in_payout` without a live
batch behind it, and no item may be marked paid without a reference. A
commission reversed **after** it was paid keeps its `paid` row — the money
really did leave — and the negative offset beside it is what nets the member
down; reversing something that had not been sent yet simply makes it
`reversed`.

## Model (Phase 5): events and claim assistance

Both are the same onboarding record with a different activity and a
different moment of payment.

| Activity | What the member does | When it pays |
|---|---|---|
| `event_onboarding_*` | Verifies the **organiser** by OTP, then lists the event through the ordinary `create_event` path so the organiser owns it from the start. | `release_policy: event_started` — only once `starts_at` has passed and the event was neither cancelled nor moderated away. A flyer that never happens pays nothing. |
| `existing_place_claim_assist` | The business is already listed. Instead of creating a duplicate, the member verifies the **real owner** by OTP and files a `place_claim_request` with `claimant_id = owner_user_id`. | `release_policy: claim_approved` — only once an admin approves that claim through the existing Claims module. Worth less than a full onboarding, because less was done. |

The sweep now honours all three gates. A row that is not due yet is left
alone and looked at again next run — no flag, no noise — and counted as
`waiting` in the job row and `waiting_on_release` in health. `due_not_swept`
only counts rows whose gate has actually opened, so a six-week-away event is
never mistaken for a stuck one.

What the evaluator checks differs by activity: a claim assist has no photos,
opening hours or pin of the team's own, so those checks are skipped — what
matters is that the claim was filed for the verified owner and approved. An
event is checked for being published, unmoderated, still the organiser's,
created from this onboarding, and (if the rule says so) listed a real number
of days before it runs.

`fieldops_flag_on_claim` flags any onboarding whose listing someone **else**
later tries to claim: an ownership dispute is always worth a human look.

Guards that are worth stating plainly: the member can never be the claimant,
can never claim their own listing, and cannot file a claim the owner already
holds; two members cannot file the same claim (the existing partial unique
on `place_claim_request` makes the second one a clean 409); and the flyer,
like the place photos, must come from the member's own signed upload folder.

## Model (Phase 6): the content creator

| Table | Role |
|---|---|
| `fieldops_content_brief` | What the campaign wants made. Written by the team lead (or an admin), optionally assigned to the creator with a due date and a list of platforms. Readable by everyone on the campaign — it is the campaign's ask, not private work. |
| `fieldops_content_submission` | One posted piece of content: platform, link, caption, and the creator's **self-reported** figures. `submitted → approved \| rejected`; a trigger refuses anyone but the active content creator, a partial unique on `lower(url)` refuses the same post twice, and a CHECK refuses a self-review. |

Approval works exactly like a lead verifying an onboarding: it snapshots the
live `content_deliverable` rule, starts a holding period, and records a
**pending** commission. `fieldops_sweep_content` (same 15-minute job as the
onboarding sweep) confirms it afterwards. Nothing about a post on someone
else's platform can be checked from here, so what the holding period really
buys is the chance for a human to retract the approval before the money is
real; a creator who leaves the team mid-holding is not paid.

**Engagement numbers are never paid on.** They are stored as self-reported
and labelled that way on the creator's page, the lead's queue and the admin
table — the lead is told to open the link and judge the work.

**Monthly stipends** (`content_monthly_stipend`, `team_lead_monthly_stipend`)
are not earned per item, so `fieldops_run_monthly_stipends` is authorised by
an admin (`fieldops.commissions.approve` + step-up, audited) and creates
`approved` commissions on the spot with that admin recorded. It is
idempotent per member per month, so running it twice pays nobody twice.

## The figures (Phase 7)

Four functions, all read-only and all computed live from records the team
cannot edit. At a dozen people and low thousands of rows per campaign there
is no case for a rollup table — and a live figure cannot go stale.

| Function | Answers |
|---|---|
| `fieldops_campaign_stats` | Members, coverage, the prospect funnel, onboardings by status and kind, content, money by status, and **cost per success** (everything committed ÷ successes — `null`, not zero, while nothing has succeeded). |
| `fieldops_member_stats` | Per member: days assigned, prospects, submitted, stood up, rejected, content approved, earned and paid, and the **median hours their work waits for a review** — which is a lead problem, not a member one. |
| `fieldops_territory_stats` | Per town: covered or not, and found → spoken to → sent in → listed. |
| `fieldops_daily_series` | A day per row across the window, **including the empty days**, so a chart never draws a misleading straight line through a gap. |

Surfaces: Admin › Field Ops › Campaigns › *Figures*
(`/field-ops/campaigns/[id]/analytics`, with the same plain-CSS bars the
Analytics module uses — no chart library — and a team CSV export), and
`/field/lead/performance` for the lead, which is the same data scoped to
their own campaign and refuses anyone who is not its lead.

Counts are shown as "3 of 4" rather than "75%" wherever the denominator is
small, because a percentage of four things is more precise-looking than it
is true.

## Onboarding flow

1. Member opens a territory they are assigned to → **Onboard a business**
   (or from a logged prospect). A draft opens (idempotent per tap).
2. Business name + pin → duplicate check. A likely match now offers
   **claim assistance** instead: pick the existing listing and help its
   owner claim it, which is paid in its own right.
3. Owner's name + phone → a code goes to the OWNER's phone (never the
   member's or any teammate's). The owner types it on the member's phone,
   or — online mode — opens the consent link `/consent/field/<token>` on
   their own phone. Their Abonten account is created/found right there and
   will own the listing. The link (HMAC-signed onboarding + phone) lasts a
   day; an owner's code lasts 30 minutes (sign-in codes 5: the owner is
   often reached through someone else and the code is relayed by hand,
   `pendingOtpTtlMs` in `profile/phoneOtpStore.ts`, and the text says
   so), and the page's **Send me a new code**
   (`resendConsentCodeCore`) sends a fresh one to the link's phone only,
   under the usual per-number cooldown plus 5 an hour per onboarding, and
   only while the onboarding is a draft or needs changes.
4. Details (category, description, address, contacts, opening hours) and
   photos (cover + gallery to Cloudinary; storefront + interior evidence to
   the private bucket with GPS — required for in-person work).
5. Submit: the service re-checks duplicates, creates the place under the
   owner, records distance / territory containment, and hands it to the
   team lead. The lead verifies (starts the holding period, snapshots the
   rule, records a **pending** commission), returns it with a note (one
   resubmission), or rejects. Admins can decide in the lead's place from
   Admin › Field Ops › Onboardings.
6. After the holding period the sweep re-runs every objective check and
   either approves the commission (onboarding `succeeded`), flags it for an
   admin, or rejects both. Nothing a worker or lead does moves money.

## More events with one code (2026-12-05)

Asked for by the founder after an organizer with three December series
entered a code once and could not easily be reached again. An owner who
entered the consent code has agreed to list with Abonten, so the same member
may add that owner's **other events** for `FOLLOW_UP_WINDOW_DAYS` (30) after
the code, without a new one (`@abonten/core/fieldOps/followUp`:
`canAddFollowUp`, `followUpOpenUntil`).

- **Start:** `startFollowUpOnboardingCore` (web `startFieldOpsFollowUpOnboarding`,
  `POST /api/mobile/field-ops/onboardings/:id/follow-up`) opens an **event**
  onboarding from one of the member's own onboardings whose owner is
  verified, not rejected or withdrawn, within the window, in the same
  territory while the member holds an assignment there; the owner's account
  must not be restricted or on a Field Ops team. The row copies the owner
  (`owner_user_id`, phone, `owner_phone_verified_at`) and names the
  onboarding whose code was entered in `consent_from_onboarding_id` (an
  event added from an added one still names the first). Timeline: "Added
  under the owner's earlier code".
- **Database** (migration `20261205120000_fieldops_more_events_one_code`):
  the column, a CHECK that such a row is an event whose owner is verified,
  and `fieldops_onboarding_owner_once_per_campaign` now leaves these rows
  out, so every other second onboarding of an owner is still refused.
- **The owner is told:** on the first submission the owner gets a text in
  their language with the event's link and support's address
  (`fieldOps/shared/ownerListingText.ts`, Hubtel, only to numbers whose
  market texts through Hubtel; best-effort).
- **No commission:** the lead's review leaves `rule_id` empty for these rows
  (`lead/reviewCore`), so nothing is recorded; one owner, one commission.
  Everything else (review, checklist, sweep) is unchanged.
- **Consent wording:** the consent page and the member's code step say the
  code also covers events the owner asks the team to add in the next 30 days.
- **Web:** the member's submission page shows **Add another event for
  <name>** with the date it closes; the event wizard opens such a row on the
  event step.

## Lifecycle

```
draft ─activate─► active ─pause─► paused ─resume─► active
                    │                 │
                    └─wind_down─► winding_down ─complete─► completed ─archive─► archived
draft ─archive─► archived · paused ─wind_down / complete─► …
```

`fieldops_set_campaign_status` is the authority (activation needs an active
territory in the region and an active team lead); the same table lives in
`@abonten/core/fieldOps/campaignLifecycle` for the UI and unit tests.

## Access

- **Admin console**: `fieldops.view` (read), `fieldops.manage` (campaigns,
  regions, territories, teams, settings — step-up), `fieldops.rules`
  (publish/activate rule versions — step-up), `fieldops.verify`,
  `fieldops.commissions.approve` (step-up), `fieldops.commissions.pay`
  (step-up). Role `field_ops_manager` holds all six plus read access to
  users, places, events, organizers and the audit log; `operations` gets
  view/manage/verify; `finance_admin` gets view + approve + pay; `analyst`
  gets view. Every mutation is audited (`fieldops.*` actions in
  `admin_audit_log`).
- **Clients** (members, leads): SELECT only, scoped by
  `fieldops_is_member(campaign)` / `fieldops_is_lead_of_team(team)`; no
  INSERT/UPDATE/DELETE grants on any `fieldops_` table. Member/lead services
  (`packages/services/src/fieldOps/{member,lead}/`) resolve
  `resolveFieldOpsContext(serviceClient, userId)`, assert the role with
  `requireMembership`, gate on the campaign status and write on the service
  role. Web: `apps/web/src/actions/fieldOps/*` (18 actions); mobile:
  `/api/mobile/field-ops/**` (15 routes) → `api.fieldOps.*`.
- **What a team lead may do** (`/field/lead`): add/edit territories in
  their campaign's region and mark them completed, plan and cancel
  assignments (draft/active campaign), invite field members by phone and
  suspend / reactivate / remove them (never another lead, never
  themselves), send announcements. They never see payout details, other
  campaigns, or anything outside `/field`.
- **What a member may do** (`/field`): see their own assignments, start
  today's (offline = GPS check-in; only while the campaign is active) and
  complete it, log and update their own prospects in a territory they hold
  an open assignment for, and read their own earnings (`/field/earnings`).
- A version of a rule that would pay **more** than the live one must be
  activated by a different admin from the one who published it. Nothing can
  be made live until the phase that pays that activity ships
  (`SHIPPED_ACTIVITIES` in `rulesAdminCore.ts`).

## Switching it off

- Operationally: Admin › Field Ops › Settings › "Programme switched on"
  (step-up, audited). Off = `/field` is a 404 and the "Field work" link
  disappears, no submissions, no commissions; the admin module stays
  readable. "Worker web area switched on" hides `/field` alone while the
  rest keeps running.
- Emergency: `FIELD_OPS_KILL_SWITCH=true` on the web and admin deployments
  (`isFieldOpsKillSwitchOn()`), mirroring `REWARDS_KILL_SWITCH`.
- Per region: pause / wind down / complete / archive the campaign.
- Removal: everything is found by grepping `fieldops|fieldOps|field-ops`;
  the plan's §20 lists the exact objects and folders.

## Runbook

- **Set up a region:** Admin › Field Ops › Regions › New region (optionally
  "Find on the map" — needs the server key `GOOGLE_MAPS_API_KEY` on the
  admin deployment (`../deployment/google-maps.md`); otherwise type
  coordinates) → open it → add towns (centre + radius; paste a GeoJSON
  polygon to override the circle).
- **Start a campaign:** Campaigns › New campaign (draft) → open it → add the
  team lead (by phone invitation or an existing user id; members need a
  verified phone unless the setting is off) → Activate.
- **Change what an activity pays:** Rules › New version… (published switched
  off) → Make live (another admin if it pays more). Only activities whose
  engine exists can be made live (`SHIPPED_ACTIVITIES` in
  `rulesAdminCore.ts`: place onboarding today; events and claim assistance
  with Phase 5, content with Phase 6). A campaign-specific version is
  published from the campaign page in a later phase; the service already
  supports it.
- **Decide a flag:** Admin › Field Ops › Review queue lists what the sweep
  would not pay on its own, why, and the amount waiting. Approve or reject
  with a note; both are audited. Commissions and their history are under
  Admin › Field Ops › Commissions, where one can also be reversed
  (`fieldops.commissions.approve` + step-up).
- **Switch commission generation off without stopping the field work:**
  Settings › "Commissions being generated". The sweep becomes a no-op;
  submissions and reviews carry on, and the Monitoring `fieldops` check
  stops counting the sweep's age and the verified onboardings it leaves
  waiting (it still checks for failures and commissions without a rule).
- **Pay the team (weekly):** Admin › Field Ops › Payouts → pick the
  campaign → check the preview (it lists anyone left out for want of a
  mobile-money number) → **Build batch** → a **different** admin opens it
  and **Approve for payment** → export the CSV or work down the list,
  sending each transfer from the mobile-money account and recording its
  reference → a failed transfer is marked failed with a reason and that
  member's money returns to the pool for next week. The batch closes
  itself when nothing is pending. Cancel only unwinds a batch that has
  paid nobody.
- **Switch payouts off:** Settings › "Payouts enabled". Batches cannot be
  built; everything already approved just waits.
- **Run the content side:** the lead adds briefs at `/field/lead/content`;
  the creator works from them and sends in links at `/field/content`; the
  lead approves or rejects each one (a rejection needs a reason). Admin ›
  Field Ops › Content shows every brief and deliverable across campaigns,
  can decide in the lead's place, and runs a month's stipends for a
  campaign.
- **Run a team day (lead):** `/field/lead/territories` → add the towns
  ("Find on the map" or type coordinates) → `/field/lead/team` → invite
  members by phone (they join when they sign in with that number) →
  `/field/lead/assignments` → pick the day, assign member × territory →
  the member gets a notification; `/field/lead` shows coverage and who has
  checked in. Reassign = cancel (with a reason the member sees) + assign.
- **Work a day (member):** `/field` → Start (offline members allow
  location) → open the territory → "Add a business" for everyone you
  speak to, "Log a contact" as it progresses → Mark completed.
- **Tests:** `packages/core/src/fieldOps/*.test.ts` (lifecycle table,
  territory geometry), `packages/services/src/__integration__/fieldops-rbac`
  (client writes refused, scoped reads, self-only helpers, admin permission
  checks, immutable rules), `fieldops-lifecycle` (state machine,
  activation guards, one live campaign per region, territory containment,
  phone invitation binding), `fieldops-assignments` (lead-only
  planning, one open assignment per member/territory, RLS self-or-lead,
  GPS start / complete, paused campaign, prospects + contact log, coverage
  board, lead team management, announcements) and `fieldops-onboarding`
  (start gate, owner OTP rules with a faked Hubtel, place created under the
  owner, duplicates, RLS + append-only timeline, review round-trip, admin
  decision). `packages/core/src/fieldOps/{duplicateScore,eligibility}.test.ts`
  cover the pure scoring and checklist logic, and `fieldops-sweep` covers
  the commission ledger end to end (pending at verification, every sweep
  branch, budget cap, frozen rate across a version change, double-run
  idempotency, immutability and reversal, RLS, health and reconciliation),
  `fieldops-events-claims` covers the two Phase 5 activities (the event
  created under the organiser, the flyer-folder and past-date guards,
  waiting / paying / rejecting on the event gate, a real claim filed for the
  owner, the self-claim and already-owned refusals, the duplicate-claim
  refusal, paying on an approved claim through the real `approve_place_claim`
  path, rejecting on a rejected one, and the dispute flag), and
  `fieldops-content` covers the creator (role gate, duplicate post, brief
  assignment rules, self-review refusal, approval → pending commission →
  swept, a creator who leaves unpaid, admin override with its audit row,
  and idempotent stipends), and `fieldops-payouts` covers the money
  leaving, and `fieldops-analytics` seeds a known shape and checks the
  arithmetic comes back (coverage from real assignments, the funnel,
  per-member totals including a member who did nothing, every day in the
  window, the permission gate, and the CSV) (destination masking and
  the in-flight lock, grouping and the missing-number case, the
  second-admin rule, paid/failed/cancel, the member's history, the CSV
  gate, and the books balancing after a post-payment reversal).

## Hardening (Phase 8)

What was checked before the pilot, and what it found.

**Schema replay.** A from-scratch local replay of `supabase/migrations/` and
production have identical fingerprints: 175 tables, 175 with RLS, 197
policies, 266 functions, 1854 columns, with matching table/function/column
digests. The two replay defects fixed during the 2026-09-08 ledger-drift
work (a `place_promotion` RLS gap in a replay, and a stale
`get_filtered_events` overload) were re-checked here and **do not
reproduce** — those fixes hold.
`supabase db push` is still never used here: ~40 local migrations have no
remote ledger entry, so a push would replay them wrongly. Migrations go in
through the Supabase MCP and the local file is renamed to the version the
MCP stamps.

**Sweep load.** 7,000 verified onboardings swept with zero failures:
~1,156 rows/s down the cheap rejection path, ~250–360 rows/s down the full
evaluator (trigram + PostGIS duplicate search per row). The cron's 200 rows
per tick every 15 minutes is far inside that budget.

**Job timing was broken and is fixed.** `fieldops_job_run.started_at`
defaulted to `now()` and the jobs stamped `finished_at = now()` — but
`now()` is *transaction* time in Postgres, so both resolved to the same
instant and every run recorded a duration of 0.000. The one number anyone
would watch to notice the sweep slowing down was useless, and it hid the
real duration during the load check. `20260912030106_fieldops_job_timing`
puts the wall clock in the table itself (a `before insert or update`
trigger using `clock_timestamp()`), so any job added later gets the same
guarantee, and `fieldops_health()` gained a `sweep_seconds` key.

**Browser run of the whole worker chain.** Driven against a local stack
with a pilot-shaped campaign (region Ashanti, towns Ejisu and Juaben, a
lead, an offline member and a content creator, live rules at GH₵5 and
GH₵3): sign in → today's assignment → GPS check-in → territory →
prospect → onboarding wizard (duplicate search, owner OTP, details,
evidence photos to the private bucket, cover photo to Cloudinary) →
submission → the listing created **under the owner's account, not the
worker's** → lead review with the checklist and signed evidence URLs →
verification → commission pending → holding period → sweep → approved →
payout destination saved by the member → admin builds a batch → a
**second** admin approves it → the transfer reference recorded → paid.
`fieldops_health()` and `run_financial_reconciliation` both come back
clean, and the commission timeline reads
`pending → approved → in_payout → paid` with the right actor on each step.

The integration suite covers the SMS leg with the sender faked. On
2026-09-29 it was also run for real: web app on the local stack, Hubtel's
SMS API live, codes delivered to the founder's phones. The business wizard
(in person), the event wizard's organiser step and the online-mode consent
page (`/consent/field/<token>`) each took a six-digit code and recorded the
owner ("Owner verified their phone"). Since that day Abonten makes the
6-digit code and Hubtel only carries it; the owner code screens read the
length from `DEFAULT_PHONE_OTP_CODE_LENGTH`.

**What the run fixed.** A worker typing a phone number the normal Ghanaian
way (`024…`) had it turned into `+024…` and the submission was refused at
the very last step, after the photos were uploaded, by a message that did
not say which field was wrong. The draft now carries the campaign region's
dial code and the wizard reads numbers through the app's shared
normaliser, with the error shown next to the field instead. Alongside it:
the "Team lead verified" check no longer shows a red cross on a submission
nobody has reviewed yet (and a pending hard check no longer counts as a
pass anywhere), the commission-generation and payout kill switches are now
real switches rather than a "not available yet" notice, the Content tab is
only shown to the content creator, check-in distances read in metres under
a kilometre, and several screens still promised phases that had already
shipped.
