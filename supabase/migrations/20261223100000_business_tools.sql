-- The other business tools (docs/specifications/business-tools-and-shop.md
-- section 4, decisions BT4 and BT10–BT12; docs/architecture/business-tools.md):
--
--   * Announcements: an organizer or a place tells its followers a short
--     update (2 free a week, BT10). Followers get a notice, and a push at
--     most once a day across every account they follow; the update shows on
--     the page under Updates for 30 days.
--   * A paid boost shows an announcement as a Sponsored card in Explore and
--     For you near the account's area (3 or 7 days, BT12). No push to people
--     who do not follow the account, ever.
--   * Waiting lists: when every ticket of an event is sold out, buyers join
--     the list; when tickets come back, the first 50 are told at once and
--     everyone else 15 minutes later (BT11).
--   * Page extras: up to 6 links on a profile or a place, up to 10 common
--     questions on a profile, a place or an event.
--   * Featured shops: the Featured row of Shop in Explore, paid like the
--     boost (7 or 30 days, BT12).
--
-- Money, in one sentence per rule:
--   * A boost or a featured shop is a `tool_purchase`, priced from
--     `tool_price_tier` by the server, never from the caller.
--   * It is recorded by tool_purchase_record_payment() only: one
--     `transaction` (reason Tool_Purchase) and the boost / feature window,
--     in one database transaction. Abonten keeps the money (like a featured
--     place): no seller ledger, no service fee.
--   * Staff may refund one in full (tool_purchase_refund_plan): the window
--     ends, the payment waits for the provider, the services ask it once.
--
-- Everything here is service-role only. Every tool ships switched off.

begin;

-- ---------------------------------------------------------------------------
-- 1. Programme settings (one row per tool)
-- ---------------------------------------------------------------------------

create table public.tool_program_setting (
  tool           text primary key
                   check (tool in ('announcements', 'waitlist', 'page_extras', 'paid_tools')),
  enabled        boolean not null default false,
  audience       text not null default 'staff' check (audience in ('staff', 'beta', 'all')),
  beta_user_ids  uuid[] not null default '{}',
  -- The tool's numbers (validated by @abonten/services/tools/toolProgram):
  --   announcements  freePerWeek, updatesDays, pushesPerFollowerPerDay
  --   waitlist       headStartMinutes, headStartPeople
  --   page_extras    maxLinks, maxFaqs
  --   paid_tools     holdMinutes, boostRadiusKm
  config         jsonb not null default '{}'::jsonb check (jsonb_typeof(config) = 'object'),
  updated_at     timestamptz not null default now(),
  updated_by     uuid references public.user_info (id) on delete set null
);

insert into public.tool_program_setting (tool, config) values
  ('announcements', '{"freePerWeek": 2, "updatesDays": 30, "pushesPerFollowerPerDay": 1}'),
  ('waitlist',      '{"headStartMinutes": 15, "headStartPeople": 50}'),
  ('page_extras',   '{"maxLinks": 6, "maxFaqs": 10}'),
  ('paid_tools',    '{"holdMinutes": 30, "boostRadiusKm": 50}')
on conflict (tool) do nothing;

comment on table public.tool_program_setting is
  'Switches and numbers of the business tools (announcements, waiting lists, page extras, paid tools). Service role only.';

-- ---------------------------------------------------------------------------
-- 2. Page extras: links and common questions
-- ---------------------------------------------------------------------------

create table public.page_link (
  id          uuid primary key default gen_random_uuid(),
  owner_kind  text not null check (owner_kind in ('account', 'place')),
  owner_id    uuid not null,
  label       text not null check (char_length(btrim(label)) between 1 and 40),
  -- https only; a WhatsApp number is stored as its wa.me address.
  url         text not null check (url ~ '^https://[^\s]+$' and char_length(url) <= 500),
  position    smallint not null default 0 check (position between 0 and 99),
  created_at  timestamptz not null default now()
);
create index page_link_owner_idx on public.page_link (owner_kind, owner_id, position);

create table public.page_faq (
  id          uuid primary key default gen_random_uuid(),
  owner_kind  text not null check (owner_kind in ('account', 'place', 'event')),
  owner_id    uuid not null,
  question    text not null check (char_length(btrim(question)) between 3 and 200),
  answer      text not null check (char_length(btrim(answer)) between 1 and 1000),
  position    smallint not null default 0 check (position between 0 and 99),
  created_at  timestamptz not null default now()
);
create index page_faq_owner_idx on public.page_faq (owner_kind, owner_id, position);

comment on table public.page_link is
  'Labelled links on a profile or a place page (page extras). Service role only; written by page_extras_set.';
comment on table public.page_faq is
  'Common questions and answers on a profile, a place or an event (page extras). Service role only; written by page_extras_set.';

