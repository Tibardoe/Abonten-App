-- The Shop (docs/specifications/business-tools-and-shop.md, decisions
-- BT1–BT16; docs/architecture/shop.md).
--
-- Places and organizers (people and teams) sell goods: a catalogue that is
-- also a menu (a product with "Sell online" off is shown with its price and
-- never put in a cart), orders paid through the ordinary payment flow,
-- pickup with a code or the seller's own delivery, and the money settled
-- to the seller 48 hours after the order is completed.
--
-- Money, in one sentence per rule:
--   * The buyer pays the price, the seller's delivery fee and Abonten's
--     service fee on top (BT1, the ticket rate); the seller gets 100% of the
--     price and delivery fee.
--   * A paid order is recorded by shop_order_record_payment() only: one
--     `transaction` (reason Shop_Purchase), its platform fee entry, and the
--     seller's `shop_sale` ledger row, in one database transaction.
--   * A cancelled paid order is refunded in full (price, delivery fee and
--     service fee) through its own charge: a `shop_refund` ledger row, a fee
--     refund adjustment, and the refund planned on the order; the
--     services ask the provider once (shopRefunds.ts), the webhook confirms.
--   * A sale is payable once shop_order_settled(): completed, 48 hours on,
--     no problem reported and open. Every balance function counts shop
--     money with that rule beside is_event_settled().
--
-- Everything here is service-role only. The programme ships switched off.

begin;

-- ---------------------------------------------------------------------------
-- 1. Programme settings
-- ---------------------------------------------------------------------------

create table public.shop_program_setting (
  id                       smallint primary key default 1 check (id = 1),
  enabled                  boolean not null default false,
  audience                 text not null default 'staff'
                             check (audience in ('staff', 'beta', 'all')),
  beta_user_ids            uuid[] not null default '{}',
  -- Off: shops show their catalogue as a menu; nobody can order.
  selling_enabled          boolean not null default true,
  -- Off: only pickup is offered.
  delivery_enabled         boolean not null default true,
  -- How long an unpaid order holds its stock (BT5).
  hold_minutes             integer not null default 30
                             check (hold_minutes between 10 and 240),
  -- A paid order the seller has not accepted by then is cancelled and
  -- refunded in full (BT9).
  accept_within_hours      integer not null default 24
                             check (accept_within_hours between 1 and 168),
  -- A pickup not collected this long after it was ready may be cancelled by
  -- the seller (BT13).
  uncollected_cancel_days  integer not null default 7
                             check (uncollected_cancel_days between 1 and 60),
  -- A completed order's money becomes payable this long after (BT8). Copied
  -- onto each order when it completes.
  settle_hours             integer not null default 48
                             check (settle_hours between 1 and 720),
  max_products_per_shop    integer not null default 200
                             check (max_products_per_shop between 1 and 2000),
  max_photos_per_product   integer not null default 6
                             check (max_photos_per_product between 1 and 12),
  max_lines_per_order      integer not null default 20
                             check (max_lines_per_order between 1 and 100),
  updated_at               timestamptz not null default now(),
  updated_by               uuid references public.user_info (id) on delete set null
);

insert into public.shop_program_setting (id) values (1)
on conflict (id) do nothing;

comment on table public.shop_program_setting is
  'The Shop programme switches and rules (one row). Service role only.';

-- ---------------------------------------------------------------------------
-- 2. Shops, products, options
-- ---------------------------------------------------------------------------

create table public.shop (
  id                   uuid primary key default gen_random_uuid(),
  -- The seller: a person or a team. Never changes.
  account_id           uuid not null references public.user_info (id) on delete cascade,
  -- A place's shop (one per place); null = the account's own shop (one).
  place_id             uuid references public.place (id) on delete cascade,
  name                 text not null check (char_length(btrim(name)) between 2 and 80),
  slug                 text not null unique
                         check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 90),
  about                text check (about is null or char_length(about) <= 1000),
  image_public_id      text check (image_public_id is null or image_public_id ~* '^[a-z0-9_/-]+$'),
  image_version        text,
  country_code         char(2) not null check (country_code ~ '^[A-Z]{2}$'),
  currency             char(3) not null references public.currency (code),
  timezone             text not null,
  status               text not null default 'open'
                         check (status in ('open', 'paused', 'closed')),
  -- Pickup (BT2): at the place, or an address the seller gives.
  pickup_enabled       boolean not null default true,
  pickup_address       text check (pickup_address is null or char_length(pickup_address) <= 300),
  pickup_instructions  text check (pickup_instructions is null or char_length(pickup_instructions) <= 500),
  location             extensions.geography (point, 4326),
  -- The seller's own delivery: a flat fee, the areas they cover.
  delivery_enabled     boolean not null default false,
  delivery_fee         numeric not null default 0 check (delivery_fee >= 0),
  delivery_areas       text check (delivery_areas is null or char_length(delivery_areas) <= 500),
  delivery_note        text check (delivery_note is null or char_length(delivery_note) <= 500),
  -- Usual time to get an order ready, shown to buyers.
  ready_minutes        integer check (ready_minutes is null or ready_minutes between 5 and 10080),
  auto_accept          boolean not null default false,
  contact_phone        text check (contact_phone is null or char_length(contact_phone) <= 40),
  -- Set when staff approve the shop's first product (BT3): from then on new
  -- products show at once.
  trusted_at           timestamptz,
  moderation_state     text not null default 'visible'
                         check (moderation_state in ('visible', 'restricted', 'hidden', 'removed')),
  moderated_at         timestamptz,
  moderated_by         uuid,
  moderation_reason    text,
  paused_reason        text check (paused_reason is null or paused_reason in ('seller', 'staff', 'owner_changed')),
  search_name          text generated always as (public._search_fold(coalesce(name, ''))) stored,
  created_by           uuid references public.user_info (id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  closed_at            timestamptz,
  constraint shop_fulfilment_check check (pickup_enabled or delivery_enabled)
);

create unique index shop_one_per_place
  on public.shop (place_id) where place_id is not null and status <> 'closed';
create unique index shop_one_own_per_account
  on public.shop (account_id) where place_id is null and status <> 'closed';
create index shop_account_idx on public.shop (account_id);
create index shop_location_idx on public.shop using gist (location) where location is not null;
create index shop_search_name_trgm on public.shop using gin (search_name extensions.gin_trgm_ops);

comment on table public.shop is
  'A seller''s shop: one per place, or one of an account''s own. Service role only (@abonten/services/shop).';

