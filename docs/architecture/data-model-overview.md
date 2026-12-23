---
title: Data model overview
purpose: Orientation to the ~175 tables — grouped by domain with the key relationships, status columns, partitioning and the tables that exist but are unused.
audience: Engineering
scope: supabase/migrations (source of truth: the baseline 20260810084821_remote_schema.sql plus dated migrations)
status: Approved
version: 1.4
lastReviewed: 2026-12-23
technicalOwner: Engineering (repository owner)
businessOwner: Abonten Hub founder
legalReviewRequired: no
complianceReviewRequired: no
---

# Data model overview

The schema is defined only by `supabase/migrations/`. There are **no Postgres enums**; status columns are `text` with CHECK constraints (values in `../finance/state-machines.md`). UUID defaults mix `uuid_generate_v4()` and `gen_random_uuid()` (cosmetic).

## Domains

| Domain | Core tables | Key relationships |
|---|---|---|
| Identity | `auth.users` (Supabase), `user_info`, `user_status`, `user_image_history`, `phone_otp_state`, `phone_otp_send_log`, `device_token`, `push_receipt`, `web_push_subscription`, `device_install` | `user_info.id = auth.users.id` (cascade) |
| Events | `event`, `event_occurrence`, `ticket_type`, `event_drafts`, `drafts`, `draft_asset_cleanup_queue`, `event_reminder`, `event_share`, `event_analytics_event` (page views, since 2026-10-18), `event_photo` (photos besides the flyer, since 2026-12-05, [event-photos.md](event-photos.md)), `event_media` (unused) | `ticket_type.event_id`; `event.organizer_id → user_info` |
| Ticketing & payments | `ticket_checkout`, `payment_attempt`, `transaction`, `transaction_status` (lookup), `ticket`, `attendance`, `promo_code`, `promo_code_usage`, `payment_method` (partitioned), `payment_dispute` | `ticket.transaction_id`, `ticket.ticket_checkout_id`; `transaction (provider, provider_reference)` UNIQUE |
| Organizer finance | `organizer_ledger_entry`, `payout`, `payout_account`, `receiving_account` (legacy), `platform_fee_entry`, `platform_fee_config` | ledger entries reference checkouts/transactions/payouts |
| Promotions | `event_promotion_tier`, `event_promotion_checkout`, `event_promotion`, `place_promotion_tier`, `place_promotion_checkout`, `place_promotion`, `event_promoter_commission` | activation writes `*_promotion` from a paid checkout |
| Places | `place`, `place_category`, `place_opening_hours`, `place_special_hours` (holidays and other special dates, since 2026-11-23), `place_service`, `place_photo`, `place_drafts`, `place_claim_request`, `place_claim_document`, `place_booking`, `place_review`, `place_review_photo`, `place_analytics_event`, `place_visit_key`, `place_visit`, `place_visit_record`, `place_report` (dropped → `report`) | `place.owner_id → user_info` |
| Reviews & social | `review` (person-to-person, monthly partitions), `event_review`, `event_review_photo`, `review_drafts`, `highlight`, `favorite` (partitioned), `favorite_place`, `story` (unused) | `review.reviewed_id → user_info` |
| Messaging | `conversation`, `conversation_participant`, `conversation_block`, `message`, `message_attachment`, `message_reaction` | RPC-mediated writes |
| Reports & moderation | `report`, `report_attachment`, `report_event`, `admin_note`, `moderation_action`; `moderation_state/_at/_by/_reason` columns on content tables | `report.dedupe_key = type:id` |
| Notifications | `notification`, `notification_delivery`, `notification_delivery_config`, `notification_preference` | queue claimed by cron |
| Rewards / credit | `credit_account`, `credit_ledger_account`, `credit_journal`, `credit_entry`, `credit_lot`, `credit_reservation`, `credit_adjustment_request`, `reward_program_setting`, `reward_rule`, `reward_campaign`, `reward_budget_period`, `reward_event`, `reward_outbox`, `reward_rebate_run`, `risk_signal`, `referral_code`, `referral_touch`, `referral_attribution`, `user_referral` | no FK from credit tables to `user_info` (history outlives deletion) |
| Field programme | `fieldops_program_setting`, `fieldops_region`, `fieldops_territory`, `fieldops_campaign`, `fieldops_team`, `fieldops_team_member`, `fieldops_commission_rule`, `fieldops_assignment`, `fieldops_prospect`, `fieldops_onboarding`, `fieldops_onboarding_evidence`, `fieldops_onboarding_event`, `fieldops_commission`, `fieldops_commission_event`, `fieldops_job_run`, `fieldops_payout_batch`, `fieldops_payout_item`, `fieldops_content_brief`, `fieldops_content_submission` | member/owner ids stored without FK |
| Admin & platform | `admin_role`, `admin_permission`, `admin_role_permission`, `admin_user`, `admin_user_role`, `admin_audit_log`, `incident`, `app_error_event`, `app_error_group`, `app_request_metric`, `health_check_result`, `observability_config`, `rate_limit_bucket` | |
| Legacy / unused | `subscription`, `subscription_plan`, `subscription_checkout` (read-only history), `wallet` (partitioned, unused), `story`, `event_media`, `media_audit`, `transaction_status`, `receiving_account` | do not build on these without a decision |