-- Replaces a page's links and/or questions in one step (a null list is left
-- as it is). The services check that the caller acts for the page; this
-- checks the limits and the shape.
create or replace function public.page_extras_set(
  p_owner_kind  text,
  p_owner_id    uuid,
  p_links       jsonb,
  p_faqs        jsonb,
  p_max_links   integer,
  p_max_faqs    integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_links integer;
  v_faqs  integer;
begin
  if p_owner_kind not in ('account', 'place', 'event') then
    return jsonb_build_object('error', 'owner_kind');
  end if;
  if p_links is not null then
    if p_owner_kind = 'event' then
      return jsonb_build_object('error', 'links_not_here');
    end if;
    if jsonb_typeof(p_links) <> 'array' then
      return jsonb_build_object('error', 'shape');
    end if;
    if jsonb_array_length(p_links) > least(greatest(p_max_links, 0), 20) then
      return jsonb_build_object('error', 'too_many_links', 'max', p_max_links);
    end if;
    delete from public.page_link where owner_kind = p_owner_kind and owner_id = p_owner_id;
    insert into public.page_link (owner_kind, owner_id, label, url, position)
    select p_owner_kind, p_owner_id, btrim(x.value ->> 'label'), btrim(x.value ->> 'url'),
           (x.ordinality - 1)::smallint
    from jsonb_array_elements(p_links) with ordinality as x(value, ordinality);
  end if;
  if p_faqs is not null then
    if jsonb_typeof(p_faqs) <> 'array' then
      return jsonb_build_object('error', 'shape');
    end if;
    if jsonb_array_length(p_faqs) > least(greatest(p_max_faqs, 0), 30) then
      return jsonb_build_object('error', 'too_many_faqs', 'max', p_max_faqs);
    end if;
    delete from public.page_faq where owner_kind = p_owner_kind and owner_id = p_owner_id;
    insert into public.page_faq (owner_kind, owner_id, question, answer, position)
    select p_owner_kind, p_owner_id, btrim(x.value ->> 'question'), btrim(x.value ->> 'answer'),
           (x.ordinality - 1)::smallint
    from jsonb_array_elements(p_faqs) with ordinality as x(value, ordinality);
  end if;
  select count(*) into v_links from public.page_link
  where owner_kind = p_owner_kind and owner_id = p_owner_id;
  select count(*) into v_faqs from public.page_faq
  where owner_kind = p_owner_kind and owner_id = p_owner_id;
  return jsonb_build_object('links', v_links, 'faqs', v_faqs);
end;
$$;

comment on function public.page_extras_set(text, uuid, jsonb, jsonb, integer, integer) is
  'Replaces the links ({label, url}[]) and/or questions ({question, answer}[]) of a profile, place or event page. Service role only; the caller has checked who acts for the page.';

-- A deleted place or event takes its extras with it (the owner id is not a
-- foreign key: it names one of three tables).
create or replace function public._page_extras_forget()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.page_link where owner_kind = tg_argv[0] and owner_id = old.id;
  delete from public.page_faq where owner_kind = tg_argv[0] and owner_id = old.id;
  return old;
end;
$$;

drop trigger if exists place_page_extras_forget on public.place;
create trigger place_page_extras_forget
  after delete on public.place
  for each row execute function public._page_extras_forget('place');

drop trigger if exists event_page_extras_forget on public.event;
create trigger event_page_extras_forget
  after delete on public.event
  for each row execute function public._page_extras_forget('event');

-- ---------------------------------------------------------------------------
-- 3. Announcements
-- ---------------------------------------------------------------------------

create table public.announcement (
  id                uuid primary key default gen_random_uuid(),
  -- Whose news it is: a person or a team.
  account_id        uuid not null references public.user_info (id) on delete cascade,
  -- Posted as one of the account's places (its followers are told); null =
  -- as the account (the organizer's followers).
  place_id          uuid references public.place (id) on delete cascade,
  -- The person who wrote it (a member, for a team).
  posted_by         uuid references public.user_info (id) on delete set null,
  body              text not null check (char_length(btrim(body)) between 1 and 500),
  photo_public_id   text check (photo_public_id is null or photo_public_id ~* '^[a-z0-9_/-]+$'),
  photo_version     text,
  -- An optional link to one of the account's own events, places or products.
  link_kind         text check (link_kind in ('event', 'place', 'product')),
  link_id           uuid,
  country_code      char(2) not null check (country_code ~ '^[A-Z]{2}$'),
  status            text not null default 'published' check (status in ('published', 'deleted')),
  moderation_state  text not null default 'visible'
                      check (moderation_state in ('visible', 'restricted', 'hidden', 'removed')),
  moderated_at      timestamptz,
  moderated_by      uuid,
  moderation_reason text,
  -- Shown under Updates until then (30 days; a boost may lengthen it).
  expires_at        timestamptz not null,
  recipients        integer not null default 0,
  pushed            integer not null default 0,
  created_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  constraint announcement_link_pair check ((link_kind is null) = (link_id is null))
);

create index announcement_account_idx on public.announcement (account_id, created_at desc);
create index announcement_place_idx on public.announcement (place_id, created_at desc) where place_id is not null;

comment on table public.announcement is
  'An update an organizer or a place sends its followers (announcements). Service role only (@abonten/services/tools/announcementsCore).';

-- Who was told about each announcement, and whether they got a push (the
-- one-push-a-day rule reads it).
create table public.announcement_delivery (
  announcement_id  uuid not null references public.announcement (id) on delete cascade,
  user_id          uuid not null references public.user_info (id) on delete cascade,
  notification_id  uuid references public.notification (id) on delete set null,
  pushed           boolean not null default false,
  created_at       timestamptz not null default now(),
  primary key (announcement_id, user_id)
);
create index announcement_delivery_pushed_idx
  on public.announcement_delivery (user_id, created_at) where pushed;

comment on table public.announcement_delivery is
  'Each follower told about an announcement, with their notice and whether it was pushed. Service role only.';

-- Posts an announcement and tells the followers in one step. The services
-- have checked who acts (announcements.post), the text, the photo and the
-- link; this checks the weekly allowance and does the fan-out.
create or replace function public.announcement_publish(
  p_account          uuid,
  p_place            uuid,
  p_actor            uuid,
  p_body             text,
  p_photo_public_id  text,
  p_photo_version    text,
  p_link_kind        text,
  p_link_id          uuid,
  p_publisher_name   text,
  p_page_link        text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  cfg          public.tool_program_setting;
  v_free       integer;
  v_days       integer;
  v_pushes     integer;
  v_used       integer;
  v_oldest     timestamptz;
  v_country    char(2);
  v_id         uuid;
  v_kind       text;
  v_target     uuid;
  v_recipients integer := 0;
  v_pushed     integer := 0;
  v_title      text;
  v_excerpt    text;
begin
  select * into cfg from public.tool_program_setting where tool = 'announcements';
  v_free   := least(greatest(coalesce((cfg.config ->> 'freePerWeek')::integer, 2), 0), 50);
  v_days   := least(greatest(coalesce((cfg.config ->> 'updatesDays')::integer, 30), 1), 365);
  v_pushes := least(greatest(coalesce((cfg.config ->> 'pushesPerFollowerPerDay')::integer, 1), 0), 10);

  -- One at a time per account, so two posts cannot both take the last one.
  perform pg_advisory_xact_lock(hashtextextended('announcement:' || p_account::text, 0));

  -- Deleted announcements count: posting and deleting cannot reset it.
  select count(*), min(created_at) into v_used, v_oldest
  from public.announcement
  where account_id = p_account and created_at > now() - interval '7 days';
  if v_used >= v_free then
    return jsonb_build_object('error', 'weekly_limit', 'free', v_free,
                              'nextAt', v_oldest + interval '7 days');
  end if;

  if p_place is not null then
    select pl.country_code into v_country from public.place pl where pl.id = p_place;
  end if;
  if v_country is null then
    select coalesce(u.country_code, public.default_market_country()) into v_country
    from public.user_info u where u.id = p_account;
  end if;

  insert into public.announcement (
    account_id, place_id, posted_by, body, photo_public_id, photo_version,
    link_kind, link_id, country_code, expires_at
  ) values (
    p_account, p_place, p_actor, btrim(p_body), p_photo_public_id, p_photo_version,
    p_link_kind, p_link_id, v_country, now() + make_interval(days => v_days)
  )
  returning id into v_id;

  v_kind := case when p_place is null then 'organizer' else 'place' end;
  v_target := coalesce(p_place, p_account);
  v_title := coalesce(nullif(btrim(p_publisher_name), ''), 'Abonten');
  v_excerpt := left(btrim(p_body), 200);

  -- The followers who can be told: active people (not a team, not the
  -- account itself), neither side blocking the other.
  create temporary table pg_temp._ann_followers on commit drop as
  select f.follower_id as user_id,
         (v_pushes > 0 and (
            select count(*) from public.announcement_delivery d
            where d.user_id = f.follower_id and d.pushed
              and d.created_at > now() - interval '24 hours') < v_pushes) as push
  from public.follow f
  join public.user_info u on u.id = f.follower_id
  where f.target_kind = v_kind and f.target_id = v_target
    and f.follower_id <> p_account
    and u.status_id = 1
    and u.account_kind <> 'team'
    and not exists (
      select 1 from public.conversation_block b
      where b.conversation_id is null
        and ((b.blocker_id = f.follower_id and b.blocked_id = p_account)
          or (b.blocker_id = p_account and b.blocked_id = f.follower_id)));

  with notices as (
    insert into public.notification (user_id, type, title, body, link, image_public_id, image_version, data)
    select x.user_id, 'announcement', v_title, v_excerpt, p_page_link,
           p_photo_public_id, p_photo_version,
           jsonb_build_object(
             'kind', 'announcement',
             'announcementId', v_id,
             'accountId', p_account,
             'placeId', p_place,
             'notice', jsonb_build_object(
               'id', 'announcement_posted',
               'params', jsonb_build_object('name', v_title, 'text', v_excerpt)))
    from pg_temp._ann_followers x
    returning id, user_id
  )
  insert into public.announcement_delivery (announcement_id, user_id, notification_id, pushed)
  select v_id, n.user_id, n.id, x.push
  from notices n join pg_temp._ann_followers x on x.user_id = n.user_id;

  drop table pg_temp._ann_followers;

  insert into public.notification_delivery (notification_id, user_id, channel, source, urgent)
  select d.notification_id, d.user_id, 'push', 'app', false
  from public.announcement_delivery d
  where d.announcement_id = v_id and d.pushed and d.notification_id is not null
  on conflict (notification_id, channel) do nothing;

  select count(*), count(*) filter (where pushed) into v_recipients, v_pushed
  from public.announcement_delivery where announcement_id = v_id;

  update public.announcement set recipients = v_recipients, pushed = v_pushed where id = v_id;

  return jsonb_build_object('id', v_id, 'recipients', v_recipients, 'pushed', v_pushed,
                            'used', v_used + 1, 'free', v_free);
end;
$$;

comment on function public.announcement_publish(uuid, uuid, uuid, text, text, text, text, uuid, text, text) is
  'Posts an announcement for an account (or one of its places) and tells its followers: a notice each, a push only to followers who had fewer than the daily number of announcement pushes in the last 24 hours. Refuses past the weekly allowance (BT10). Service role only.';

-- A deleted or removed announcement takes its notices with it: people
-- should not keep reading what the author withdrew or staff removed.
create or replace function public._announcement_withdrawn()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (new.status = 'deleted' and old.status is distinct from 'deleted')
     or (new.moderation_state in ('hidden', 'removed')
         and old.moderation_state not in ('hidden', 'removed')) then
    delete from public.notification n
    using public.announcement_delivery d
    where d.announcement_id = new.id and n.id = d.notification_id;
    -- The boost stops showing too (the window is not refunded by this).
    update public.announcement_boost set ends_at = least(ends_at, now())
    where announcement_id = new.id and ends_at > now();
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Paid tools: price tiers, purchases, boosts, featured shops
-- ---------------------------------------------------------------------------

create table public.tool_price_tier (
  id            smallint primary key,
  kind          text not null check (kind in ('announcement_boost', 'shop_feature')),
  country_code  char(2) not null check (country_code ~ '^[A-Z]{2}$'),
  currency      char(3) not null references public.currency (code),
  days          smallint not null check (days between 1 and 90),
  price_minor   bigint not null check (price_minor > 0),
  is_active     boolean not null default true,
  updated_at    timestamptz not null default now(),
  updated_by    uuid references public.user_info (id) on delete set null,
  unique (kind, country_code, days)
);

-- BT12 defaults, in the default market's own currency (editable in Admin).
insert into public.tool_price_tier (id, kind, country_code, currency, days, price_minor)
select t.id, t.kind, m.country_code, m.default_currency, t.days,
       t.major * public.currency_scale(m.default_currency)
from public.market m
cross join (values
  (1::smallint, 'announcement_boost', 3::smallint, 30),
  (2::smallint, 'announcement_boost', 7::smallint, 60),
  (3::smallint, 'shop_feature', 7::smallint, 50),
  (4::smallint, 'shop_feature', 30::smallint, 150)
) as t(id, kind, days, major)
where m.country_code = 'GH'
on conflict do nothing;

comment on table public.tool_price_tier is
  'Prices of the paid tools (boost an announcement, feature a shop) per market, in minor units. Service role only; editable in Admin › Tools.';

create table public.tool_purchase (
  id                uuid primary key default gen_random_uuid(),
  kind              text not null check (kind in ('announcement_boost', 'shop_feature')),
  -- The person who pays (their own card or wallet).
  buyer_id          uuid not null references public.user_info (id) on delete restrict,
  -- The account it is for (the buyer, or a team they buy for).
  account_id        uuid not null references public.user_info (id) on delete restrict,
  announcement_id   uuid references public.announcement (id) on delete restrict,
  shop_id           uuid references public.shop (id) on delete restrict,
  tier_id           smallint not null references public.tool_price_tier (id),
  days              smallint not null check (days between 1 and 90),
  amount            numeric not null check (amount > 0),
  currency          char(3) not null references public.currency (code),
  country_code      char(2) not null check (country_code ~ '^[A-Z]{2}$'),
  status            text not null default 'pending_payment'
                      check (status in ('pending_payment', 'paid', 'expired', 'cancelled', 'refunded')),
  platform          text check (platform in ('web', 'android', 'ios')),
  expires_at        timestamptz not null,
  paid_at           timestamptz,
  starts_at         timestamptz,
  ends_at           timestamptz,
  transaction_id    uuid references public.transaction (id) on delete restrict,
  refund_status     text not null default 'none'
                      check (refund_status in ('none', 'planned', 'requesting', 'requested', 'refunded', 'failed')),
  refund_claimed_at timestamptz,
  refund_attempts   integer not null default 0,
  refund_failure    text,
  refund_reason     text,
  refunded_at       timestamptz,
  refunded_by       uuid references public.user_info (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint tool_purchase_subject check (
    (kind = 'announcement_boost' and announcement_id is not null and shop_id is null)
    or (kind = 'shop_feature' and shop_id is not null and announcement_id is null))
);

create index tool_purchase_buyer_idx on public.tool_purchase (buyer_id, created_at desc);
create index tool_purchase_account_idx on public.tool_purchase (account_id, created_at desc);
create index tool_purchase_open_idx on public.tool_purchase (expires_at) where status = 'pending_payment';
create index tool_purchase_refund_idx on public.tool_purchase (refund_status) where refund_status in ('planned', 'requesting');
create unique index tool_purchase_transaction_once on public.tool_purchase (transaction_id) where transaction_id is not null;

comment on table public.tool_purchase is
  'A paid tool bought for an account: an announcement boost or a featured shop. Priced from tool_price_tier by the server; recorded by tool_purchase_record_payment. Service role only.';

create table public.announcement_boost (
  id               uuid primary key default gen_random_uuid(),
  announcement_id  uuid not null references public.announcement (id) on delete cascade,
  purchase_id      uuid not null unique references public.tool_purchase (id) on delete restrict,
  country_code     char(2) not null,
  -- Shown to readers within radius_km of here (the account's area).
  center           extensions.geography (point, 4326),
  radius_km        integer not null check (radius_km between 1 and 2000),
  starts_at        timestamptz not null,
  ends_at          timestamptz not null,
  impressions      integer not null default 0,
  clicks           integer not null default 0,
  created_at       timestamptz not null default now(),
  constraint announcement_boost_window check (ends_at > starts_at)
);
create index announcement_boost_active_idx on public.announcement_boost (country_code, ends_at);
create index announcement_boost_center_idx on public.announcement_boost using gist (center);

create table public.shop_feature (
  id           uuid primary key default gen_random_uuid(),
  shop_id      uuid not null references public.shop (id) on delete cascade,
  purchase_id  uuid not null unique references public.tool_purchase (id) on delete restrict,
  starts_at    timestamptz not null,
  ends_at      timestamptz not null,
  impressions  integer not null default 0,
  created_at   timestamptz not null default now(),
  constraint shop_feature_window check (ends_at > starts_at)
);
create index shop_feature_active_idx on public.shop_feature (ends_at);
create index shop_feature_shop_idx on public.shop_feature (shop_id);

comment on table public.announcement_boost is
  'When and where a boosted announcement shows as a Sponsored card. Written by tool_purchase_record_payment. Service role only.';
comment on table public.shop_feature is
  'When a shop is in the Featured row of Shop in Explore. Written by tool_purchase_record_payment. Service role only.';

drop trigger if exists announcement_withdrawn on public.announcement;
create trigger announcement_withdrawn
  after update of status, moderation_state on public.announcement
  for each row execute function public._announcement_withdrawn();

-- The money path learns about tool purchases.
alter table public.payment_attempt
  add column if not exists tool_purchase_id uuid
    references public.tool_purchase (id) on delete restrict;

create index if not exists idx_payment_attempt_tool_purchase
  on public.payment_attempt (tool_purchase_id) where tool_purchase_id is not null;

alter table public.payment_attempt drop constraint if exists payment_attempt_target_check;
alter table public.payment_attempt add constraint payment_attempt_target_check check (
  ((checkout_session_id is not null)::integer
   + (subscription_checkout_id is not null)::integer
   + (place_promotion_checkout_id is not null)::integer
   + (event_promotion_checkout_id is not null)::integer
   + (content_campaign_checkout_id is not null)::integer
   + (ticket_plan_id is not null)::integer
   + (shop_order_id is not null)::integer
   + (tool_purchase_id is not null)::integer) = 1
);

create unique index if not exists payment_attempt_one_open_per_tool_purchase
  on public.payment_attempt (tool_purchase_id)
  where tool_purchase_id is not null
    and status in ('initiated', 'pending', 'processing');

alter table public.transaction drop constraint if exists transaction_reason_check;
alter table public.transaction add constraint transaction_reason_check
  check (reason = any (array['Ticket_Purchase'::text, 'Plan_Purchase'::text,
                             'Promotion_Purchase'::text, 'Shop_Purchase'::text,
                             'Tool_Purchase'::text]));

-- Where a boosted announcement is shown: the place it was posted as, else
-- the account's next event, else one of its places, else the middle of its
-- market.
create or replace function public._announcement_area(p_announcement uuid)
returns extensions.geography
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select pl.location from public.place pl where pl.id = a.place_id),
    (select e.location from public.event e
     where e.organizer_id = a.account_id and e.status = 'published'
       and e.location is not null and coalesce(e.ends_at, e.starts_at) > now()
     order by e.starts_at nulls last limit 1),
    (select pl.location from public.place pl
     where pl.owner_id = a.account_id and pl.location is not null and pl.status = 'published'
     order by pl.created_at limit 1),
    (select extensions.st_setsrid(extensions.st_makepoint(m.centre_lng, m.centre_lat), 4326)::extensions.geography
     from public.market m
     where m.country_code = a.country_code and m.centre_lat is not null and m.centre_lng is not null))
  from public.announcement a
  where a.id = p_announcement;
$$;

-- Starts a purchase: the price from the tier, held for the hold time while
-- it is paid. The services have checked who acts (promotions.buy) and that
-- the subject is the account's; this checks it can be bought now.
create or replace function public.tool_purchase_create(
  p_kind      text,
  p_buyer     uuid,
  p_account   uuid,
  p_subject   uuid,
  p_tier      smallint,
  p_platform  text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  cfg        public.tool_program_setting;
  t          public.tool_price_tier;
  v_hold     integer;
  v_country  char(2);
  v_id       uuid;
  v_ann      public.announcement;
  v_shop     public.shop;
begin
  select * into cfg from public.tool_program_setting where tool = 'paid_tools';
  v_hold := least(greatest(coalesce((cfg.config ->> 'holdMinutes')::integer, 30), 10), 240);

  select * into t from public.tool_price_tier where id = p_tier and kind = p_kind and is_active;
  if not found then
    return jsonb_build_object('error', 'tier');
  end if;

  if p_kind = 'announcement_boost' then
    select * into v_ann from public.announcement where id = p_subject for update;
    if not found or v_ann.account_id <> p_account then
      return jsonb_build_object('error', 'not_found');
    end if;
    if v_ann.status <> 'published' or v_ann.moderation_state <> 'visible'
       or v_ann.expires_at <= now() then
      return jsonb_build_object('error', 'not_boostable');
    end if;
    v_country := v_ann.country_code;
  elsif p_kind = 'shop_feature' then
    select * into v_shop from public.shop where id = p_subject for update;
    if not found or v_shop.account_id <> p_account then
      return jsonb_build_object('error', 'not_found');
    end if;
    if v_shop.status <> 'open' or v_shop.moderation_state <> 'visible' then
      return jsonb_build_object('error', 'not_featurable');
    end if;
    v_country := v_shop.country_code;
  else
    return jsonb_build_object('error', 'kind');
  end if;

  if t.country_code <> v_country then
    return jsonb_build_object('error', 'tier');
  end if;

  -- One open purchase per subject and buyer: an older unpaid one gives way.
  update public.tool_purchase
  set status = 'cancelled', updated_at = now()
  where buyer_id = p_buyer and status = 'pending_payment'
    and (announcement_id = p_subject or shop_id = p_subject)
    and not exists (select 1 from public.payment_attempt pa
                    where pa.tool_purchase_id = tool_purchase.id
                      and pa.status in ('pending', 'processing'));

  insert into public.tool_purchase (
    kind, buyer_id, account_id, announcement_id, shop_id, tier_id, days, amount,
    currency, country_code, platform, expires_at
  ) values (
    p_kind, p_buyer, p_account,
    case when p_kind = 'announcement_boost' then p_subject end,
    case when p_kind = 'shop_feature' then p_subject end,
    t.id, t.days, public.minor_to_major(t.price_minor, t.currency), t.currency, v_country,
    p_platform, now() + make_interval(mins => v_hold)
  )
  returning id into v_id;

  return jsonb_build_object('purchaseId', v_id,
                            'amount', public.minor_to_major(t.price_minor, t.currency),
                            'amountMinor', t.price_minor,
                            'currency', t.currency, 'countryCode', v_country, 'days', t.days);
end;
$$;

-- Records a verified payment (the payment path's tool branch): the
-- transaction and the boost or feature window, once. A purchase that closed
-- before the money arrived answers 'closed' and the caller refunds it.
create or replace function public.tool_purchase_record_payment(
  p_attempt_id               uuid,
  p_amount_minor             bigint,
  p_provider_fee_minor       bigint,
  p_provider_transaction_id  text,
  p_payer_email              text,
  p_settlement_currency      text,
  p_gateway_response         jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  a         public.payment_attempt;
  p         public.tool_purchase;
  cfg       public.tool_program_setting;
  v_txn     uuid;
  v_name    text;
  v_fee     numeric;
  v_start   timestamptz;
  v_end     timestamptz;
  v_radius  integer;
  v_open    boolean;
begin
  select * into a from public.payment_attempt where id = p_attempt_id for update;
  if not found or a.tool_purchase_id is null then
    raise exception 'tool_purchase_record_payment: not a tool payment' using errcode = 'no_data_found';
  end if;

  select * into p from public.tool_purchase where id = a.tool_purchase_id for update;

  if p.transaction_id is not null then
    return jsonb_build_object('outcome', 'already', 'purchaseId', p.id, 'status', p.status,
                              'transactionId', p.transaction_id);
  end if;

  if a.status <> 'processing' then
    raise exception 'tool_purchase_record_payment: attempt is %', a.status
      using errcode = 'check_violation';
  end if;

  -- The subject must still be there to be shown.
  if p.kind = 'announcement_boost' then
    select (x.status = 'published' and x.moderation_state = 'visible') into v_open
    from public.announcement x where x.id = p.announcement_id;
  else
    select (x.status = 'open' and x.moderation_state = 'visible') into v_open
    from public.shop x where x.id = p.shop_id;
  end if;

  if p.status <> 'pending_payment' or not coalesce(v_open, false) then
    return jsonb_build_object('outcome', 'closed', 'purchaseId', p.id, 'status', p.status);
  end if;

  if upper(a.currency) <> p.currency
     or p_amount_minor <> public.major_to_minor(p.amount, p.currency)
     or public.major_to_minor(a.amount, a.currency) <> p_amount_minor then
    return jsonb_build_object('outcome', 'mismatch', 'purchaseId', p.id, 'status', p.status);
  end if;

  select coalesce(nullif(btrim(u.full_name), ''), u.username::text) into v_name
  from public.user_info u where u.id = p.buyer_id;

  v_fee := case when p_provider_fee_minor is null then null
                else public.minor_to_major(p_provider_fee_minor, p.currency) end;

  select id into v_txn from public.transaction
  where provider = a.provider and provider_reference = a.provider_reference;
  if v_txn is null then
    insert into public.transaction (
      user_id, full_name, email, reason, amount, credit_amount, currency, status,
      payment_method, payment_gateway_response, provider, provider_reference,
      provider_transaction_id, settlement_currency, settlement_amount, provider_fee,
      tax_amount, country_code, metadata
    ) values (
      p.buyer_id, coalesce(v_name, p_payer_email, ''), coalesce(p_payer_email, ''),
      'Tool_Purchase', p.amount, 0, p.currency, 'successful',
      coalesce(a.metadata ->> 'method', a.provider), p_gateway_response, a.provider,
      a.provider_reference, p_provider_transaction_id,
      upper(coalesce(p_settlement_currency, p.currency)),
      case when upper(coalesce(p_settlement_currency, p.currency)) = p.currency then p.amount end,
      v_fee, 0, p.country_code,
      jsonb_build_object('tool_purchase_id', p.id, 'tool', p.kind)
    )
    returning id into v_txn;
  end if;

  -- A second purchase for the same subject starts when the first ends.
  if p.kind = 'announcement_boost' then
    select greatest(now(), coalesce(max(b.ends_at), now())) into v_start
    from public.announcement_boost b where b.announcement_id = p.announcement_id;
    v_end := v_start + make_interval(days => p.days);
    select * into cfg from public.tool_program_setting where tool = 'paid_tools';
    v_radius := least(greatest(coalesce((cfg.config ->> 'boostRadiusKm')::integer, 50), 1), 2000);
    insert into public.announcement_boost (
      announcement_id, purchase_id, country_code, center, radius_km, starts_at, ends_at
    ) values (
      p.announcement_id, p.id, p.country_code, public._announcement_area(p.announcement_id),
      v_radius, v_start, v_end
    );
    -- The update stays on the page at least as long as it is boosted.
    update public.announcement set expires_at = greatest(expires_at, v_end)
    where id = p.announcement_id;
  else
    select greatest(now(), coalesce(max(f.ends_at), now())) into v_start
    from public.shop_feature f where f.shop_id = p.shop_id;
    v_end := v_start + make_interval(days => p.days);
    insert into public.shop_feature (shop_id, purchase_id, starts_at, ends_at)
    values (p.shop_id, p.id, v_start, v_end);
  end if;

  update public.tool_purchase
  set status = 'paid', paid_at = now(), starts_at = v_start, ends_at = v_end,
      transaction_id = v_txn, updated_at = now()
  where id = p.id;

  update public.payment_attempt
  set status = 'succeeded', paid_at = now(), verified_at = now(), updated_at = now(),
      transaction_id = v_txn
  where id = a.id;

  return jsonb_build_object('outcome', 'recorded', 'purchaseId', p.id, 'kind', p.kind,
                            'accountId', p.account_id, 'buyerId', p.buyer_id,
                            'startsAt', v_start, 'endsAt', v_end, 'transactionId', v_txn);
end;
$$;

-- Unpaid purchases whose hold ran out (a charge still in flight gets 30
-- more minutes, like shop orders).
create or replace function public.tool_purchase_expire_due()
returns integer
language sql
security definer
set search_path = ''
as $$
  with expired as (
    update public.tool_purchase p
    set status = 'expired', updated_at = now()
    where p.status = 'pending_payment'
      and p.expires_at < now()
      and not exists (
        select 1 from public.payment_attempt pa
        where pa.tool_purchase_id = p.id
          and (pa.status = 'processing'
               or (pa.status in ('initiated', 'pending') and p.expires_at > now() - interval '30 minutes')))
    returning 1
  )
  select count(*)::integer from expired;
$$;

-- Staff refund a paid purchase in full: the window ends now, the payment
-- waits for the provider, the services ask it once (toolRefunds.ts).
create or replace function public.tool_purchase_refund_plan(
  p_purchase  uuid,
  p_actor     uuid,
  p_reason    text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.tool_purchase;
begin
  select * into p from public.tool_purchase where id = p_purchase for update;
  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;
  if p.status <> 'paid' or p.transaction_id is null or p.refund_status <> 'none' then
    return jsonb_build_object('error', 'state', 'status', p.status, 'refundStatus', p.refund_status);
  end if;
  -- The window stops now. One that has not started yet (a second purchase
  -- queued after the first) is taken away whole: ending it before it
  -- starts would break its window check.
  delete from public.announcement_boost where purchase_id = p.id and starts_at >= now();
  delete from public.shop_feature where purchase_id = p.id and starts_at >= now();
  update public.announcement_boost set ends_at = now()
  where purchase_id = p.id and ends_at > now();
  update public.shop_feature set ends_at = now()
  where purchase_id = p.id and ends_at > now();
  update public.transaction
  set status = 'refund_pending', refund_requested_at = coalesce(refund_requested_at, now()),
      updated_at = now()
  where id = p.transaction_id and status = 'successful';
  update public.tool_purchase
  set refund_status = 'planned', refund_reason = left(p_reason, 500), refunded_by = p_actor,
      ends_at = greatest(coalesce(starts_at, now()), least(coalesce(ends_at, now()), now())),
      updated_at = now()
  where id = p.id;
  return jsonb_build_object('refundStatus', 'planned',
                            'amountMinor', public.major_to_minor(p.amount, p.currency));
end;
$$;

-- The provider's answer to a refund Abonten asked for (the webhook), or
-- staff recording one made by hand.
create or replace function public.tool_purchase_refund_outcome(
  p_transaction_id uuid,
  p_outcome        text,
  p_detail         text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.tool_purchase;
begin
  select * into p from public.tool_purchase where transaction_id = p_transaction_id for update;
  if not found then
    return jsonb_build_object('matched', false);
  end if;
  if p_outcome = 'processed' then
    if p.refund_status = 'refunded' then
      return jsonb_build_object('matched', true, 'changed', false, 'purchaseId', p.id, 'refundStatus', p.refund_status);
    end if;
    if p.refund_status = 'none' then
      return jsonb_build_object('matched', true, 'changed', false, 'purchaseId', p.id,
                                'refundStatus', p.refund_status, 'external', true);
    end if;
    update public.tool_purchase
    set refund_status = 'refunded', status = 'refunded', refunded_at = now(),
        refund_failure = null, updated_at = now()
    where id = p.id;
    update public.transaction set status = 'refunded', updated_at = now()
    where id = p.transaction_id and status in ('refund_pending', 'successful');
    update public.payment_attempt set status = 'refunded', updated_at = now()
    where transaction_id = p.transaction_id and status = 'succeeded';
    return jsonb_build_object('matched', true, 'changed', true, 'purchaseId', p.id, 'refundStatus', 'refunded');
  elsif p_outcome = 'failed' then
    if p.refund_status not in ('requesting', 'requested') then
      return jsonb_build_object('matched', true, 'changed', false, 'purchaseId', p.id, 'refundStatus', p.refund_status);
    end if;
    update public.tool_purchase
    set refund_status = 'failed', refund_failure = left(coalesce(p_detail, 'The provider refused the refund'), 500),
        updated_at = now()
    where id = p.id;
    return jsonb_build_object('matched', true, 'changed', true, 'purchaseId', p.id, 'refundStatus', 'failed');
  end if;
  raise exception 'tool_purchase_refund_outcome: outcome %', p_outcome using errcode = 'check_violation';
end;
$$;

-- Sponsored cards: boosted announcements shown now near the reader (or in
-- their market when no position is given), least seen first.
create or replace function public.announcement_boosts_near(
  p_country  text,
  p_lat      double precision default null,
  p_lng      double precision default null,
  p_limit    integer default 3
)
returns table (
  boost_id uuid, announcement_id uuid, account_id uuid, place_id uuid, body text,
  photo_public_id text, photo_version text, link_kind text, link_id uuid,
  created_at timestamptz, ends_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  with here as (
    select case when p_lat is not null and p_lng is not null
                then extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography
           end as point
  )
  select b.id, a.id, a.account_id, a.place_id, a.body, a.photo_public_id, a.photo_version,
         a.link_kind, a.link_id, a.created_at, b.ends_at
  from public.announcement_boost b
  join public.announcement a on a.id = b.announcement_id
  join public.user_info u on u.id = a.account_id
  cross join here h
  where b.starts_at <= now() and b.ends_at > now()
    and b.country_code = upper(p_country)
    and not (b.country_code = any (public.hidden_listing_countries()))
    and a.status = 'published' and a.moderation_state = 'visible'
    and u.status_id = 1
    and not exists (select 1 from public.team t where t.account_id = a.account_id and t.status <> 'active')
    and (h.point is null or b.center is null
         or extensions.st_dwithin(b.center, h.point, b.radius_km * 1000.0))
  order by b.impressions, b.ends_at
  limit least(greatest(coalesce(p_limit, 3), 1), 10);
$$;

-- The Featured row of Shop in Explore: open, listed shops with a feature
-- running now, nearest first.
create or replace function public.shop_featured_list(
  p_country  text,
  p_lat      double precision default null,
  p_lng      double precision default null,
  p_limit    integer default 12
)
returns table (
  shop_id uuid, slug text, name text, image_public_id text, image_version text,
  place_id uuid, place_name text, distance_km integer, product_photos jsonb, ends_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  with here as (
    select case when p_lat is not null and p_lng is not null
                then extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography
           end as point
  ),
  featured as (
    select f.shop_id, max(f.ends_at) as ends_at
    from public.shop_feature f
    where f.starts_at <= now() and f.ends_at > now()
    group by f.shop_id
  )
  select s.id, s.slug, s.name, s.image_public_id, s.image_version, s.place_id, pl.name,
         case when h.point is not null and s.location is not null
              then floor(extensions.st_distance(s.location, h.point) / 1000)::integer end,
         coalesce((
           select jsonb_agg(x.photo) from (
             select pr.photos -> 0 as photo
             from public.shop_product pr
             where pr.shop_id = s.id and pr.status = 'active' and pr.review_state = 'approved'
               and pr.moderation_state = 'visible' and jsonb_array_length(pr.photos) > 0
             order by pr.position, pr.created_at
             limit 3) x), '[]'::jsonb),
         fe.ends_at
  from featured fe
  join public.shop s on s.id = fe.shop_id
  join public.user_info u on u.id = s.account_id
  left join public.place pl on pl.id = s.place_id
  cross join here h
  where s.status = 'open' and s.moderation_state = 'visible'
    and s.country_code = upper(p_country)
    and not (s.country_code = any (public.hidden_listing_countries()))
    and u.status_id = 1
    and not exists (select 1 from public.team t where t.account_id = s.account_id and t.status <> 'active')
    and (s.place_id is null or (pl.status = 'published'
           and coalesce(pl.moderation_state, 'visible') not in ('hidden', 'removed')
           and pl.temporary_status is distinct from 'permanently_closed'))
  order by case when h.point is not null and s.location is not null
                then extensions.st_distance(s.location, h.point) end nulls last,
           fe.ends_at desc
  limit least(greatest(coalesce(p_limit, 12), 1), 30);
$$;

-- Counts a Sponsored card or a featured shop shown (impressions) or tapped.
create or replace function public.business_tools_count(
  p_kind  text,
  p_ids   uuid[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_kind = 'boost_impression' then
    update public.announcement_boost set impressions = impressions + 1
    where id = any (p_ids[1:20]);
  elsif p_kind = 'boost_click' then
    update public.announcement_boost set clicks = clicks + 1
    where id = any (p_ids[1:20]);
  elsif p_kind = 'feature_impression' then
    update public.shop_feature set impressions = impressions + 1
    where shop_id = any (p_ids[1:30]) and starts_at <= now() and ends_at > now();
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Waiting lists for sold-out events
-- ---------------------------------------------------------------------------

create table public.event_waitlist (
  event_id      uuid not null references public.event (id) on delete cascade,
  user_id       uuid not null references public.user_info (id) on delete cascade,
  created_at    timestamptz not null default now(),
  -- The last release this person was told about.
  notified_release bigint,
  notified_at   timestamptz,
  primary key (event_id, user_id)
);
create index event_waitlist_order_idx on public.event_waitlist (event_id, created_at);
create index event_waitlist_user_idx on public.event_waitlist (user_id, created_at desc);

-- Whether each event with a list was sold out when last looked at; the
-- change from sold out to not is a release.
create table public.event_waitlist_state (
  event_id    uuid primary key references public.event (id) on delete cascade,
  sold_out    boolean not null,
  checked_at  timestamptz not null default now()
);

create table public.event_waitlist_release (
  id            bigint generated always as identity primary key,
  event_id      uuid not null references public.event (id) on delete cascade,
  released_at   timestamptz not null default now(),
  -- Until then only the first `early_people` on the list were told.
  early_until   timestamptz not null,
  early_people  integer not null,
  told_early    integer not null default 0,
  told_rest     integer,
  done          boolean not null default false
);
create index event_waitlist_release_open_idx on public.event_waitlist_release (early_until) where not done;

comment on table public.event_waitlist is
  'People waiting for tickets to a sold-out event. Service role only (@abonten/services/tools/waitlistCore).';
comment on table public.event_waitlist_state is
  'Whether each event with a waiting list was sold out when the dispatch job last looked. Service role only.';
comment on table public.event_waitlist_release is
  'Each time tickets came back for an event with a waiting list: the head start for the first people, then everyone. Service role only.';

-- Sold out, by the rule of @abonten/core/getEventSoldOutStatus: the
-- capacity is used up, or every ticket type has a stock and too little of
-- it left for one purchase. An event without ticket types is never sold out.
create or replace function public._event_sold_out(p_event uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.ticket_type t where t.event_id = e.id)
     and (
       (e.capacity is not null and e.capacity > 0 and coalesce((
          select sum(a.number_of_tickets) from public.attendance a
          where a.event_id = e.id and a.status = 'attending'), 0) >= e.capacity)
       or not exists (
          select 1 from public.ticket_type t
          where t.event_id = e.id
            and (t.quantity is null or t.quantity >= greatest(1, coalesce(t.admits, 1)))))
  from public.event e
  where e.id = p_event;
$$;

-- Whether an event can be waited for: published, not started past its
-- last date, not cancelled, postponed, archived, hidden or removed.
create or replace function public._event_waitlist_open(p_event uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select e.status = 'published'
     and e.archived_at is null
     and e.postponed_at is null
     and coalesce(e.moderation_state, 'visible') not in ('hidden', 'removed')
     and coalesce(e.ends_at, e.starts_at, now() + interval '1 day') > now()
  from public.event e
  where e.id = p_event;
$$;

create or replace function public.event_waitlist_join(p_event uuid, p_user uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_organizer uuid;
  v_position  integer;
begin
  select organizer_id into v_organizer from public.event where id = p_event;
  if v_organizer is null then
    return jsonb_build_object('error', 'not_found');
  end if;
  if not coalesce(public._event_waitlist_open(p_event), false) then
    return jsonb_build_object('error', 'closed');
  end if;
  if v_organizer = p_user then
    return jsonb_build_object('error', 'own_event');
  end if;
  -- Someone who holds a ticket is not waiting (the job would take them off).
  if exists (select 1 from public.ticket t
             join public.ticket_type tt on tt.id = t.ticket_type_id
             where tt.event_id = p_event and t.user_id = p_user and t.status in ('active', 'used')) then
    return jsonb_build_object('error', 'has_ticket');
  end if;
  if exists (select 1 from public.event_waitlist w where w.event_id = p_event and w.user_id = p_user) then
    select count(*) into v_position from public.event_waitlist w
    where w.event_id = p_event
      and w.created_at <= (select x.created_at from public.event_waitlist x
                           where x.event_id = p_event and x.user_id = p_user);
    return jsonb_build_object('joined', true, 'position', v_position, 'already', true);
  end if;
  if not coalesce(public._event_sold_out(p_event), false) then
    return jsonb_build_object('error', 'not_sold_out');
  end if;
  insert into public.event_waitlist (event_id, user_id) values (p_event, p_user);
  insert into public.event_waitlist_state (event_id, sold_out) values (p_event, true)
  on conflict (event_id) do update set sold_out = true, checked_at = now();
  select count(*) into v_position from public.event_waitlist w where w.event_id = p_event;
  return jsonb_build_object('joined', true, 'position', v_position);
end;
$$;

-- What an event page shows about its list, in one read: whether it can be
-- joined, how many wait, and the reader's place (p_user null = signed out).
create or replace function public.event_waitlist_status(p_event uuid, p_user uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_organizer uuid;
  v_sold      boolean;
  v_open      boolean;
  v_waiting   integer;
  v_joined_at timestamptz;
  v_position  integer;
  v_ticket    boolean := false;
begin
  select organizer_id into v_organizer from public.event where id = p_event;
  if v_organizer is null then
    return jsonb_build_object('found', false);
  end if;
  v_sold := coalesce(public._event_sold_out(p_event), false);
  v_open := coalesce(public._event_waitlist_open(p_event), false);
  select count(*) into v_waiting from public.event_waitlist w where w.event_id = p_event;
  if p_user is not null then
    select w.created_at into v_joined_at from public.event_waitlist w
    where w.event_id = p_event and w.user_id = p_user;
    if v_joined_at is not null then
      select count(*) into v_position from public.event_waitlist w
      where w.event_id = p_event and w.created_at <= v_joined_at;
    end if;
    v_ticket := exists (select 1 from public.ticket t
                        join public.ticket_type tt on tt.id = t.ticket_type_id
                        where tt.event_id = p_event and t.user_id = p_user
                          and t.status in ('active', 'used'));
  end if;
  return jsonb_build_object(
    'found', true,
    'soldOut', v_sold,
    'waiting', v_waiting,
    'joined', v_joined_at is not null,
    'position', v_position,
    'canJoin', v_open and v_sold and v_joined_at is null and not v_ticket
               and v_organizer is distinct from p_user);
end;
$$;

-- The organizer's list: how many wait for each of these events, and
-- whether each is sold out now. Never who.
create or replace function public.event_waitlist_overview(p_events uuid[])
returns table (event_id uuid, waiting integer, sold_out boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id,
         (select count(*)::integer from public.event_waitlist w where w.event_id = e.id),
         coalesce(public._event_sold_out(e.id), false)
  from public.event e
  where e.id = any (p_events[1:200]);
$$;

-- Tells the people waiting when tickets come back: the first ones at once,
-- everyone else when the head start ends. Each person once per release.
-- Run by the business-tools job.
create or replace function public.event_waitlist_dispatch()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  cfg        public.tool_program_setting;
  v_minutes  integer;
  v_people   integer;
  r          record;
  rel        public.event_waitlist_release;
  v_sold     boolean;
  v_prev     boolean;
  v_new      bigint;
  v_releases integer := 0;
  v_told     integer := 0;
  v_n        integer;
begin
  select * into cfg from public.tool_program_setting where tool = 'waitlist';
  -- The switch is not read: switching the tool off stops new people
  -- joining, never telling those already waiting (nothing is stranded).
  v_minutes := least(greatest(coalesce((cfg.config ->> 'headStartMinutes')::integer, 15), 0), 240);
  v_people  := least(greatest(coalesce((cfg.config ->> 'headStartPeople')::integer, 50), 1), 10000);

  -- Lists of events that can no longer be waited for are cleared, and
  -- people who now hold a ticket leave the list.
  delete from public.event_waitlist w
  where not coalesce(public._event_waitlist_open(w.event_id), false);
  delete from public.event_waitlist w
  where exists (select 1 from public.ticket t
                join public.ticket_type tt on tt.id = t.ticket_type_id
                where tt.event_id = w.event_id and t.user_id = w.user_id
                  and t.status in ('active', 'used'));

  for r in select distinct w.event_id from public.event_waitlist w loop
    v_sold := coalesce(public._event_sold_out(r.event_id), true);
    select s.sold_out into v_prev from public.event_waitlist_state s where s.event_id = r.event_id;
    insert into public.event_waitlist_state (event_id, sold_out, checked_at)
    values (r.event_id, v_sold, now())
    on conflict (event_id) do update set sold_out = excluded.sold_out, checked_at = now();

    if not v_sold and coalesce(v_prev, true) then
      insert into public.event_waitlist_release (event_id, early_until, early_people)
      values (r.event_id, now() + make_interval(mins => v_minutes), v_people)
      returning id into v_new;
      v_releases := v_releases + 1;
      v_n := public._event_waitlist_tell(r.event_id, v_new, v_people);
      update public.event_waitlist_release set told_early = v_n where id = v_new;
      v_told := v_told + v_n;
    end if;
  end loop;

  -- Head starts that are over: everyone else on the list.
  for rel in
    select * from public.event_waitlist_release
    where not done and early_until <= now()
    order by id
    for update skip locked
  loop
    v_n := public._event_waitlist_tell(rel.event_id, rel.id, null);
    update public.event_waitlist_release set told_rest = v_n, done = true where id = rel.id;
    v_told := v_told + v_n;
  end loop;

  return jsonb_build_object('releases', v_releases, 'told', v_told);
end;
$$;

-- Tells up to p_limit people (null = all) not yet told about this release,
-- in the order they joined.
create or replace function public._event_waitlist_tell(p_event uuid, p_release bigint, p_limit integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  e      public.event;
  v_n    integer;
begin
  select * into e from public.event where id = p_event;
  create temporary table pg_temp._wl_tell on commit drop as
  select w.user_id
  from public.event_waitlist w
  join public.user_info u on u.id = w.user_id
  where w.event_id = p_event
    and w.notified_release is distinct from p_release
    and u.status_id = 1
  order by w.created_at, w.user_id
  limit coalesce(p_limit, 2147483647);

  with notices as (
    insert into public.notification (user_id, type, title, body, link, data)
    select x.user_id, 'waitlist_release', 'Tickets are back for ' || e.title,
           'Tickets for ' || e.title || ' are on sale again. Get yours before they go.',
           '/events/' || lower(e.event_code),
           jsonb_build_object(
             'kind', 'event',
             'eventId', e.id,
             'notice', jsonb_build_object(
               'id', 'waitlist_tickets_back',
               'params', jsonb_build_object('title', e.title)))
    from pg_temp._wl_tell x
    returning id, user_id
  )
  insert into public.notification_delivery (notification_id, user_id, channel, source, urgent)
  select n.id, n.user_id, 'push', 'app', false from notices n
  on conflict (notification_id, channel) do nothing;

  update public.event_waitlist w
  set notified_release = p_release, notified_at = now()
  from pg_temp._wl_tell x
  where w.event_id = p_event and w.user_id = x.user_id;

  get diagnostics v_n = row_count;
  drop table pg_temp._wl_tell;
  return v_n;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. The business-tools job
-- ---------------------------------------------------------------------------

create or replace function public.business_tools_tick()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_expired integer;
  v_waitlist jsonb;
begin
  v_expired := public.tool_purchase_expire_due();
  v_waitlist := public.event_waitlist_dispatch();
  -- Who was told about an announcement is kept 90 days (the push rule
  -- needs one day; the seller's figures read the announcement's counts).
  delete from public.announcement_delivery where created_at < now() - interval '90 days';
  return jsonb_build_object('expiredPurchases', v_expired, 'waitlist', v_waitlist);
end;
$$;

select cron.unschedule(j.jobname) from cron.job j where j.jobname = 'business-tools-tick';
select cron.schedule('business-tools-tick', '*/2 * * * *',
  $cron$select public.business_tools_tick();$cron$);

-- Refunds of boosts and featured shops are asked of the provider by the
-- shop job (POST /api/maintenance/shop, toolRefunds.ts): it runs while
-- there is shop work OR a tool refund to ask or to hand to staff.
create or replace function public.shop_work_due()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    exists (select 1 from public.shop_order o
            where o.status = 'pending_payment' and o.expires_at < now() - interval '1 minute')
    or exists (select 1 from public.shop_order o
               where o.status = 'paid' and o.accept_by < now())
    or exists (select 1 from public.shop_order o
               where o.refund_status = 'planned'
                  or (o.refund_status = 'requesting' and o.refund_claimed_at < now() - interval '15 minutes'))
    or exists (select 1 from public.tool_purchase p
               where p.refund_status = 'planned'
                  or (p.refund_status = 'requesting' and p.refund_claimed_at < now() - interval '15 minutes'));
$$;

-- ---------------------------------------------------------------------------
-- 7. A deleted account leaves the tools
-- ---------------------------------------------------------------------------

create or replace function public._business_tools_forget_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.page_link where owner_kind = 'account' and owner_id = new.id;
  delete from public.page_faq where owner_kind = 'account' and owner_id = new.id;
  delete from public.event_waitlist where user_id = new.id;
  update public.announcement set status = 'deleted', deleted_at = now()
  where account_id = new.id and status = 'published';
  return new;
end;
$$;

drop trigger if exists user_info_business_tools_forget on public.user_info;
create trigger user_info_business_tools_forget
  after update of status_id on public.user_info
  for each row
  when (new.status_id = 4 and old.status_id is distinct from 4)
  execute function public._business_tools_forget_account();

-- ---------------------------------------------------------------------------
-- 8. Reports, moderation and team capabilities
-- ---------------------------------------------------------------------------

alter table public.report drop constraint if exists report_target_type_check;
alter table public.report add constraint report_target_type_check
  check (target_type = any (array['event'::text, 'place'::text, 'event_review'::text,
    'place_review'::text, 'user_review'::text, 'user'::text, 'organizer'::text,
    'highlight'::text, 'message'::text, 'conversation'::text, 'spotlight'::text,
    'story'::text, 'content_comment'::text, 'shop'::text, 'shop_product'::text,
    'announcement'::text]));

alter table public.moderation_action drop constraint if exists moderation_action_target_type_check;
alter table public.moderation_action add constraint moderation_action_target_type_check
  check (target_type = any (array['event'::text, 'place'::text, 'event_review'::text,
    'place_review'::text, 'user_review'::text, 'highlight'::text, 'user'::text,
    'message'::text, 'conversation'::text, 'spotlight'::text, 'story'::text,
    'content_comment'::text, 'shop'::text, 'shop_product'::text, 'announcement'::text]));

do $patch$
declare
  v_def text := pg_get_functiondef(
    'public.apply_moderation_action(uuid, text, uuid, text, text, uuid, text)'::regprocedure);
  v_old text := 'when ''shop_product''    then ''public.shop_product''';
  v_new text := 'when ''shop_product''    then ''public.shop_product''
    when ''announcement''    then ''public.announcement''';
begin
  if position('''public.announcement''' in v_def) > 0 then
    return;
  end if;
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception 'migration check: apply_moderation_action anchor not found exactly once';
  end if;
  execute replace(v_def, v_old, v_new);
end;
$patch$;

-- ---------------------------------------------------------------------------
-- 8b. Admin permissions (Admin › Tools)
-- ---------------------------------------------------------------------------

insert into public.admin_permission (key, label, description) values
  ('tools.view',   'View business tools',
     'See the tools'' settings, announcements, prices and purchases of boosts and featured shops. Announcements are hidden or removed with the moderation permissions.'),
  ('tools.manage', 'Manage business tools',
     'Change the tools'' settings and prices, refund a boost or a featured shop, retry or record a refund. Requires step-up.')
on conflict (key) do nothing;

insert into public.admin_role_permission (role_key, permission_key) values
  ('operations',    'tools.view'),
  ('operations',    'tools.manage'),
  ('moderator',     'tools.view'),
  ('finance_admin', 'tools.view'),
  ('finance_admin', 'tools.manage'),
  ('support_admin', 'tools.view')
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- 9. Grants: nothing for clients
-- ---------------------------------------------------------------------------

do $grants$
declare
  t text;
begin
  foreach t in array array['tool_program_setting', 'page_link', 'page_faq', 'announcement',
    'announcement_delivery', 'tool_price_tier', 'tool_purchase', 'announcement_boost',
    'shop_feature', 'event_waitlist', 'event_waitlist_state', 'event_waitlist_release'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
    execute format('grant all on table public.%I to service_role', t);
  end loop;
end;
$grants$;

revoke all on function public.page_extras_set(text, uuid, jsonb, jsonb, integer, integer) from public, anon, authenticated;
revoke all on function public._page_extras_forget() from public, anon, authenticated;
revoke all on function public.announcement_publish(uuid, uuid, uuid, text, text, text, text, uuid, text, text) from public, anon, authenticated;
revoke all on function public._announcement_withdrawn() from public, anon, authenticated;
revoke all on function public._announcement_area(uuid) from public, anon, authenticated;
revoke all on function public.tool_purchase_create(text, uuid, uuid, uuid, smallint, text) from public, anon, authenticated;
revoke all on function public.tool_purchase_record_payment(uuid, bigint, bigint, text, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.tool_purchase_expire_due() from public, anon, authenticated;
revoke all on function public.tool_purchase_refund_plan(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.tool_purchase_refund_outcome(uuid, text, text) from public, anon, authenticated;
revoke all on function public.announcement_boosts_near(text, double precision, double precision, integer) from public, anon, authenticated;
revoke all on function public.shop_featured_list(text, double precision, double precision, integer) from public, anon, authenticated;
revoke all on function public.business_tools_count(text, uuid[]) from public, anon, authenticated;
revoke all on function public._event_sold_out(uuid) from public, anon, authenticated;
revoke all on function public._event_waitlist_open(uuid) from public, anon, authenticated;
revoke all on function public.event_waitlist_join(uuid, uuid) from public, anon, authenticated;
revoke all on function public.event_waitlist_status(uuid, uuid) from public, anon, authenticated;
revoke all on function public.event_waitlist_overview(uuid[]) from public, anon, authenticated;
revoke all on function public.event_waitlist_dispatch() from public, anon, authenticated;
revoke all on function public._event_waitlist_tell(uuid, bigint, integer) from public, anon, authenticated;
revoke all on function public.business_tools_tick() from public, anon, authenticated;
revoke all on function public._business_tools_forget_account() from public, anon, authenticated;

grant execute on function public.page_extras_set(text, uuid, jsonb, jsonb, integer, integer) to service_role;
grant execute on function public.announcement_publish(uuid, uuid, uuid, text, text, text, text, uuid, text, text) to service_role;
grant execute on function public.tool_purchase_create(text, uuid, uuid, uuid, smallint, text) to service_role;
grant execute on function public.tool_purchase_record_payment(uuid, bigint, bigint, text, text, text, jsonb) to service_role;
grant execute on function public.tool_purchase_expire_due() to service_role;
grant execute on function public.tool_purchase_refund_plan(uuid, uuid, text) to service_role;
grant execute on function public.tool_purchase_refund_outcome(uuid, text, text) to service_role;
grant execute on function public.announcement_boosts_near(text, double precision, double precision, integer) to service_role;
grant execute on function public.shop_featured_list(text, double precision, double precision, integer) to service_role;
grant execute on function public.business_tools_count(text, uuid[]) to service_role;
grant execute on function public.event_waitlist_join(uuid, uuid) to service_role;
grant execute on function public.event_waitlist_status(uuid, uuid) to service_role;
grant execute on function public.event_waitlist_overview(uuid[]) to service_role;
grant execute on function public.event_waitlist_dispatch() to service_role;
grant execute on function public.business_tools_tick() to service_role;
grant execute on function public._event_sold_out(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 10. Checks
-- ---------------------------------------------------------------------------

do $$
begin
  if position('''public.announcement''' in pg_get_functiondef(
       'public.apply_moderation_action(uuid, text, uuid, text, text, uuid, text)'::regprocedure)) = 0 then
    raise exception 'migration check: moderation does not reach announcements';
  end if;
  if exists (
    select 1 from information_schema.role_table_grants g
    where g.table_schema = 'public'
      and g.table_name in ('tool_program_setting', 'page_link', 'page_faq', 'announcement',
        'announcement_delivery', 'tool_price_tier', 'tool_purchase', 'announcement_boost',
        'shop_feature', 'event_waitlist', 'event_waitlist_state', 'event_waitlist_release')
      and g.grantee in ('anon', 'authenticated')) then
    raise exception 'migration check: a business-tools table is open to clients';
  end if;
  if not exists (select 1 from cron.job where jobname = 'business-tools-tick') then
    raise exception 'migration check: the business-tools job is not scheduled';
  end if;
end;
$$;

commit;