create table public.shop_product (
  id                uuid primary key default gen_random_uuid(),
  shop_id           uuid not null references public.shop (id) on delete cascade,
  name              text not null check (char_length(btrim(name)) between 2 and 120),
  description       text check (description is null or char_length(description) <= 2000),
  -- BT6: the allowed categories. Prohibited goods (alcohol and tobacco,
  -- medicines, weapons, adult content, live animals, counterfeits, tickets
  -- for other events, gift cards and stored value) have none.
  category          text not null check (category in (
                      'food', 'drinks', 'clothing', 'accessories', 'beauty',
                      'home', 'art', 'books', 'merch', 'electronics',
                      'sports', 'kids', 'other')),
  price             numeric not null check (price >= 0),
  currency          char(3) not null references public.currency (code),
  -- [{ "publicId": "...", "version": "..." }], at most the programme's
  -- max_photos_per_product.
  photos            jsonb not null default '[]'::jsonb
                      check (jsonb_typeof(photos) = 'array' and jsonb_array_length(photos) <= 12),
  -- Null = unlimited. A product with options keeps its stock per option.
  stock             integer check (stock is null or stock >= 0),
  max_per_order     integer check (max_per_order is null or max_per_order between 1 and 100),
  -- Off = a menu item: shown with its price, never ordered.
  sell_online       boolean not null default true,
  status            text not null default 'active'
                      check (status in ('active', 'hidden', 'archived')),
  -- Shown under "Extras" on one of the seller's events; picked up there.
  event_id          uuid references public.event (id) on delete set null,
  pickup_at_event   boolean not null default false,
  review_state      text not null default 'waiting'
                      check (review_state in ('waiting', 'approved', 'rejected')),
  review_reason     text check (review_reason is null or char_length(review_reason) <= 500),
  reviewed_at       timestamptz,
  reviewed_by       uuid,
  moderation_state  text not null default 'visible'
                      check (moderation_state in ('visible', 'restricted', 'hidden', 'removed')),
  moderated_at      timestamptz,
  moderated_by      uuid,
  moderation_reason text,
  position          integer not null default 0,
  sold_count        integer not null default 0 check (sold_count >= 0),
  search_name       text generated always as (public._search_fold(coalesce(name, ''))) stored,
  search_tsv        tsvector generated always as (
                      setweight(to_tsvector('simple'::regconfig, public._search_fold(coalesce(name, ''))), 'A') ||
                      setweight(to_tsvector('simple'::regconfig,
                        public._search_fold(left(coalesce(description, ''), 2000))), 'C')
                    ) stored,
  created_by        uuid references public.user_info (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint shop_product_event_pickup_check check (not pickup_at_event or event_id is not null),
  constraint shop_product_online_price_check check (not sell_online or price > 0)
);

create index shop_product_shop_idx on public.shop_product (shop_id, position, created_at);
create index shop_product_review_idx on public.shop_product (created_at) where review_state = 'waiting' and status <> 'archived';
create index shop_product_event_idx on public.shop_product (event_id) where event_id is not null;
create index shop_product_listed_idx on public.shop_product (category, created_at desc, id desc)
  where status = 'active' and review_state = 'approved' and moderation_state = 'visible';
create index shop_product_search_name_trgm on public.shop_product using gin (search_name extensions.gin_trgm_ops);
create index shop_product_search_tsv_idx on public.shop_product using gin (search_tsv);

comment on table public.shop_product is
  'A shop''s products and menu items. Service role only.';

create table public.shop_product_option (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references public.shop_product (id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 60),
  -- Null = the product's price.
  price       numeric check (price is null or price > 0),
  stock       integer check (stock is null or stock >= 0),
  status      text not null default 'active' check (status in ('active', 'archived')),
  position    integer not null default 0,
  created_at  timestamptz not null default now()
);

create index shop_product_option_product_idx on public.shop_product_option (product_id, position);

-- ---------------------------------------------------------------------------
-- 3. Orders
-- ---------------------------------------------------------------------------

create table public.shop_order (
  id                   uuid primary key default gen_random_uuid(),
  code                 text not null unique,
  shop_id              uuid not null references public.shop (id) on delete restrict,
  -- The account the money is the seller's of (shop.account_id when ordered).
  seller_account_id    uuid not null references public.user_info (id) on delete restrict,
  buyer_id             uuid not null references public.user_info (id) on delete cascade,
  status               text not null default 'pending_payment' check (status in (
                         'pending_payment', 'paid', 'accepted', 'ready',
                         'out_for_delivery', 'completed', 'cancelled', 'expired')),
  fulfilment           text not null check (fulfilment in ('pickup', 'delivery')),
  -- Picked up at this event of the seller's, on the day.
  event_id             uuid references public.event (id) on delete set null,
  delivery_address     text check (delivery_address is null or char_length(delivery_address) <= 300),
  delivery_phone       text check (delivery_phone is null or char_length(delivery_phone) <= 40),
  delivery_note        text check (delivery_note is null or char_length(delivery_note) <= 500),
  buyer_note           text check (buyer_note is null or char_length(buyer_note) <= 500),
  buyer_name           text,
  country_code         char(2) not null check (country_code ~ '^[A-Z]{2}$'),
  currency             char(3) not null references public.currency (code),
  subtotal             numeric not null check (subtotal >= 0),
  delivery_fee         numeric not null default 0 check (delivery_fee >= 0),
  service_fee          numeric not null default 0 check (service_fee >= 0),
  fee_rate             numeric not null check (fee_rate >= 0 and fee_rate < 1),
  total                numeric not null check (total > 0),
  pickup_code          text not null check (pickup_code ~ '^[0-9]{6}$'),
  expires_at           timestamptz not null,
  paid_at              timestamptz,
  accept_by            timestamptz,
  accepted_at          timestamptz,
  ready_at             timestamptz,
  out_for_delivery_at  timestamptz,
  completed_at         timestamptz,
  settles_at           timestamptz,
  cancelled_at         timestamptz,
  expired_at           timestamptz,
  cancelled_by         text check (cancelled_by is null or cancelled_by in ('buyer', 'seller', 'staff', 'system')),
  cancel_reason        text check (cancel_reason is null or cancel_reason in (
                         'buyer_changed_mind', 'out_of_stock', 'cannot_fulfil',
                         'not_collected', 'not_accepted', 'shop_closed',
                         'problem_refund', 'staff', 'unpaid', 'other')),
  cancel_note          text check (cancel_note is null or char_length(cancel_note) <= 500),
  transaction_id       uuid references public.transaction (id) on delete set null,
  refund_status        text not null default 'none' check (refund_status in (
                         'none', 'planned', 'requesting', 'requested', 'refunded', 'failed')),
  refund_minor         bigint check (refund_minor is null or refund_minor >= 0),
  refund_attempts      integer not null default 0,
  refund_claimed_at    timestamptz,
  refund_requested_at  timestamptz,
  refunded_at          timestamptz,
  refund_failure       text,
  problem_reported_at  timestamptz,
  problem_note         text check (problem_note is null or char_length(problem_note) <= 1000),
  problem_resolved_at  timestamptz,
  problem_resolution   text check (problem_resolution is null or problem_resolution in ('dismissed', 'refunded')),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint shop_order_sum_check check (total = subtotal + delivery_fee + service_fee),
  constraint shop_order_delivery_check check (
    fulfilment <> 'delivery' or (delivery_address is not null and delivery_phone is not null)),
  constraint shop_order_event_pickup_check check (event_id is null or fulfilment = 'pickup')
);

create index shop_order_buyer_idx on public.shop_order (buyer_id, created_at desc, id desc);
create index shop_order_seller_idx on public.shop_order (seller_account_id, created_at desc, id desc);
create index shop_order_shop_idx on public.shop_order (shop_id, status, created_at desc);
create index shop_order_pending_idx on public.shop_order (expires_at) where status = 'pending_payment';
create index shop_order_accept_by_idx on public.shop_order (accept_by) where status = 'paid';
create index shop_order_refund_idx on public.shop_order (refund_status)
  where refund_status in ('planned', 'requesting', 'requested', 'failed');
create index shop_order_transaction_idx on public.shop_order (transaction_id) where transaction_id is not null;
create index shop_order_settles_idx on public.shop_order (settles_at) where status = 'completed';
create index shop_order_problem_idx on public.shop_order (problem_reported_at)
  where problem_reported_at is not null and problem_resolved_at is null;

comment on table public.shop_order is
  'An order from one shop. Written only by the shop_order_* functions. Service role only.';

create table public.shop_order_item (
  id           uuid primary key default gen_random_uuid(),
  order_id     uuid not null references public.shop_order (id) on delete cascade,
  product_id   uuid references public.shop_product (id) on delete set null,
  option_id    uuid references public.shop_product_option (id) on delete set null,
  -- Copied when ordered: the order keeps what was bought.
  name         text not null,
  option_name  text,
  photo        jsonb,
  unit_price   numeric not null check (unit_price > 0),
  quantity     integer not null check (quantity between 1 and 100),
  line_total   numeric not null check (line_total > 0),
  created_at   timestamptz not null default now()
);

create index shop_order_item_order_idx on public.shop_order_item (order_id);
create index shop_order_item_product_idx on public.shop_order_item (product_id) where product_id is not null;

create table public.shop_order_event (
  id                uuid primary key default gen_random_uuid(),
  order_id          uuid not null references public.shop_order (id) on delete cascade,
  kind              text not null check (kind in (
                      'created', 'paid', 'accepted', 'ready', 'out_for_delivery',
                      'completed', 'declined', 'cancelled', 'expired',
                      'refund_planned', 'refund_requested', 'refunded', 'refund_failed',
                      'refund_retry', 'refund_done_by_hand',
                      'problem_reported', 'problem_resolved')),
  -- Who did it: the person, and the account they acted for (a team).
  actor_id          uuid references public.user_info (id) on delete set null,
  actor_account_id  uuid references public.user_info (id) on delete set null,
  detail            jsonb not null default '{}'::jsonb,
  created_at        timestamptz not null default now()
);

create index shop_order_event_order_idx on public.shop_order_event (order_id, created_at);

-- ---------------------------------------------------------------------------
-- 4. Keeping rows honest
-- ---------------------------------------------------------------------------

create or replace function public._shop_touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger trg_shop_updated_at before update on public.shop
  for each row execute function public._shop_touch_updated_at();
create trigger trg_shop_product_updated_at before update on public.shop_product
  for each row execute function public._shop_touch_updated_at();
create trigger trg_shop_order_updated_at before update on public.shop_order
  for each row execute function public._shop_touch_updated_at();

-- A shop: its seller, place, country and currency are fixed; a place's shop
-- belongs to the place's owner; amounts carry the currency's precision.
create or replace function public._shop_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_owner uuid;
begin
  if tg_op = 'UPDATE' then
    if new.account_id is distinct from old.account_id
       or new.place_id is distinct from old.place_id
       or new.country_code is distinct from old.country_code
       or new.currency is distinct from old.currency then
      raise exception 'shop: seller, place, country and currency are fixed'
        using errcode = 'check_violation';
    end if;
    if old.status = 'closed' and new.status <> 'closed' then
      raise exception 'shop: a closed shop stays closed' using errcode = 'check_violation';
    end if;
  else
    if new.place_id is not null then
      select p.owner_id into v_owner from public.place p where p.id = new.place_id;
      if v_owner is distinct from new.account_id then
        raise exception 'shop: a place''s shop belongs to the place''s owner'
          using errcode = 'check_violation';
      end if;
    end if;
  end if;
  if public.money_round(new.delivery_fee, new.currency) <> new.delivery_fee then
    raise exception 'shop: delivery fee precision' using errcode = 'check_violation';
  end if;
  if new.status = 'closed' and new.closed_at is null then
    new.closed_at := now();
  end if;
  return new;
end;
$$;

create trigger trg_shop_guard before insert or update on public.shop
  for each row execute function public._shop_guard();

-- A product: the shop's currency, the currency's precision, at most the
-- programme's photos, an event of the seller's own. A new product of a shop
-- that passed its first check shows at once; otherwise it waits (BT3).
create or replace function public._shop_product_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  s          public.shop;
  v_max      integer;
  v_organizer uuid;
begin
  select * into s from public.shop where id = new.shop_id;
  if new.currency is distinct from s.currency then
    raise exception 'shop_product: the shop''s currency' using errcode = 'check_violation';
  end if;
  if public.money_round(new.price, new.currency) <> new.price then
    raise exception 'shop_product: price precision' using errcode = 'check_violation';
  end if;
  select max_photos_per_product into v_max from public.shop_program_setting where id = 1;
  if jsonb_array_length(new.photos) > coalesce(v_max, 6) then
    raise exception 'shop_product: too many photos' using errcode = 'check_violation';
  end if;
  if new.event_id is not null
     and (tg_op = 'INSERT' or new.event_id is distinct from old.event_id) then
    select e.organizer_id into v_organizer from public.event e where e.id = new.event_id;
    if v_organizer is distinct from s.account_id then
      raise exception 'shop_product: an event of the seller''s own' using errcode = 'check_violation';
    end if;
  end if;
  if tg_op = 'INSERT' then
    if s.trusted_at is not null then
      new.review_state := 'approved';
      new.reviewed_at := now();
    else
      new.review_state := 'waiting';
    end if;
  elsif tg_op = 'UPDATE' and new.shop_id is distinct from old.shop_id then
    raise exception 'shop_product: the shop is fixed' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger trg_shop_product_guard before insert or update on public.shop_product
  for each row execute function public._shop_product_guard();

create or replace function public._shop_product_option_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_currency char(3);
begin
  select p.currency into v_currency from public.shop_product p where p.id = new.product_id;
  if new.price is not null and public.money_round(new.price, v_currency) <> new.price then
    raise exception 'shop_product_option: price precision' using errcode = 'check_violation';
  end if;
  if tg_op = 'UPDATE' and new.product_id is distinct from old.product_id then
    raise exception 'shop_product_option: the product is fixed' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger trg_shop_product_option_guard before insert or update on public.shop_product_option
  for each row execute function public._shop_product_option_guard();

-- A place that changes hands takes its shop with it no further: the old
-- owner's shop closes (orders already paid are still the old owner's to
-- complete; their money stays theirs), and the new owner may open their own.
create or replace function public._shop_place_owner_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.owner_id is distinct from old.owner_id then
    update public.shop
    set status = 'closed', paused_reason = 'owner_changed'
    where place_id = new.id and status <> 'closed' and account_id is distinct from new.owner_id;
  end if;
  return null;
end;
$$;

create trigger trg_shop_place_owner_changed after update of owner_id on public.place
  for each row execute function public._shop_place_owner_changed();

-- The order's own record is append-only.
create or replace function public._shop_order_event_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- The record of an order is never changed. It goes only with its order
  -- (the cascade runs after the order row is gone).
  if tg_op = 'DELETE'
     and not exists (select 1 from public.shop_order o where o.id = old.order_id) then
    return old;
  end if;
  raise exception 'shop_order_event is append-only' using errcode = 'check_violation';
end;
$$;

create trigger trg_shop_order_event_append_only before update or delete on public.shop_order_event
  for each row execute function public._shop_order_event_append_only();

-- ---------------------------------------------------------------------------
-- 5. Access: service role only
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'shop_program_setting', 'shop', 'shop_product', 'shop_product_option',
    'shop_order', 'shop_order_item', 'shop_order_event'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to service_role', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. The existing money path learns about shop orders
-- ---------------------------------------------------------------------------

alter table public.payment_attempt
  add column if not exists shop_order_id uuid
    references public.shop_order (id) on delete restrict;

create index if not exists idx_payment_attempt_shop_order
  on public.payment_attempt (shop_order_id) where shop_order_id is not null;

alter table public.payment_attempt drop constraint if exists payment_attempt_target_check;
alter table public.payment_attempt add constraint payment_attempt_target_check check (
  ((checkout_session_id is not null)::integer
   + (subscription_checkout_id is not null)::integer
   + (place_promotion_checkout_id is not null)::integer
   + (event_promotion_checkout_id is not null)::integer
   + (content_campaign_checkout_id is not null)::integer
   + (ticket_plan_id is not null)::integer
   + (shop_order_id is not null)::integer) = 1
);

create unique index if not exists payment_attempt_one_open_per_shop_order
  on public.payment_attempt (shop_order_id)
  where shop_order_id is not null
    and status in ('initiated', 'pending', 'processing');

alter table public.transaction drop constraint if exists transaction_reason_check;
alter table public.transaction add constraint transaction_reason_check
  check (reason = any (array['Ticket_Purchase'::text, 'Plan_Purchase'::text,
                             'Promotion_Purchase'::text, 'Shop_Purchase'::text]));

alter table public.platform_fee_entry
  add column if not exists shop_order_id uuid
    references public.shop_order (id) on delete restrict;
create index if not exists idx_platform_fee_entry_shop_order
  on public.platform_fee_entry (shop_order_id) where shop_order_id is not null;

alter table public.organizer_ledger_entry
  add column if not exists shop_order_id uuid
    references public.shop_order (id) on delete restrict;

alter table public.organizer_ledger_entry drop constraint if exists organizer_ledger_entry_entry_type_check;
alter table public.organizer_ledger_entry add constraint organizer_ledger_entry_entry_type_check
  check (entry_type = any (array[
    'earning'::text, 'refund_adjustment'::text, 'refund_hold'::text, 'refund_release'::text,
    'payout_hold'::text, 'payout_release'::text,
    'promoter_commission'::text, 'promoter_commission_reversal'::text,
    'shop_sale'::text, 'shop_refund'::text]));

alter table public.organizer_ledger_entry drop constraint if exists organizer_ledger_entry_shop_check;
alter table public.organizer_ledger_entry add constraint organizer_ledger_entry_shop_check
  check (entry_type not in ('shop_sale', 'shop_refund')
         or (shop_order_id is not null and transaction_id is not null and event_id is null));

create unique index if not exists organizer_ledger_entry_shop_sale_once
  on public.organizer_ledger_entry (shop_order_id) where entry_type = 'shop_sale';
create unique index if not exists organizer_ledger_entry_shop_refund_once
  on public.organizer_ledger_entry (shop_order_id) where entry_type = 'shop_refund';
create index if not exists idx_organizer_ledger_entry_shop_order
  on public.organizer_ledger_entry (shop_order_id) where shop_order_id is not null;

-- Reports and moderation reach shops and products.
alter table public.report drop constraint if exists report_target_type_check;
alter table public.report add constraint report_target_type_check
  check (target_type = any (array['event'::text, 'place'::text, 'event_review'::text,
    'place_review'::text, 'user_review'::text, 'user'::text, 'organizer'::text,
    'highlight'::text, 'message'::text, 'conversation'::text, 'spotlight'::text,
    'story'::text, 'content_comment'::text, 'shop'::text, 'shop_product'::text]));

alter table public.moderation_action drop constraint if exists moderation_action_target_type_check;
alter table public.moderation_action add constraint moderation_action_target_type_check
  check (target_type = any (array['event'::text, 'place'::text, 'event_review'::text,
    'place_review'::text, 'user_review'::text, 'highlight'::text, 'user'::text,
    'message'::text, 'conversation'::text, 'spotlight'::text, 'story'::text,
    'content_comment'::text, 'shop'::text, 'shop_product'::text]));