## Partitioning

`review` (monthly partitions through 2026-12 + default, maintained by `ensure_future_review_partitions`, which switches row security on for each one it makes), `favorite` (p1–p4), `payment_method` (p0–p3), `user_image_history` (0–3), `wallet` (p0–p3, unused), `event_media` (p0–p3, unused), `story`, `event_share`, `media_audit` (default partitions).

## Storage buckets

`place-claim-documents` (private; purged 30 days after decision), `report-attachments` (private), `message-attachments` (private), `fieldops-evidence` (private). Everything else (avatars, flyers, photos, highlights, QR) is on Cloudinary, referenced by public id + version.

## Views and materialised views

`user_profile_details` (public profile view), `app_request_metric_hourly`. Earlier documents mention an `event_search` materialised view; it never existed in this database, and the job that tried to refresh it was removed on 2026-09-13.

## Discovery

Search reads generated `search_tsv` columns on `event`, `place`, `user_info`, `place_service` and `content_post`, built from folded text (lower case, no accents; `_search_fold`), and the folded `search_title` / `search_name` columns. Words that widen a search are rows in `search_concept`; date words ("tomorrow", "ce week-end") are rows in `search_date_term`. See [search-languages.md](search-languages.md). Opt-ins and notices: `notification_subscription`, `notification_prompt_state`, `recommendation`, `recommendation_digest`, `recommendation_digest_skip`; settings in `discovery_program_setting`; anonymous analytics in `search_query_log`. See [discovery-search-and-recommendations.md](discovery-search-and-recommendations.md).

## Abonten Weekly

`weekly_program_setting` (one row), `weekly_scope` (Ghana seeded; regional centre + radius), `weekly_edition` (one per scope per Monday, `version` for concurrency), `weekly_section`, `weekly_item` (polymorphic `subject_type` + `subject_id`, no foreign key; validity computed at read time). All service-role only. See [weekly-highlights.md](weekly-highlights.md).

## The Shop

`shop_program_setting` (one row: switches, audience, hold, accept window, settle hours, limits), `shop` (one per place or one of an account's own; currency and market fixed at opening; `trusted_at` after the first approved product), `shop_product` + `shop_product_option` (catalogue and menu: review state, moderation, stock), `shop_order` + `shop_order_item` (names and prices copied) + `shop_order_event` (append-only trace), `payout_ready_shop_order`. Money: `payment_attempt.shop_order_id`, transaction reason `Shop_Purchase`, ledger types `shop_sale` / `shop_refund` settled by `shop_order_settled()`. Service role only ([shop.md](shop.md)).

## Business tools

`tool_program_setting` (one row per tool), `page_link` / `page_faq` (owner: account, place or event), `announcement` + `announcement_delivery`, `tool_price_tier` + `tool_purchase` (boosts and featured shops; `payment_attempt.tool_purchase_id`, reason `Tool_Purchase`), `announcement_boost`, `shop_feature`, `event_waitlist` + `event_waitlist_state` + `event_waitlist_release`. Service role only ([business-tools.md](business-tools.md)).

## On Abonten showcase

`showcase_program_setting` (one row: switch, audience, fewest and most per row), `showcase_entry` (a host account or a place on one market's wall, optionally one launched city, a staff order and note; once per market), `showcase_daily_count` (taps and follows from the wall per entry per market day). Whether an entry shows is computed on every read (`_showcase_subject_state`). All service-role only. See [showcase.md](showcase.md).

## Spotlight and Stories

`content_program_setting` (one row); `follow` (organizer or place targets); `content_post` (one table for Spotlights and Stories: `kind`, `publisher_kind`, status, `moderation_state`, `expires_at`, counters, `search_tsv`) with `content_media` per item; engagement `content_like`, `content_reaction`, `content_save`, `content_share`, `content_comment`, `content_comment_like`, `content_not_interested`, `content_mute`, `content_story_seen`; telemetry `content_view`, `content_click` (hashed viewer key, `valid` flag) rolled up into `content_post_daily_stat`; promotions `content_promotion_pricing` and `content_audience_snapshot` (budget pricing and measured audience), `content_campaign`, `content_campaign_checkout`, `content_campaign_ledger` (append-only), `content_campaign_event`, `content_campaign_conversion`. `payment_attempt.content_campaign_checkout_id` is the fifth payment target. No client writes. See [spotlight-and-stories.md](spotlight-and-stories.md).

## Abonten Safety

`safety_program_setting` (one row, ships off); `safety_contact` (a person's trusted contacts, pending/accepted/declined, invite token hash) and `safety_contact_optout` (numbers that asked not to be texted, about one person or anyone); `safety_session` (SOS / check-in / share; one open per person; idempotent `client_request_id`; last position), `safety_location` (positions, deleted 7 days after the session closes), `safety_recipient` (who was told, view token hash, views, answer), `safety_message` (outbox of texts, emails and pushes, unique per recipient, purpose and channel), `safety_session_event` (timeline). `market.safety_config` holds each market's emergency numbers. All service-role only. See [safety.md](safety.md).

## Where to look

Full column-level detail: `PROJECT.md §7` and the migration files. Discrepancy register: `PROJECT.md §7.6`. Replay fingerprint (tables/policies/functions/columns) is compared to production after every migration batch.