do $patch$
declare
  v_def text := pg_get_functiondef(
    'public.apply_moderation_action(uuid, text, uuid, text, text, uuid, text)'::regprocedure);
  v_old text := 'when ''content_comment'' then ''public.content_comment''';
  v_new text := 'when ''content_comment'' then ''public.content_comment''
    when ''shop''            then ''public.shop''
    when ''shop_product''    then ''public.shop_product''';
begin
  if position('''public.shop_product''' in v_def) > 0 then
    return;
  end if;
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception 'migration check: apply_moderation_action anchor not found exactly once';
  end if;
  execute replace(v_def, v_old, v_new);
end;
$patch$;

-- ---------------------------------------------------------------------------
-- 7. When shop money is payable
-- ---------------------------------------------------------------------------

-- When an order's money may be paid out: 48 hours (the programme's
-- settle_hours, copied onto the order) after it was completed, unless the
-- buyer reported a problem staff have not resolved or the buyer's bank
-- opened a dispute that is not closed. A cancelled order nets
-- to nothing (its sale and refund), so it counts at once: a refund after the
-- money was paid out leaves the balance negative, netted against future
-- earnings, as for tickets.
create or replace function public._shop_order_settles_at(p_order uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when o.status = 'cancelled' then coalesce(o.cancelled_at, o.created_at)
    when o.status <> 'completed' then 'infinity'::timestamptz
    when o.problem_reported_at is not null and o.problem_resolved_at is null then 'infinity'::timestamptz
    when exists (select 1 from public.payment_dispute d
                 where d.transaction_id = o.transaction_id and d.resolved_at is null)
      then 'infinity'::timestamptz
    else coalesce(o.settles_at, 'infinity'::timestamptz)
  end
  from public.shop_order o
  where o.id = p_order;
$$;

create or replace function public.shop_order_settled(p_order uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public._shop_order_settles_at(p_order) <= now(), false);
$$;

-- One rule for every ledger row: shop money by its order, ticket money by
-- its event.
create or replace function public.ledger_entry_settled(p_event_id uuid, p_shop_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_shop_order_id is not null then public.shop_order_settled(p_shop_order_id)
    else coalesce(public.is_event_settled(p_event_id), false)
  end;
$$;

-- Each balance function, rewritten with the two shop entry types and the
-- one rule above (the bodies are otherwise those of 20261212100000,
-- 20261116120000 and 20260925100000/110000).

create or replace function public._payout_available(
  p_account  uuid,
  p_currency text,
  p_now      timestamptz default now()
)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  with per_event as (
    select le.event_id, sum(le.amount) as net
    from public.organizer_ledger_entry le
    where le.organizer_id = p_account
      and le.currency = upper(p_currency)
      and le.entry_type in ('earning', 'refund_adjustment', 'refund_hold', 'refund_release',
                            'promoter_commission', 'promoter_commission_reversal')
    group by le.event_id
  ),
  per_order as (
    select le.shop_order_id, sum(le.amount) as net
    from public.organizer_ledger_entry le
    where le.organizer_id = p_account
      and le.currency = upper(p_currency)
      and le.entry_type in ('shop_sale', 'shop_refund')
    group by le.shop_order_id
  )
  select coalesce((
           select sum(pe.net)
           from per_event pe
           join public.event e on e.id = pe.event_id
           where e.status <> 'canceled'
             and public._event_settles_at(e.id) <= p_now
         ), 0)
       + coalesce((
           select sum(po.net)
           from per_order po
           where public._shop_order_settles_at(po.shop_order_id) <= p_now
         ), 0)
       + coalesce((
           select sum(le.amount)
           from public.organizer_ledger_entry le
           where le.organizer_id = p_account
             and le.currency = upper(p_currency)
             and le.entry_type in ('payout_hold', 'payout_release')
         ), 0);
$$;

create or replace function public.get_organizer_finance_overview(p_account uuid default null)
returns table (currency text, pending_balance numeric, available_balance numeric, total_earnings numeric)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  with earning_rows as (
    select
      le.currency::text as cur,
      le.amount         as amt,
      public.ledger_entry_settled(le.event_id, le.shop_order_id) as settled
    from public.organizer_ledger_entry le
    where le.organizer_id = (select public.acting_account_for(p_account, array['money.view']))
      and le.entry_type in ('earning', 'refund_adjustment', 'refund_hold', 'refund_release',
                            'promoter_commission', 'promoter_commission_reversal',
                            'shop_sale', 'shop_refund')
  ),
  earning_totals as (
    select
      er.cur,
      coalesce(sum(er.amt) filter (where not er.settled), 0) as pending,
      coalesce(sum(er.amt) filter (where er.settled), 0)     as settled_net,
      coalesce(sum(er.amt), 0)                               as total
    from earning_rows er
    group by er.cur
  ),
  payout_totals as (
    select le.currency::text as cur, coalesce(sum(le.amount), 0) as net
    from public.organizer_ledger_entry le
    where le.organizer_id = (select public.acting_account_for(p_account, array['money.view']))
      and le.entry_type in ('payout_hold', 'payout_release')
    group by le.currency::text
  ),
  currencies as (
    select cur from earning_totals
    union
    select cur from payout_totals
  )
  select
    c.cur,
    coalesce(et.pending, 0)::numeric,
    (coalesce(et.settled_net, 0) + coalesce(pt.net, 0))::numeric,
    coalesce(et.total, 0)::numeric
  from currencies c
  left join earning_totals et on et.cur = c.cur
  left join payout_totals pt on pt.cur = c.cur;
end;
$$;

-- Shop lines: `event_title` carries the shop's name and `reference` the
-- order's code, so the finance screens word them without another read.
create or replace function public.get_organizer_ledger_transactions(
  p_cursor_created_at timestamptz,
  p_cursor_id uuid,
  p_limit integer,
  p_account uuid default null
)
returns table (entry_id uuid, line text, event_id uuid, event_title text, amount numeric,
               currency text, status text, reference text, created_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  with unified as (
    select le.id, 'ticket_sale'::text, le.event_id, e.title,
           le.gross_amount, le.currency::text, 'successful'::text,
           le.ticket_checkout_id::text, le.created_at
    from public.organizer_ledger_entry le
    left join public.event e on e.id = le.event_id
    where le.organizer_id = (select public.acting_account_for(p_account, array['money.view'])) and le.entry_type = 'earning'

    union all

    select le.id, 'platform_fee'::text, le.event_id, e.title,
           -1 * le.fee_amount, le.currency::text, 'completed'::text,
           le.ticket_checkout_id::text, le.created_at
    from public.organizer_ledger_entry le
    left join public.event e on e.id = le.event_id
    where le.organizer_id = (select public.acting_account_for(p_account, array['money.view'])) and le.entry_type = 'earning'
      and coalesce(le.fee_amount, 0) <> 0

    union all

    select le.id, 'refund'::text, le.event_id, e.title,
           le.amount, le.currency::text, 'processed'::text,
           le.transaction_id::text, le.created_at
    from public.organizer_ledger_entry le
    left join public.event e on e.id = le.event_id
    where le.organizer_id = (select public.acting_account_for(p_account, array['money.view'])) and le.entry_type = 'refund_adjustment'

    union all

    select le.id, 'refund'::text, le.event_id, e.title,
           le.amount, le.currency::text,
           case t.status when 'refunded' then 'processed' else 'processing' end,
           le.transaction_id::text, le.created_at
    from public.organizer_ledger_entry le
    left join public.event e on e.id = le.event_id
    join public.transaction t on t.id = le.transaction_id
    where le.organizer_id = (select public.acting_account_for(p_account, array['money.view'])) and le.entry_type = 'refund_hold'

    union all

    select le.id, 'refund_release'::text, le.event_id, e.title,
           le.amount, le.currency::text, 'completed'::text,
           le.transaction_id::text, le.created_at
    from public.organizer_ledger_entry le
    left join public.event e on e.id = le.event_id
    where le.organizer_id = (select public.acting_account_for(p_account, array['money.view'])) and le.entry_type = 'refund_release'

    union all

    select le.id, 'promoter_commission'::text, le.event_id, e.title,
           le.amount, le.currency::text,
           case when public.is_event_settled(le.event_id) then 'completed' else 'pending' end,
           le.ticket_checkout_id::text, le.created_at
    from public.organizer_ledger_entry le
    left join public.event e on e.id = le.event_id
    where le.organizer_id = (select public.acting_account_for(p_account, array['money.view'])) and le.entry_type = 'promoter_commission'

    union all

    select le.id, 'promoter_commission_reversal'::text, le.event_id, e.title,
           le.amount, le.currency::text, 'completed'::text,
           le.ticket_checkout_id::text, le.created_at
    from public.organizer_ledger_entry le
    left join public.event e on e.id = le.event_id
    where le.organizer_id = (select public.acting_account_for(p_account, array['money.view'])) and le.entry_type = 'promoter_commission_reversal'

    union all

    select le.id, 'shop_sale'::text, null::uuid, s.name,
           le.amount, le.currency::text,
           case when public.shop_order_settled(le.shop_order_id) then 'completed' else 'pending' end,
           o.code, le.created_at
    from public.organizer_ledger_entry le
    join public.shop_order o on o.id = le.shop_order_id
    join public.shop s on s.id = o.shop_id
    where le.organizer_id = (select public.acting_account_for(p_account, array['money.view'])) and le.entry_type = 'shop_sale'

    union all

    select le.id, 'shop_refund'::text, null::uuid, s.name,
           le.amount, le.currency::text,
           case o.refund_status when 'refunded' then 'processed' else 'processing' end,
           o.code, le.created_at
    from public.organizer_ledger_entry le
    join public.shop_order o on o.id = le.shop_order_id
    join public.shop s on s.id = o.shop_id
    where le.organizer_id = (select public.acting_account_for(p_account, array['money.view'])) and le.entry_type = 'shop_refund'

    union all

    select le.id, 'payout'::text, le.event_id, null::text,
           le.amount, le.currency::text, p.status,
           p.reference, le.created_at
    from public.organizer_ledger_entry le
    join public.payout p on p.id = le.payout_id
    where le.organizer_id = (select public.acting_account_for(p_account, array['money.view'])) and le.entry_type = 'payout_hold'

    union all

    select le.id, 'payout_release'::text, le.event_id, null::text,
           le.amount, le.currency::text, p.status,
           p.reference, le.created_at
    from public.organizer_ledger_entry le
    join public.payout p on p.id = le.payout_id
    where le.organizer_id = (select public.acting_account_for(p_account, array['money.view'])) and le.entry_type = 'payout_release'
  )
  select * from unified u
  where p_cursor_created_at is null
     or u.created_at < p_cursor_created_at
     or (u.created_at = p_cursor_created_at and u.id < p_cursor_id)
  order by u.created_at desc, u.id desc
  limit p_limit;
end;
$$;

-- Pending money per event, and (with event_id null, event_title the
-- shop's name) per shop.
create or replace function public.get_organizer_pending_earnings(p_account uuid default null)
returns table (event_id uuid, event_title text, currency text, amount numeric)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  select * from (
    select
      e.id,
      e.title,
      le.currency::text,
      sum(le.amount)
    from public.organizer_ledger_entry le
    join public.event e on e.id = le.event_id
    where le.organizer_id = (select public.acting_account_for(p_account, array['money.view']))
      and le.entry_type in ('earning', 'refund_adjustment', 'refund_hold', 'refund_release',
                            'promoter_commission', 'promoter_commission_reversal')
      and not public.is_event_settled(le.event_id)
    group by e.id, e.title, le.currency
    having sum(le.amount) <> 0

    union all

    select
      null::uuid,
      s.name,
      le.currency::text,
      sum(le.amount)
    from public.organizer_ledger_entry le
    join public.shop_order o on o.id = le.shop_order_id
    join public.shop s on s.id = o.shop_id
    where le.organizer_id = (select public.acting_account_for(p_account, array['money.view']))
      and le.entry_type in ('shop_sale', 'shop_refund')
      and not public.shop_order_settled(le.shop_order_id)
    group by s.id, s.name, le.currency
    having sum(le.amount) <> 0
  ) x
  order by 4 desc;
end;
$$;

create or replace function public.request_organizer_payout(
  p_payout_account_id uuid,
  p_amount numeric,
  p_currency text,
  p_account uuid default null
)
returns table (payout_id uuid, reference text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_organizer_id    uuid := public.acting_account_for(p_account, array['payout.request']);
  v_currency        text := upper(trim(p_currency));
  v_available       numeric;
  v_account_owner   uuid;
  v_account_status  text;
  v_account_currency text;
  v_status_id       smallint;
  v_payout_id       uuid;
  v_reference       text;
  v_account_added   timestamptz;
begin
  if v_organizer_id is null then
    raise exception 'Not authenticated';
  end if;

  select status_id into v_status_id
  from public.user_info where id = v_organizer_id;
  if v_status_id in (2, 3, 4) then
    raise exception 'Account restricted' using errcode = '42501';
  end if;
  -- Acting for a team: the member's own account must be in good standing too.
  if v_organizer_id <> auth.uid() then
    select status_id into v_status_id
    from public.user_info where id = auth.uid();
    if v_status_id in (2, 3, 4) then
      raise exception 'Account restricted' using errcode = '42501';
    end if;
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'Invalid payout amount';
  end if;
  -- An unknown code raises inside money_round (currency_minor_units).
  if public.money_round(p_amount, v_currency) <> p_amount then
    raise exception 'Invalid payout amount precision for %', v_currency;
  end if;

  select organizer_id, status, currency, created_at
    into v_account_owner, v_account_status, v_account_currency, v_account_added
  from public.payout_account
  where id = p_payout_account_id;

  if v_account_owner is null or v_account_owner <> v_organizer_id or v_account_status <> 'active' then
    raise exception 'Invalid payout account';
  end if;
  if upper(v_account_currency) <> v_currency then
    raise exception 'Invalid payout account currency';
  end if;
  -- A team's payout account takes payouts 48 hours after it was added (X6);
  -- every Owner was told when it was added.
  if exists (select 1 from public.team t where t.account_id = v_organizer_id)
     and v_account_added > now() - interval '48 hours' then
    raise exception 'Payout account too new' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_organizer_id::text || ':' || v_currency, 0));

  select
    coalesce(sum(le.amount) filter (
      where le.entry_type in ('earning', 'refund_adjustment', 'refund_hold', 'refund_release',
                              'promoter_commission', 'promoter_commission_reversal',
                              'shop_sale', 'shop_refund')
        and public.ledger_entry_settled(le.event_id, le.shop_order_id)
    ), 0)
    + coalesce(sum(le.amount) filter (where le.entry_type in ('payout_hold', 'payout_release')), 0)
  into v_available
  from public.organizer_ledger_entry le
  where le.organizer_id = v_organizer_id and le.currency = v_currency;

  if p_amount > v_available then
    raise exception 'Payout amount exceeds available balance';
  end if;

  v_reference := 'PYT-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));

  insert into public.payout (organizer_id, payout_account_id, amount, currency, reference, requested_by)
  values (v_organizer_id, p_payout_account_id, p_amount, v_currency, v_reference, auth.uid())
  returning id into v_payout_id;

  insert into public.organizer_ledger_entry (organizer_id, payout_id, entry_type, amount, currency)
  values (v_organizer_id, v_payout_id, 'payout_hold', -1 * p_amount, v_currency);

  return query select v_payout_id, v_reference;
end;
$$;

create or replace function public.admin_create_payout(
  p_organizer_id uuid,
  p_payout_account_id uuid,
  p_amount numeric,
  p_currency text
)
returns table (payout_id uuid, reference text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_currency        text := upper(trim(p_currency));
  v_available       numeric;
  v_account_owner   uuid;
  v_account_status  text;
  v_account_currency text;
  v_payout_id       uuid;
  v_reference       text;
begin
  if p_organizer_id is null then
    raise exception 'Organizer id is required';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Invalid payout amount';
  end if;
  if public.money_round(p_amount, v_currency) <> p_amount then
    raise exception 'Invalid payout amount precision for %', v_currency;
  end if;

  select organizer_id, status, currency
    into v_account_owner, v_account_status, v_account_currency
  from public.payout_account
  where id = p_payout_account_id;

  if v_account_owner is null or v_account_owner <> p_organizer_id or v_account_status <> 'active' then
    raise exception 'Invalid payout account';
  end if;
  if upper(v_account_currency) <> v_currency then
    raise exception 'Invalid payout account currency';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_organizer_id::text || ':' || v_currency, 0));

  select
    coalesce(sum(le.amount) filter (
      where le.entry_type in ('earning', 'refund_adjustment', 'refund_hold', 'refund_release',
                              'promoter_commission', 'promoter_commission_reversal',
                              'shop_sale', 'shop_refund')
        and public.ledger_entry_settled(le.event_id, le.shop_order_id)
    ), 0)
    + coalesce(sum(le.amount) filter (where le.entry_type in ('payout_hold', 'payout_release')), 0)
  into v_available
  from public.organizer_ledger_entry le
  where le.organizer_id = p_organizer_id and le.currency = v_currency;

  if p_amount > v_available then
    raise exception 'Payout amount exceeds available balance';
  end if;

  v_reference := 'PYT-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));

  insert into public.payout (organizer_id, payout_account_id, amount, currency, reference)
  values (p_organizer_id, p_payout_account_id, p_amount, v_currency, v_reference)
  returning id into v_payout_id;

  insert into public.organizer_ledger_entry (organizer_id, payout_id, entry_type, amount, currency)
  values (p_organizer_id, v_payout_id, 'payout_hold', -1 * p_amount, v_currency);

  return query select v_payout_id, v_reference;
end;
$$;

-- `booked` counts shop sales and refunds with the earnings they sit beside
-- (a shop refund is a booked reversal, like refund_adjustment).
create or replace function public.admin_organizer_balance(p_organizer_id uuid default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with earning_rows as (
    select
      le.currency::text as cur,
      le.amount as amt,
      le.entry_type,
      public.ledger_entry_settled(le.event_id, le.shop_order_id) as settled
    from public.organizer_ledger_entry le
    where le.entry_type in ('earning', 'refund_adjustment', 'refund_hold', 'refund_release',
                            'promoter_commission', 'promoter_commission_reversal',
                            'shop_sale', 'shop_refund')
      and (p_organizer_id is null or le.organizer_id = p_organizer_id)
  ),
  earning_totals as (
    select
      er.cur,
      coalesce(sum(er.amt) filter (where not er.settled), 0) as pending,
      coalesce(sum(er.amt) filter (where er.settled), 0)     as settled_net,
      coalesce(sum(er.amt), 0)                               as total,
      coalesce(sum(er.amt) filter (
        where er.entry_type in ('earning', 'refund_adjustment',
                                'promoter_commission', 'promoter_commission_reversal',
                                'shop_sale', 'shop_refund')), 0) as booked,
      coalesce(-sum(er.amt) filter (
        where er.entry_type in ('refund_hold', 'refund_release')), 0) as refunds_deducted
    from earning_rows er
    group by er.cur
  ),
  payout_ledger as (
    select le.currency::text as cur, coalesce(sum(le.amount), 0) as net
    from public.organizer_ledger_entry le
    where le.entry_type in ('payout_hold', 'payout_release')
      and (p_organizer_id is null or le.organizer_id = p_organizer_id)
    group by le.currency::text
  ),
  payouts as (
    select
      p.currency::text as cur,
      count(*) filter (where p.status = 'processing')                  as in_flight_count,
      coalesce(sum(p.amount) filter (where p.status = 'processing'), 0) as in_flight_amount
    from public.payout p
    where (p_organizer_id is null or p.organizer_id = p_organizer_id)
    group by p.currency::text
  ),
  currencies as (
    select cur from earning_totals
    union select cur from payout_ledger
    union select cur from payouts
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'currency', c.cur,
    'booked', public.money_round(coalesce(et.booked, 0), c.cur),
    'refundsDeducted', public.money_round(coalesce(et.refunds_deducted, 0), c.cur),
    'totalEarnings', public.money_round(coalesce(et.total, 0), c.cur),
    'pendingSettlement', public.money_round(coalesce(et.pending, 0), c.cur),
    'available', public.money_round(coalesce(et.settled_net, 0) + coalesce(pl.net, 0), c.cur),
    'paidOut', public.money_round(-coalesce(pl.net, 0), c.cur),
    'payoutsInFlight', coalesce(p.in_flight_count, 0),
    'payoutsInFlightAmount', public.money_round(coalesce(p.in_flight_amount, 0), c.cur)
  ) order by c.cur), '[]'::jsonb)
  from currencies c
  left join earning_totals et on et.cur = c.cur
  left join payout_ledger pl on pl.cur = c.cur
  left join payouts p on p.cur = c.cur;
$$;

-- ---------------------------------------------------------------------------
-- 8. Ordering
-- ---------------------------------------------------------------------------

create or replace function public._shop_order_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  v_code text;
  i int;
begin
  loop
    v_code := 'SHP-';
    for i in 1..8 loop
      v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.shop_order where code = v_code);
  end loop;
  return v_code;
end;
$$;

create or replace function public._shop_order_log(
  p_order uuid,
  p_kind text,
  p_actor uuid,
  p_actor_account uuid,
  p_detail jsonb default '{}'::jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.shop_order_event (order_id, kind, actor_id, actor_account_id, detail)
  values (p_order, p_kind, p_actor, p_actor_account, coalesce(p_detail, '{}'::jsonb));
$$;

-- Creates an unpaid order and holds its stock. Prices, the delivery fee and
-- the service fee are read and worked out here from the rows, never from the
-- caller; `p_fee_rate` is the market's service-fee rate the services resolved
-- (serviceFeeRateFor: the market's own fee, else platform_fee_config), the
-- same rate a ticket in that market pays (BT1).
--
-- p_items: [{ "productId": uuid, "optionId": uuid|null, "quantity": int }]
create or replace function public.shop_order_create(
  p_buyer       uuid,
  p_shop        uuid,
  p_items       jsonb,
  p_fulfilment  text,
  p_event       uuid,
  p_delivery    jsonb,
  p_buyer_note  text,
  p_fee_rate    numeric
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  cfg           public.shop_program_setting;
  s             public.shop;
  v_item        jsonb;
  v_product     public.shop_product;
  v_option      public.shop_product_option;
  v_qty         integer;
  v_unit        numeric;
  v_lines       jsonb := '[]'::jsonb;
  v_subtotal    numeric := 0;
  v_delivery    numeric := 0;
  v_base_minor  bigint;
  v_fee         numeric;
  v_total       numeric;
  v_order       uuid;
  v_code        text;
  v_event_pick  uuid;
  v_seen        text[] := '{}';
  v_key         text;
  v_line        jsonb;
  v_pending     integer;
begin
  select * into cfg from public.shop_program_setting where id = 1;
  if not cfg.selling_enabled then
    return jsonb_build_object('error', 'selling_off');
  end if;

  select * into s from public.shop where id = p_shop for share;
  if not found or s.status <> 'open' or s.moderation_state <> 'visible' then
    return jsonb_build_object('error', 'shop_closed');
  end if;
  if s.place_id is not null and not exists (
       select 1 from public.place pl
       where pl.id = s.place_id and pl.status = 'published'
         and coalesce(pl.moderation_state, 'visible') not in ('hidden', 'removed')
         and pl.temporary_status is distinct from 'permanently_closed') then
    return jsonb_build_object('error', 'shop_closed');
  end if;
  if s.account_id = p_buyer then
    return jsonb_build_object('error', 'own_shop');
  end if;
  if not exists (select 1 from public.user_info u where u.id = s.account_id and u.status_id = 1)
     or exists (select 1 from public.team t where t.account_id = s.account_id and t.status <> 'active') then
    return jsonb_build_object('error', 'shop_closed');
  end if;
  if s.country_code = any (public.hidden_listing_countries()) then
    return jsonb_build_object('error', 'market_closed');
  end if;

  if p_fulfilment not in ('pickup', 'delivery') then
    return jsonb_build_object('error', 'fulfilment');
  end if;
  if p_fulfilment = 'pickup' and not s.pickup_enabled then
    return jsonb_build_object('error', 'fulfilment');
  end if;
  if p_fulfilment = 'delivery' and (not s.delivery_enabled or not cfg.delivery_enabled) then
    return jsonb_build_object('error', 'fulfilment');
  end if;
  if p_fulfilment = 'delivery'
     and (nullif(btrim(p_delivery ->> 'address'), '') is null
          or nullif(btrim(p_delivery ->> 'phone'), '') is null) then
    return jsonb_build_object('error', 'delivery_details');
  end if;
  if p_fee_rate is null or p_fee_rate < 0 or p_fee_rate >= 1 then
    raise exception 'shop_order_create: fee rate' using errcode = 'check_violation';
  end if;

  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    return jsonb_build_object('error', 'empty');
  end if;
  if jsonb_array_length(p_items) > cfg.max_lines_per_order then
    return jsonb_build_object('error', 'too_many_lines');
  end if;

  -- At most three unpaid orders at a time per buyer: holding stock is free.
  select count(*) into v_pending
  from public.shop_order o
  where o.buyer_id = p_buyer and o.status = 'pending_payment' and o.expires_at > now()
    and o.shop_id <> p_shop;
  if v_pending >= 3 then
    return jsonb_build_object('error', 'too_many_pending');
  end if;

  -- An earlier unpaid order at this shop is replaced by this one (its stock
  -- goes back first, so the buyer can re-order what they held).
  perform public._shop_order_release_unpaid(o.id, 'expired')
  from public.shop_order o
  where o.buyer_id = p_buyer and o.shop_id = p_shop and o.status = 'pending_payment'
    and not exists (
      select 1 from public.payment_attempt a
      where a.shop_order_id = o.id and a.status = 'processing');

  -- Lock the products in one order (by id) so two buyers cannot deadlock.
  perform 1 from public.shop_product p
  where p.id in (select (x ->> 'productId')::uuid from jsonb_array_elements(p_items) x)
  order by p.id
  for update;
  perform 1 from public.shop_product_option o
  where o.id in (select (x ->> 'optionId')::uuid from jsonb_array_elements(p_items) x
                 where nullif(x ->> 'optionId', '') is not null)
  order by o.id
  for update;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item ->> 'quantity')::integer;
    if v_qty is null or v_qty < 1 or v_qty > 100 then
      return jsonb_build_object('error', 'quantity');
    end if;
    v_key := coalesce(v_item ->> 'productId', '') || ':' || coalesce(v_item ->> 'optionId', '');
    if v_key = any (v_seen) then
      return jsonb_build_object('error', 'duplicate_line');
    end if;
    v_seen := v_seen || v_key;

    select * into v_product from public.shop_product
    where id = (v_item ->> 'productId')::uuid and shop_id = s.id;
    if not found
       or v_product.status <> 'active'
       or v_product.review_state <> 'approved'
       or v_product.moderation_state <> 'visible'
       or not v_product.sell_online then
      return jsonb_build_object('error', 'unavailable', 'productId', v_item ->> 'productId');
    end if;
    if v_product.max_per_order is not null and v_qty > v_product.max_per_order then
      return jsonb_build_object('error', 'max_per_order', 'productId', v_product.id,
                                'max', v_product.max_per_order);
    end if;

    -- A product picked up at its event: the whole order is picked up there.
    if v_product.pickup_at_event then
      if p_fulfilment <> 'pickup' then
        return jsonb_build_object('error', 'event_pickup_only', 'productId', v_product.id);
      end if;
      if v_event_pick is not null and v_event_pick <> v_product.event_id then
        return jsonb_build_object('error', 'mixed_pickup');
      end if;
      v_event_pick := v_product.event_id;
    end if;

    v_option := null;
    if exists (select 1 from public.shop_product_option o
               where o.product_id = v_product.id and o.status = 'active') then
      if nullif(v_item ->> 'optionId', '') is null then
        return jsonb_build_object('error', 'choose_option', 'productId', v_product.id);
      end if;
      select * into v_option from public.shop_product_option
      where id = (v_item ->> 'optionId')::uuid and product_id = v_product.id and status = 'active';
      if not found then
        return jsonb_build_object('error', 'unavailable', 'productId', v_product.id);
      end if;
      if v_option.stock is not null and v_option.stock < v_qty then
        return jsonb_build_object('error', 'out_of_stock', 'productId', v_product.id,
                                  'left', v_option.stock);
      end if;
      v_unit := coalesce(v_option.price, v_product.price);
    else
      if nullif(v_item ->> 'optionId', '') is not null then
        return jsonb_build_object('error', 'unavailable', 'productId', v_product.id);
      end if;
      if v_product.stock is not null and v_product.stock < v_qty then
        return jsonb_build_object('error', 'out_of_stock', 'productId', v_product.id,
                                  'left', v_product.stock);
      end if;
      v_unit := v_product.price;
    end if;

    v_lines := v_lines || jsonb_build_object(
      'productId', v_product.id,
      'optionId', v_option.id,
      'name', v_product.name,
      'optionName', v_option.name,
      'photo', v_product.photos -> 0,
      'unit', v_unit,
      'quantity', v_qty,
      'lineTotal', public.money_round(v_unit * v_qty, s.currency)
    );
    v_subtotal := v_subtotal + public.money_round(v_unit * v_qty, s.currency);
  end loop;

  if p_event is not null and p_event is distinct from v_event_pick then
    -- Only a product's own event can be the pickup point.
    return jsonb_build_object('error', 'mixed_pickup');
  end if;
  if v_event_pick is not null
     and not exists (select 1 from public.event e
                     where e.id = v_event_pick and e.status <> 'canceled'
                       and e.postponed_at is null
                       and coalesce(e.ends_at, e.starts_at) > now()) then
    return jsonb_build_object('error', 'event_over');
  end if;

  if p_fulfilment = 'delivery' then
    v_delivery := s.delivery_fee;
  end if;

  v_base_minor := public.major_to_minor(v_subtotal + v_delivery, s.currency);
  v_fee := public.minor_to_major(round(v_base_minor * p_fee_rate), s.currency);
  v_total := v_subtotal + v_delivery + v_fee;
  if v_total <= 0 then
    return jsonb_build_object('error', 'empty');
  end if;

  -- The stock is taken now and given back if the order is never paid.
  for v_line in select * from jsonb_array_elements(v_lines) loop
    if v_line ->> 'optionId' is not null then
      update public.shop_product_option
      set stock = stock - (v_line ->> 'quantity')::integer
      where id = (v_line ->> 'optionId')::uuid and stock is not null;
    else
      update public.shop_product
      set stock = stock - (v_line ->> 'quantity')::integer
      where id = (v_line ->> 'productId')::uuid and stock is not null;
    end if;
  end loop;

  v_code := public._shop_order_code();
  insert into public.shop_order (
    code, shop_id, seller_account_id, buyer_id, status, fulfilment, event_id,
    delivery_address, delivery_phone, delivery_note, buyer_note,
    country_code, currency, subtotal, delivery_fee, service_fee, fee_rate, total,
    pickup_code, expires_at
  ) values (
    v_code, s.id, s.account_id, p_buyer, 'pending_payment', p_fulfilment, v_event_pick,
    case when p_fulfilment = 'delivery' then left(btrim(p_delivery ->> 'address'), 300) end,
    case when p_fulfilment = 'delivery' then left(btrim(p_delivery ->> 'phone'), 40) end,
    case when p_fulfilment = 'delivery' then left(nullif(btrim(p_delivery ->> 'note'), ''), 500) end,
    left(nullif(btrim(p_buyer_note), ''), 500),
    s.country_code, s.currency, v_subtotal, v_delivery, v_fee, p_fee_rate, v_total,
    -- The pickup code proves who collects: drawn from the CSPRNG, not random().
    lpad(((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint
           % 1000000))::text, 6, '0'),
    now() + make_interval(mins => cfg.hold_minutes)
  )
  returning id into v_order;

  insert into public.shop_order_item (
    order_id, product_id, option_id, name, option_name, photo, unit_price, quantity, line_total
  )
  select v_order, (l ->> 'productId')::uuid, (l ->> 'optionId')::uuid, l ->> 'name',
         l ->> 'optionName', l -> 'photo', (l ->> 'unit')::numeric,
         (l ->> 'quantity')::integer, (l ->> 'lineTotal')::numeric
  from jsonb_array_elements(v_lines) l;

  perform public._shop_order_log(v_order, 'created', p_buyer, p_buyer,
    jsonb_build_object('total', v_total, 'currency', s.currency));

  return jsonb_build_object(
    'orderId', v_order, 'code', v_code, 'currency', s.currency,
    'subtotal', v_subtotal, 'deliveryFee', v_delivery, 'serviceFee', v_fee,
    'total', v_total, 'countryCode', s.country_code
  );
end;
$$;

-- Gives an unpaid order's stock back and closes it ('expired' by the
-- sweep or a re-order, 'cancelled' when the buyer leaves it).
create or replace function public._shop_order_release_unpaid(p_order uuid, p_status text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.shop_order;
begin
  select * into o from public.shop_order where id = p_order for update;
  if not found or o.status <> 'pending_payment' then
    return false;
  end if;
  perform public._shop_order_restock(o.id);
  update public.shop_order
  set status = p_status,
      expired_at = case when p_status = 'expired' then now() end,
      cancelled_at = case when p_status = 'cancelled' then now() end,
      cancelled_by = case when p_status = 'cancelled' then 'buyer' end,
      cancel_reason = case when p_status = 'cancelled' then 'unpaid' end
  where id = o.id;
  perform public._shop_order_log(o.id, case when p_status = 'expired' then 'expired' else 'cancelled' end,
                                 null, null, '{}'::jsonb);
  -- An open charge for it is retired; a payment that lands anyway is
  -- refunded as an orphan capture.
  update public.payment_attempt
  set status = 'cancelled', updated_at = now(), failure_reason = 'Order closed before it was paid'
  where shop_order_id = o.id and status in ('initiated', 'pending');
  return true;
end;
$$;

-- The order's items go back on the shelf.
create or replace function public._shop_order_restock(p_order uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.shop_product_option opt
  set stock = opt.stock + i.quantity
  from public.shop_order_item i
  where i.order_id = p_order and i.option_id = opt.id and opt.stock is not null;

  update public.shop_product p
  set stock = p.stock + i.quantity
  from public.shop_order_item i
  where i.order_id = p_order and i.option_id is null and i.product_id = p.id and p.stock is not null;
end;
$$;

-- Unpaid orders past their hold go back (BT5). An order whose charge is
-- being confirmed waits; one with a charge still awaiting the buyer's
-- approval (mobile money) gets 30 more minutes.
create or replace function public.shop_order_expire_due()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_count integer := 0;
begin
  for r in
    select o.id
    from public.shop_order o
    where o.status = 'pending_payment'
      and o.expires_at < now()
      and not exists (select 1 from public.payment_attempt a
                      where a.shop_order_id = o.id and a.status = 'processing')
      and not (o.expires_at > now() - interval '30 minutes'
               and exists (select 1 from public.payment_attempt a
                           where a.shop_order_id = o.id and a.status in ('initiated', 'pending')))
    order by o.expires_at
    limit 500
  loop
    if public._shop_order_release_unpaid(r.id, 'expired') then
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end;
$$;

-- The buyer's payment, verified by the services with the provider
-- (finalizePayment). Everything the money changes happens here, together:
-- the transaction, the platform fee, the seller's sale, the order. Money
-- for an order that closed meanwhile ('closed') or for another amount
-- ('mismatch') is refunded by the caller as an orphan capture.
create or replace function public.shop_order_record_payment(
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
  a           public.payment_attempt;
  o           public.shop_order;
  s           public.shop;
  cfg         public.shop_program_setting;
  v_txn       uuid;
  v_name      text;
  v_fee_cost  numeric;
  v_sale      numeric;
  v_accepted  boolean := false;
begin
  select * into a from public.payment_attempt where id = p_attempt_id for update;
  if not found or a.shop_order_id is null then
    raise exception 'shop_order_record_payment: not a shop payment' using errcode = 'no_data_found';
  end if;

  select * into o from public.shop_order where id = a.shop_order_id for update;

  if o.transaction_id is not null then
    return jsonb_build_object('outcome', 'already', 'orderId', o.id, 'status', o.status,
                              'transactionId', o.transaction_id);
  end if;

  if a.status <> 'processing' then
    raise exception 'shop_order_record_payment: attempt is %', a.status
      using errcode = 'check_violation';
  end if;

  select * into s from public.shop where id = o.shop_id;

  -- An order whose shop closed while it waited for payment is not taken:
  -- the money goes back (the sweep releases the order).
  if o.status <> 'pending_payment' or s.status = 'closed' then
    return jsonb_build_object('outcome', 'closed', 'orderId', o.id, 'status', o.status);
  end if;

  if upper(a.currency) <> o.currency
     or p_amount_minor <> public.major_to_minor(o.total, o.currency)
     or public.major_to_minor(a.amount, a.currency) <> p_amount_minor then
    return jsonb_build_object('outcome', 'mismatch', 'orderId', o.id, 'status', o.status);
  end if;

  select * into cfg from public.shop_program_setting where id = 1;
  select coalesce(nullif(btrim(u.full_name), ''), u.username::text) into v_name
  from public.user_info u where u.id = o.buyer_id;

  v_fee_cost := case when p_provider_fee_minor is null then null
                     else public.minor_to_major(p_provider_fee_minor, o.currency) end;

  select id into v_txn from public.transaction
  where provider = a.provider and provider_reference = a.provider_reference;
  if v_txn is null then
    insert into public.transaction (
      user_id, full_name, email, reason, amount, credit_amount, currency, status,
      payment_method, payment_gateway_response, provider, provider_reference,
      provider_transaction_id, settlement_currency, settlement_amount, provider_fee,
      tax_amount, country_code, metadata
    ) values (
      o.buyer_id, coalesce(v_name, p_payer_email, ''), coalesce(p_payer_email, ''),
      'Shop_Purchase', o.total, 0, o.currency, 'successful',
      coalesce(a.metadata ->> 'method', a.provider), p_gateway_response, a.provider,
      a.provider_reference, p_provider_transaction_id,
      upper(coalesce(p_settlement_currency, o.currency)),
      case when upper(coalesce(p_settlement_currency, o.currency)) = o.currency then o.total end,
      v_fee_cost, 0, o.country_code,
      jsonb_build_object('shop_order_id', o.id, 'shop_order_code', o.code)
    )
    returning id into v_txn;
  end if;

  v_sale := o.subtotal + o.delivery_fee;

  insert into public.platform_fee_entry (
    transaction_id, event_id, shop_order_id, entry_type, ticket_revenue, service_fee,
    total_customer_payment, processing_cost, net_revenue, fee_rate, currency, credit_applied
  ) values (
    v_txn, null, o.id, 'fee', v_sale, o.service_fee, o.total, v_fee_cost,
    o.service_fee - coalesce(v_fee_cost, 0), o.fee_rate, o.currency, 0
  )
  on conflict (transaction_id) where entry_type = 'fee' do nothing;

  insert into public.organizer_ledger_entry (
    organizer_id, shop_order_id, transaction_id, entry_type, amount, gross_amount, fee_amount, currency
  ) values (
    o.seller_account_id, o.id, v_txn, 'shop_sale', v_sale, v_sale, 0, o.currency
  )
  on conflict (shop_order_id) where entry_type = 'shop_sale' do nothing;

  v_accepted := s.auto_accept and s.status = 'open';

  update public.shop_order
  set status = case when v_accepted then 'accepted' else 'paid' end,
      paid_at = now(),
      accept_by = now() + make_interval(hours => cfg.accept_within_hours),
      accepted_at = case when v_accepted then now() end,
      transaction_id = v_txn,
      buyer_name = v_name
  where id = o.id;

  update public.shop_product p
  set sold_count = p.sold_count + x.qty
  from (select i.product_id, sum(i.quantity) as qty
        from public.shop_order_item i
        where i.order_id = o.id and i.product_id is not null
        group by i.product_id) x
  where p.id = x.product_id;

  update public.payment_attempt
  set status = 'succeeded', paid_at = now(), verified_at = now(), updated_at = now(),
      transaction_id = v_txn
  where id = a.id;

  perform public._shop_order_log(o.id, 'paid', o.buyer_id, o.buyer_id,
    jsonb_build_object('transactionId', v_txn, 'provider', a.provider));
  if v_accepted then
    perform public._shop_order_log(o.id, 'accepted', null, o.seller_account_id,
      jsonb_build_object('automatic', true));
  end if;

  return jsonb_build_object('outcome', 'recorded', 'orderId', o.id,
                            'status', case when v_accepted then 'accepted' else 'paid' end,
                            'transactionId', v_txn, 'autoAccepted', v_accepted);
end;
$$;

-- Refunds a paid order in full, inside the caller's transaction: the stock
-- goes back, the seller's sale is reversed (shop_refund), the service fee
-- with it (fee_refund_adjustment), the payment waits for the provider
-- (refund_pending), and the refund is planned on the order for the services
-- to ask the provider (shopRefunds.ts). Returns whether a refund was planned.
create or replace function public._shop_order_plan_refund(
  p_order uuid,
  p_actor uuid,
  p_actor_account uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  o       public.shop_order;
  v_sale  numeric;
begin
  select * into o from public.shop_order where id = p_order for update;
  if o.transaction_id is null or o.refund_status <> 'none' then
    return false;
  end if;

  select le.amount into v_sale
  from public.organizer_ledger_entry le
  where le.shop_order_id = o.id and le.entry_type = 'shop_sale';

  if v_sale is not null then
    insert into public.organizer_ledger_entry (
      organizer_id, shop_order_id, transaction_id, entry_type, amount, gross_amount, fee_amount, currency
    ) values (
      o.seller_account_id, o.id, o.transaction_id, 'shop_refund', -1 * v_sale, -1 * v_sale, 0, o.currency
    )
    on conflict (shop_order_id) where entry_type = 'shop_refund' do nothing;
  end if;

  insert into public.platform_fee_entry (
    transaction_id, event_id, shop_order_id, entry_type, ticket_revenue, service_fee,
    total_customer_payment, processing_cost, net_revenue, fee_rate, currency, credit_applied
  ) values (
    o.transaction_id, null, o.id, 'fee_refund_adjustment',
    -1 * (o.subtotal + o.delivery_fee), -1 * o.service_fee, -1 * o.total, 0,
    -1 * o.service_fee, o.fee_rate, o.currency, 0
  )
  on conflict (transaction_id) where entry_type = 'fee_refund_adjustment' and refund_id is null
    do nothing;

  update public.transaction
  set status = 'refund_pending', refund_requested_at = coalesce(refund_requested_at, now()),
      updated_at = now()
  where id = o.transaction_id and status = 'successful';

  update public.shop_order
  set refund_status = 'planned', refund_minor = public.major_to_minor(o.total, o.currency)
  where id = o.id;

  perform public._shop_order_log(o.id, 'refund_planned', p_actor, p_actor_account,
    jsonb_build_object('amountMinor', public.major_to_minor(o.total, o.currency)));
  return true;
end;
$$;

-- The order's one state machine (spec §3.1). The services check who may
-- act (the seller's team capability orders.fulfil, the buyer, staff,
-- the job) before calling; this checks what may happen.
--
--   accept            seller  paid → accepted
--   ready             seller  paid | accepted → ready              (pickup)
--   out_for_delivery  seller  paid | accepted → out_for_delivery   (delivery)
--   complete          seller  paid | accepted | ready → completed  (pickup, with the buyer's code)
--                             out_for_delivery | accepted → completed (delivery: "Delivered")
--   decline           seller  paid → cancelled, refunded
--   cancel_seller     seller  accepted | ready | out_for_delivery → cancelled, refunded
--                             ('not_collected' only 7 days after ready, BT13)
--   cancel_buyer      buyer   pending_payment → cancelled; paid → cancelled, refunded
--   auto_cancel       job     paid past accept_by → cancelled, refunded (BT9)
--   staff_cancel      staff   any paid state, or completed → cancelled, refunded
--   report_problem    buyer   out_for_delivery | ready | completed (before it settles)
--   resolve_problem   staff   an open problem: dismissed (refunds go through staff_cancel)
create or replace function public.shop_order_transition(
  p_order          uuid,
  p_action         text,
  p_actor          uuid,
  p_actor_account  uuid,
  p_reason         text default null,
  p_note           text default null,
  p_pickup_code    text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  o         public.shop_order;
  cfg       public.shop_program_setting;
  v_next    text;
  v_kind    text;
  v_refund  boolean := false;
  v_by      text;
  v_reason  text := nullif(btrim(p_reason), '');
  v_note    text := left(nullif(btrim(p_note), ''), 500);
begin
  select * into o from public.shop_order where id = p_order for update;
  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;
  select * into cfg from public.shop_program_setting where id = 1;

  case p_action
    when 'accept' then
      if o.status <> 'paid' then return jsonb_build_object('error', 'state', 'status', o.status); end if;
      v_next := 'accepted'; v_kind := 'accepted';
    when 'ready' then
      if o.fulfilment <> 'pickup' or o.status not in ('paid', 'accepted') then
        return jsonb_build_object('error', 'state', 'status', o.status);
      end if;
      v_next := 'ready'; v_kind := 'ready';
    when 'out_for_delivery' then
      if o.fulfilment <> 'delivery' or o.status not in ('paid', 'accepted') then
        return jsonb_build_object('error', 'state', 'status', o.status);
      end if;
      v_next := 'out_for_delivery'; v_kind := 'out_for_delivery';
    when 'complete' then
      if o.fulfilment = 'pickup' then
        if o.status not in ('paid', 'accepted', 'ready') then
          return jsonb_build_object('error', 'state', 'status', o.status);
        end if;
        if p_pickup_code is null or btrim(p_pickup_code) <> o.pickup_code then
          return jsonb_build_object('error', 'pickup_code');
        end if;
      elsif o.status not in ('accepted', 'out_for_delivery') then
        return jsonb_build_object('error', 'state', 'status', o.status);
      end if;
      v_next := 'completed'; v_kind := 'completed';
    when 'decline' then
      if o.status <> 'paid' then return jsonb_build_object('error', 'state', 'status', o.status); end if;
      v_next := 'cancelled'; v_kind := 'declined'; v_by := 'seller';
      v_reason := coalesce(v_reason, 'cannot_fulfil');
    when 'cancel_seller' then
      if o.status not in ('accepted', 'ready', 'out_for_delivery') then
        return jsonb_build_object('error', 'state', 'status', o.status);
      end if;
      if v_reason is null then return jsonb_build_object('error', 'reason'); end if;
      if v_reason = 'not_collected'
         and (o.status <> 'ready'
              or o.ready_at > now() - make_interval(days => cfg.uncollected_cancel_days)) then
        return jsonb_build_object('error', 'too_soon',
          'after', o.ready_at + make_interval(days => cfg.uncollected_cancel_days));
      end if;
      v_next := 'cancelled'; v_kind := 'cancelled'; v_by := 'seller';
    when 'cancel_buyer' then
      if o.status = 'pending_payment' then
        perform public._shop_order_release_unpaid(o.id, 'cancelled');
        return jsonb_build_object('status', 'cancelled', 'refundPlanned', false, 'previous', 'pending_payment');
      end if;
      if o.status <> 'paid' then return jsonb_build_object('error', 'state', 'status', o.status); end if;
      v_next := 'cancelled'; v_kind := 'cancelled'; v_by := 'buyer';
      v_reason := 'buyer_changed_mind';
    when 'auto_cancel' then
      if o.status <> 'paid' or o.accept_by is null or o.accept_by > now() then
        return jsonb_build_object('error', 'state', 'status', o.status);
      end if;
      v_next := 'cancelled'; v_kind := 'cancelled'; v_by := 'system';
      v_reason := 'not_accepted';
    when 'staff_cancel' then
      if o.status not in ('paid', 'accepted', 'ready', 'out_for_delivery', 'completed') then
        return jsonb_build_object('error', 'state', 'status', o.status);
      end if;
      v_next := 'cancelled'; v_kind := 'cancelled'; v_by := 'staff';
      v_reason := coalesce(v_reason, 'staff');
    when 'report_problem' then
      if o.problem_reported_at is not null then
        return jsonb_build_object('error', 'already_reported');
      end if;
      if not (o.status in ('ready', 'out_for_delivery')
              or (o.status = 'completed' and o.settles_at > now())) then
        return jsonb_build_object('error', 'state', 'status', o.status);
      end if;
      if v_note is null then return jsonb_build_object('error', 'reason'); end if;
      update public.shop_order
      set problem_reported_at = now(), problem_note = left(btrim(p_note), 1000)
      where id = o.id;
      perform public._shop_order_log(o.id, 'problem_reported', p_actor, p_actor_account,
        jsonb_build_object('note', v_note));
      return jsonb_build_object('status', o.status, 'refundPlanned', false, 'previous', o.status,
                                'problemReported', true);
    when 'resolve_problem' then
      if o.problem_reported_at is null or o.problem_resolved_at is not null then
        return jsonb_build_object('error', 'state', 'status', o.status);
      end if;
      update public.shop_order
      set problem_resolved_at = now(), problem_resolution = 'dismissed'
      where id = o.id;
      perform public._shop_order_log(o.id, 'problem_resolved', p_actor, p_actor_account,
        jsonb_build_object('resolution', 'dismissed', 'note', v_note));
      return jsonb_build_object('status', o.status, 'refundPlanned', false, 'previous', o.status,
                                'problemResolved', true);
    else
      return jsonb_build_object('error', 'action');
  end case;

  if v_reason is not null and v_reason not in (
       'buyer_changed_mind', 'out_of_stock', 'cannot_fulfil', 'not_collected', 'not_accepted',
       'shop_closed', 'problem_refund', 'staff', 'unpaid', 'other') then
    return jsonb_build_object('error', 'reason');
  end if;

  update public.shop_order
  set status = v_next,
      accepted_at = case when v_next = 'accepted' then now() else accepted_at end,
      ready_at = case when v_next = 'ready' then now() else ready_at end,
      out_for_delivery_at = case when v_next = 'out_for_delivery' then now() else out_for_delivery_at end,
      completed_at = case when v_next = 'completed' then now() else completed_at end,
      settles_at = case when v_next = 'completed' then now() + make_interval(hours => cfg.settle_hours)
                        else settles_at end,
      cancelled_at = case when v_next = 'cancelled' then now() else cancelled_at end,
      cancelled_by = case when v_next = 'cancelled' then v_by else cancelled_by end,
      cancel_reason = case when v_next = 'cancelled' then v_reason else cancel_reason end,
      cancel_note = case when v_next = 'cancelled' then v_note else cancel_note end,
      problem_resolved_at = case when v_next = 'cancelled' and problem_reported_at is not null
                                      and problem_resolved_at is null then now()
                                 else problem_resolved_at end,
      problem_resolution = case when v_next = 'cancelled' and problem_reported_at is not null
                                     and problem_resolved_at is null then 'refunded'
                                else problem_resolution end
  where id = o.id;

  perform public._shop_order_log(o.id, v_kind, p_actor, p_actor_account,
    jsonb_strip_nulls(jsonb_build_object('reason', v_reason, 'note', v_note, 'by', v_by)));

  if v_next = 'cancelled' then
    perform public._shop_order_restock(o.id);
    update public.shop_product p
    set sold_count = greatest(p.sold_count - x.qty, 0)
    from (select i.product_id, sum(i.quantity) as qty
          from public.shop_order_item i
          where i.order_id = o.id and i.product_id is not null
          group by i.product_id) x
    where p.id = x.product_id;
    v_refund := public._shop_order_plan_refund(o.id, p_actor, p_actor_account);
  end if;

  return jsonb_build_object('status', v_next, 'refundPlanned', v_refund, 'previous', o.status);
end;
$$;

-- The provider's answer to a shop refund (webhook) — or the services'
-- record that it was asked ('requested'). Returns whether the payment was
-- a shop order's, and what changed.
create or replace function public.shop_order_refund_outcome(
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
  o public.shop_order;
begin
  select * into o from public.shop_order where transaction_id = p_transaction_id for update;
  if not found then
    return jsonb_build_object('matched', false);
  end if;

  if p_outcome = 'processed' then
    if o.refund_status = 'refunded' then
      return jsonb_build_object('matched', true, 'changed', false, 'orderId', o.id, 'refundStatus', o.refund_status);
    end if;
    if o.refund_status = 'none' then
      -- A refund Abonten never asked for (the provider's dashboard): the
      -- caller reports it; nothing moves here.
      return jsonb_build_object('matched', true, 'changed', false, 'orderId', o.id,
                                'refundStatus', o.refund_status, 'external', true);
    end if;
    update public.shop_order
    set refund_status = 'refunded', refunded_at = now(), refund_failure = null
    where id = o.id;
    update public.transaction set status = 'refunded', updated_at = now()
    where id = o.transaction_id and status in ('refund_pending', 'successful');
    update public.payment_attempt set status = 'refunded', updated_at = now()
    where transaction_id = o.transaction_id and status = 'succeeded';
    perform public._shop_order_log(o.id, 'refunded', null, null, '{}'::jsonb);
    return jsonb_build_object('matched', true, 'changed', true, 'orderId', o.id, 'refundStatus', 'refunded');
  elsif p_outcome = 'failed' then
    if o.refund_status not in ('requesting', 'requested') then
      return jsonb_build_object('matched', true, 'changed', false, 'orderId', o.id, 'refundStatus', o.refund_status);
    end if;
    update public.shop_order
    set refund_status = 'failed', refund_failure = left(coalesce(p_detail, 'The provider refused the refund'), 500)
    where id = o.id;
    perform public._shop_order_log(o.id, 'refund_failed', null, null,
      jsonb_build_object('detail', left(p_detail, 500)));
    return jsonb_build_object('matched', true, 'changed', true, 'orderId', o.id, 'refundStatus', 'failed');
  else
    raise exception 'shop_order_refund_outcome: outcome %', p_outcome using errcode = 'check_violation';
  end if;
end;
$$;

-- Staff, after checking the provider's dashboard: ask again ('retry', the
-- provider did not refund it) or record a refund made by hand ('done').
create or replace function public.shop_order_admin_refund(
  p_order  uuid,
  p_action text,
  p_actor  uuid,
  p_note   text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.shop_order;
begin
  select * into o from public.shop_order where id = p_order for update;
  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;
  if o.refund_status not in ('failed', 'requesting') then
    return jsonb_build_object('error', 'state', 'refundStatus', o.refund_status);
  end if;
  if p_action = 'retry' then
    update public.shop_order
    set refund_status = 'planned', refund_claimed_at = null
    where id = o.id;
    perform public._shop_order_log(o.id, 'refund_retry', p_actor, null,
      jsonb_strip_nulls(jsonb_build_object('note', left(p_note, 500))));
    return jsonb_build_object('refundStatus', 'planned');
  elsif p_action = 'done' then
    update public.shop_order
    set refund_status = 'refunded', refunded_at = now(), refund_failure = null
    where id = o.id;
    update public.transaction set status = 'refunded', updated_at = now()
    where id = o.transaction_id and status in ('refund_pending', 'successful');
    update public.payment_attempt set status = 'refunded', updated_at = now()
    where transaction_id = o.transaction_id and status = 'succeeded';
    perform public._shop_order_log(o.id, 'refund_done_by_hand', p_actor, null,
      jsonb_strip_nulls(jsonb_build_object('note', left(p_note, 500))));
    return jsonb_build_object('refundStatus', 'refunded');
  end if;
  return jsonb_build_object('error', 'action');
end;
$$;

-- Staff approve or reject a product waiting for its first check (BT3). The
-- first approval makes the shop trusted: its later products show at once.
create or replace function public.shop_product_review(
  p_product uuid,
  p_decision text,
  p_actor uuid,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.shop_product;
begin
  select * into p from public.shop_product where id = p_product for update;
  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;
  if p_decision not in ('approved', 'rejected') then
    return jsonb_build_object('error', 'decision');
  end if;
  if p_decision = 'rejected' and nullif(btrim(p_reason), '') is null then
    return jsonb_build_object('error', 'reason');
  end if;
  update public.shop_product
  set review_state = p_decision,
      review_reason = case when p_decision = 'rejected' then left(btrim(p_reason), 500) end,
      reviewed_at = now(),
      reviewed_by = p_actor
  where id = p.id;
  if p_decision = 'approved' then
    update public.shop set trusted_at = now() where id = p.shop_id and trusted_at is null;
  end if;
  return jsonb_build_object('reviewState', p_decision, 'shopId', p.shop_id,
                            'previous', p.review_state);
end;
$$;

-- ---------------------------------------------------------------------------
-- 9. What buyers see
-- ---------------------------------------------------------------------------

-- The one rule for which products are listed, for every list (Explore,
-- a shop's page, an event's Extras, search): an active, approved, visible
-- product of an open, visible shop whose seller is an active account (a
-- team: an active team) in a market that is live. Each list picks its page
-- first, keyset by (distance in whole km when the reader gave a position,
-- then newest), and only then builds the rows.
create or replace function public.shop_products_list(
  p_shop        uuid default null,
  p_event       uuid default null,
  p_category    text default null,
  p_query       text default null,
  p_lat         double precision default null,
  p_lng         double precision default null,
  p_country     text default null,
  p_cursor_km   integer default null,
  p_cursor_at   timestamptz default null,
  p_cursor_id   uuid default null,
  p_limit       integer default 24,
  p_include_menu boolean default true,
  p_product     uuid default null
)
returns table (
  product_id uuid, shop_id uuid, shop_name text, shop_slug text, place_id uuid,
  account_id uuid, name text, description text, category text, price numeric,
  currency text, photos jsonb, sell_online boolean, in_stock boolean,
  has_options boolean, min_price numeric, max_per_order integer, event_id uuid,
  pickup_at_event boolean, sold_count integer, distance_km integer,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  with params as (
    select
      case when p_lat is not null and p_lng is not null
           then extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography
      end as here,
      nullif(public._search_fold(coalesce(p_query, '')), '') as q,
      public.hidden_listing_countries() as hidden
  ),
  candidates as (
    select pr.id, pr.created_at,
           case when prm.here is not null and s.location is not null
                then floor(extensions.st_distance(s.location, prm.here) / 1000)::integer
           end as km
    from public.shop_product pr
    join public.shop s on s.id = pr.shop_id
    join public.user_info u on u.id = s.account_id
    cross join params prm
    where pr.status = 'active'
      and pr.review_state = 'approved'
      and pr.moderation_state = 'visible'
      and (p_include_menu or pr.sell_online)
      -- A paused shop still shows its own page and products (not taking
      -- orders); every other list leaves it out.
      and (s.status = 'open'
           or (s.status = 'paused' and (p_shop is not null or p_product is not null)))
      and s.moderation_state = 'visible'
      -- A place's shop shows only while the place itself is listed.
      and (s.place_id is null or exists (
            select 1 from public.place pl
            where pl.id = s.place_id and pl.status = 'published'
              and coalesce(pl.moderation_state, 'visible') not in ('hidden', 'removed')
              and pl.temporary_status is distinct from 'permanently_closed'))
      and u.status_id = 1
      and not exists (select 1 from public.team t where t.account_id = s.account_id and t.status <> 'active')
      and not (s.country_code = any (prm.hidden))
      and (p_country is null or s.country_code = upper(p_country))
      and (p_shop is null or pr.shop_id = p_shop)
      and (p_product is null or pr.id = p_product)
      and (p_event is null or pr.event_id = p_event)
      and (p_category is null or pr.category = p_category)
      and (prm.q is null
           or pr.search_name like '%' || prm.q || '%'
           or s.search_name like '%' || prm.q || '%'
           or pr.search_tsv @@ plainto_tsquery('simple'::regconfig, prm.q))
  ),
  page as (
    select c.*
    from candidates c
    where p_cursor_id is null
       or (coalesce(c.km, 2147483647), -extract(epoch from c.created_at), c.id)
          > (coalesce(p_cursor_km, 2147483647), -extract(epoch from p_cursor_at), p_cursor_id)
    order by coalesce(c.km, 2147483647), c.created_at desc, c.id
    limit least(greatest(coalesce(p_limit, 24), 1), 100)
  )
  select pr.id, s.id, s.name, s.slug, s.place_id, s.account_id, pr.name, pr.description,
         pr.category, pr.price, pr.currency::text, pr.photos, pr.sell_online,
         case
           when opts.n > 0 then opts.in_stock
           else pr.stock is null or pr.stock > 0
         end,
         coalesce(opts.n, 0) > 0,
         coalesce(opts.min_price, pr.price),
         pr.max_per_order, pr.event_id, pr.pickup_at_event, pr.sold_count, pg.km, pr.created_at
  from page pg
  join public.shop_product pr on pr.id = pg.id
  join public.shop s on s.id = pr.shop_id
  left join lateral (
    select count(*) as n,
           bool_or(o.stock is null or o.stock > 0) as in_stock,
           min(coalesce(o.price, pr.price)) as min_price
    from public.shop_product_option o
    where o.product_id = pr.id and o.status = 'active'
  ) opts on true
  order by coalesce(pg.km, 2147483647), pg.created_at desc, pg.id;
$$;

-- ---------------------------------------------------------------------------
-- 10. The shop job
-- ---------------------------------------------------------------------------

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
                  or (o.refund_status = 'requesting' and o.refund_claimed_at < now() - interval '15 minutes'));
$$;

-- Posts to /api/maintenance/shop while there is work (the same address
-- and token as the payment-reconcile job).
create or replace function public.run_shop_dispatch()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cfg public.payment_reconcile_config;
  v_url text;
begin
  select * into v_cfg from public.payment_reconcile_config where id = true;
  if v_cfg.dispatch_url is null or v_cfg.token is null then
    return;
  end if;
  if not public.shop_work_due() then
    return;
  end if;
  v_url := regexp_replace(v_cfg.dispatch_url, '/api/maintenance/payment-reconcile$',
                          '/api/maintenance/shop');
  if v_url = v_cfg.dispatch_url then
    return;
  end if;
  perform net.http_post(
    url                  := v_url,
    body                 := '{}'::jsonb,
    headers              := jsonb_build_object('Content-Type', 'application/json',
                                               'x-reconcile-token', v_cfg.token),
    timeout_milliseconds := 55000
  );
end;
$$;

select cron.unschedule(j.jobname) from cron.job j where j.jobname = 'shop-dispatch';
select cron.schedule('shop-dispatch', '*/5 * * * *',
  $cron$select public.run_shop_dispatch();$cron$);

-- ---------------------------------------------------------------------------
-- 11. "Your shop money is ready" (payout notices, PROJECT.md §98)
-- ---------------------------------------------------------------------------

-- Each completed order whose money the notice job has looked at, so none is
-- announced twice.
create table public.payout_ready_shop_order (
  shop_order_id uuid primary key references public.shop_order (id) on delete cascade,
  account_id    uuid not null references public.user_info (id) on delete cascade,
  currency      text not null,
  amount        numeric not null,
  notice_id     uuid references public.payout_notice (id) on delete set null,
  created_at    timestamptz not null default now()
);

alter table public.payout_ready_shop_order enable row level security;
revoke all on table public.payout_ready_shop_order from public, anon, authenticated;
grant all on table public.payout_ready_shop_order to service_role;

-- Shop sales that settled and were not announced, per account and
-- currency: one notice ("GH₵240 from 6 shop orders is ready to withdraw"),
-- at most one ready notice a day across tickets and shops, between 09:00
-- and 20:00 on the account's clock. Reminders follow the ticket job's
-- reminder pass, which reads the same payout_notice rows.
create or replace function public.shop_payout_notices_run(p_now timestamptz default now())
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r             record;
  v_ready       integer := 0;
  v_held        integer := 0;
  v_available   numeric;
  v_amount      numeric;
  v_has_account boolean;
  v_minor       bigint;
  v_avail_minor bigint;
  v_notification uuid;
  v_notice      uuid;
begin
  if not pg_try_advisory_xact_lock(hashtextextended('shop_payout_notices_run', 0)) then
    return jsonb_build_object('skipped', 'already_running');
  end if;

  for r in
    with due as (
      select le.organizer_id as account_id, le.currency::text as currency, le.shop_order_id,
             sum(le.amount) as net
      from public.organizer_ledger_entry le
      where le.entry_type in ('shop_sale', 'shop_refund')
        and not exists (select 1 from public.payout_ready_shop_order x
                        where x.shop_order_id = le.shop_order_id)
      group by le.organizer_id, le.currency::text, le.shop_order_id
    )
    select d.account_id, d.currency,
           array_agg(d.shop_order_id order by d.shop_order_id) as order_ids,
           array_agg(d.net order by d.shop_order_id) as nets,
           sum(d.net) filter (where d.net > 0) as amount,
           count(*) filter (where d.net > 0) as orders,
           (array_agg(s.name order by d.net desc) filter (where d.net > 0))[1] as shop_name
    from due d
    join public.shop_order o on o.id = d.shop_order_id
    join public.shop s on s.id = o.shop_id
    where public._shop_order_settles_at(o.id) <= p_now
    group by d.account_id, d.currency
  loop
    v_notice := null;

    if coalesce(r.amount, 0) > 0 then
      if exists (select 1 from public.payout_notice n
                 where n.account_id = r.account_id and n.kind = 'ready'
                   and n.created_at > p_now - interval '20 hours')
         or not public._payout_notice_may_send(r.account_id, p_now) then
        -- Told today already, or outside the account's hours (a closed or
        -- restricted account is recorded below with nothing sent).
        if exists (select 1 from public.user_info u where u.id = r.account_id and u.status_id = 1)
           and not exists (select 1 from public.team t
                           where t.account_id = r.account_id and t.status = 'closed') then
          v_held := v_held + 1;
          continue;
        end if;
      else
        v_available := public._payout_available(r.account_id, r.currency, p_now);
        v_amount := least(r.amount, v_available);
        if v_amount > 0 then
          v_has_account := exists (
            select 1 from public.payout_account pa
            where pa.organizer_id = r.account_id and pa.status = 'active'
              and upper(pa.currency) = r.currency);
          v_minor := public.major_to_minor(v_amount, r.currency);
          v_avail_minor := public.major_to_minor(v_available, r.currency);
          v_notification := public._payout_notice_write(
            r.account_id,
            'payout_shop_funds_ready',
            jsonb_build_object(
              'amountMinor', v_minor,
              'availableMinor', v_avail_minor,
              'currency', r.currency,
              'shop', r.shop_name,
              'orders', r.orders,
              'showTotal', case when v_available > v_amount then 'yes' else 'no' end,
              'hasAccount', case when v_has_account then 'yes' else 'no' end,
              'team', public._payout_notice_team(r.account_id)
            ),
            public.money_text(v_minor, r.currency) || ' from your shop is ready to withdraw',
            case when v_has_account
                 then 'Request it in Finances whenever you like.'
                 else 'Add where it should go in Finances, then request it.' end
          );
          insert into public.payout_notice (account_id, kind, currency, amount, available, notification_id, created_at)
          values (r.account_id, 'ready', r.currency, v_amount, v_available, v_notification, p_now)
          returning id into v_notice;
          v_ready := v_ready + 1;
        end if;
      end if;
    end if;

    insert into public.payout_ready_shop_order (shop_order_id, account_id, currency, amount, notice_id, created_at)
    select ids.order_id, r.account_id, r.currency, ids.net, v_notice, p_now
    from unnest(r.order_ids, r.nets) as ids(order_id, net)
    on conflict (shop_order_id) do nothing;
  end loop;

  return jsonb_build_object('ready', v_ready, 'held', v_held, 'at', p_now);
end;
$$;

-- The hourly payout-notices job runs both passes.
select cron.unschedule(j.jobname) from cron.job j where j.jobname = 'payout-notices';
select cron.schedule('payout-notices', '17 * * * *',
  $cron$select public.payout_notices_run(); select public.shop_payout_notices_run();$cron$);

-- ---------------------------------------------------------------------------
-- 12. Teams: who may run the shop
-- ---------------------------------------------------------------------------

-- Same matrix as @abonten/core/teams/roles (change both together).
create or replace function public.team_role_can(p_role text, p_capability text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case p_role
    when 'owner' then true
    when 'finance' then p_capability in (
      'money.view', 'refunds.issue', 'payout.view', 'payout.request',
      'promotions.buy'
    )
    when 'manager' then p_capability in (
      'events.manage', 'places.manage', 'promo.manage', 'bookings.manage',
      'attendees.view', 'checkin.scan', 'shop.manage', 'orders.fulfil',
      'announcements.post'
    )
    when 'content' then p_capability in (
      'messages.reply', 'content.post', 'reviews.reply', 'announcements.post'
    )
    when 'door' then p_capability in ('checkin.scan')
    when 'front_desk' then p_capability in ('bookings.manage', 'visit.show', 'orders.fulfil')
    else false
  end;
$$;

-- A team's shop notices reach the members who can act on them.
create or replace function public.team_notice_capability(p_type text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_type like 'place_booking_%' then 'bookings.manage'
    when p_type in ('review_received', 'review_reply') then 'reviews.reply'
    when p_type = 'message' then 'messages.reply'
    when p_type = 'content_campaign' then 'promotions.buy'
    when p_type like 'content_%' then 'content.post'
    when p_type like 'refund_%' then 'refunds.issue'
    when p_type like 'payout_%' then 'payout.view'
    when p_type like 'ticket_plan_%' then 'money.view'
    when p_type like 'verification_%' then 'verification.request'
    when p_type = 'promotion_started' then 'promotions.buy'
    when p_type like 'shop_order_%' then 'orders.fulfil'
    when p_type like 'shop_%' then 'shop.manage'
    when p_type like 'announcement_%' then 'announcements.post'
    when p_type in (
      'promotion_credit_earned', 'milestone_reached', 'loyalty_reward',
      'reward_available', 'reward_pending', 'reward_reversed',
      'commission_pending', 'welcome_credit'
    ) then 'money.view'
    else 'team.profile'
  end;
$$;

-- ---------------------------------------------------------------------------
-- 13. Admin permissions
-- ---------------------------------------------------------------------------

insert into public.admin_permission (key, label, description) values
  ('shop.view',   'View the Shop',
     'See shops, products, orders and their full trace.'),
  ('shop.review', 'Check shop products',
     'Approve or reject a seller''s first products, hide or remove products and shops.'),
  ('shop.manage', 'Manage the Shop',
     'Pause or close a shop, cancel and refund an order, retry or record a refund, and change the Shop settings. Requires step-up.')
on conflict (key) do nothing;

insert into public.admin_role_permission (role_key, permission_key) values
  ('operations',    'shop.view'),
  ('operations',    'shop.review'),
  ('operations',    'shop.manage'),
  ('moderator',     'shop.view'),
  ('moderator',     'shop.review'),
  ('finance_admin', 'shop.view'),
  ('finance_admin', 'shop.manage'),
  ('support_admin', 'shop.view')
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- 14. Function access: service role only
-- ---------------------------------------------------------------------------

do $$
declare
  fn text;
begin
  foreach fn in array array[
    'public._shop_guard()',
    'public._shop_product_guard()',
    'public._shop_product_option_guard()',
    'public._shop_place_owner_changed()',
    'public._shop_order_event_append_only()',
    'public._shop_touch_updated_at()',
    'public._shop_order_settles_at(uuid)',
    'public.shop_order_settled(uuid)',
    'public.ledger_entry_settled(uuid, uuid)',
    'public._payout_available(uuid, text, timestamptz)',
    'public.admin_organizer_balance(uuid)',
    'public.admin_create_payout(uuid, uuid, numeric, text)',
    'public._shop_order_code()',
    'public._shop_order_log(uuid, text, uuid, uuid, jsonb)',
    'public.shop_order_create(uuid, uuid, jsonb, text, uuid, jsonb, text, numeric)',
    'public._shop_order_release_unpaid(uuid, text)',
    'public._shop_order_restock(uuid)',
    'public.shop_order_expire_due()',
    'public.shop_order_record_payment(uuid, bigint, bigint, text, text, text, jsonb)',
    'public._shop_order_plan_refund(uuid, uuid, uuid)',
    'public.shop_order_transition(uuid, text, uuid, uuid, text, text, text)',
    'public.shop_order_refund_outcome(uuid, text, text)',
    'public.shop_order_admin_refund(uuid, text, uuid, text)',
    'public.shop_product_review(uuid, text, uuid, text)',
    'public.shop_products_list(uuid, uuid, text, text, double precision, double precision, text, integer, timestamptz, uuid, integer, boolean, uuid)',
    'public.shop_work_due()',
    'public.run_shop_dispatch()',
    'public.shop_payout_notices_run(timestamptz)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', fn);
    execute format('grant execute on function %s to service_role', fn);
  end loop;
end;
$$;

-- The organizer finance functions keep their grants (authenticated, via
-- acting_account_for): create or replace keeps them, and this re-states it.
grant execute on function public.get_organizer_finance_overview(uuid) to authenticated, service_role;
grant execute on function public.get_organizer_ledger_transactions(timestamptz, uuid, integer, uuid) to authenticated, service_role;
grant execute on function public.get_organizer_pending_earnings(uuid) to authenticated, service_role;
grant execute on function public.request_organizer_payout(uuid, numeric, text, uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 15. Checks
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'shop_program_setting', 'shop', 'shop_product', 'shop_product_option',
    'shop_order', 'shop_order_item', 'shop_order_event', 'payout_ready_shop_order'
  ] loop
    if not (select c.relrowsecurity from pg_class c where c.oid = format('public.%I', t)::regclass) then
      raise exception 'migration check: % has row level security off', t;
    end if;
    if has_table_privilege('anon', format('public.%I', t), 'select')
       or has_table_privilege('authenticated', format('public.%I', t), 'select')
       or has_table_privilege('authenticated', format('public.%I', t), 'insert')
       or has_table_privilege('authenticated', format('public.%I', t), 'update') then
      raise exception 'migration check: % is reachable from the apps', t;
    end if;
  end loop;
  if has_function_privilege('authenticated', 'public.shop_order_record_payment(uuid, bigint, bigint, text, text, text, jsonb)', 'execute')
     or has_function_privilege('authenticated', 'public.shop_order_transition(uuid, text, uuid, uuid, text, text, text)', 'execute')
     or has_function_privilege('authenticated', 'public.shop_order_create(uuid, uuid, jsonb, text, uuid, jsonb, text, numeric)', 'execute') then
    raise exception 'migration check: a shop money function is callable by the apps';
  end if;
  if (select enabled from public.shop_program_setting where id = 1) then
    raise exception 'migration check: the Shop must ship switched off';
  end if;
  if not exists (select 1 from cron.job where jobname = 'shop-dispatch' and active) then
    raise exception 'migration check: the shop job is not scheduled';
  end if;
  if not exists (select 1 from cron.job where jobname = 'payout-notices' and active
                 and command like '%shop_payout_notices_run%') then
    raise exception 'migration check: the payout-notices job does not run the shop pass';
  end if;
  if public.team_role_can('front_desk', 'shop.manage') or not public.team_role_can('front_desk', 'orders.fulfil')
     or not public.team_role_can('content', 'announcements.post') or public.team_role_can('finance', 'orders.fulfil') then
    raise exception 'migration check: the team matrix for the shop is wrong';
  end if;
  if public.team_notice_capability('shop_order_paid') <> 'orders.fulfil'
     or public.team_notice_capability('shop_product_rejected') <> 'shop.manage'
     or public.team_notice_capability('payout_shop_funds_ready') <> 'payout.view' then
    raise exception 'migration check: shop notices reach the wrong members';
  end if;
  if position('''public.shop_product''' in pg_get_functiondef(
       'public.apply_moderation_action(uuid, text, uuid, text, text, uuid, text)'::regprocedure)) = 0 then
    raise exception 'migration check: moderation does not reach shop products';
  end if;
end;
$$;

commit;
