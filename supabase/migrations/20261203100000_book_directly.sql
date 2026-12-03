-- Book directly with the organizer (2026-12-03, docs/architecture/book-directly.md).
--
-- A listing can point people to the organiser's own booking page instead of
-- selling on Abonten: a tour paid for upfront, a festival whose gate runs on
-- another ticketing system, an event already on sale elsewhere. Such a listing
-- has a booking link and a "from" price (0 = free, booked with the organiser)
-- and NO Abonten ticket types: the two never mix, so Abonten takes no money,
-- issues no tickets and gives no refunds for it.
--
-- Before this, a listing with no ticket types read as free everywhere ("Free",
-- "Free entry. No ticket or registration needed."), which was untrue for a
-- priced event sold elsewhere. Now the "from" price is the listing's price in
-- every card, list, search, price filter and Weekly edition, and the event
-- pages show "Book with the organiser" instead of a ticket button.
--
-- Live function bodies are patched in place (pg_get_functiondef + replace),
-- each replace checked, as earlier migrations do; create_event gains two
-- optional arguments, so its old signature is dropped and the new one keeps
-- the same grants (service role only).

-- ---------------------------------------------------------------------------
-- 1. The columns.

alter table public.event
  add column if not exists booking_url text,
  add column if not exists booking_price_from numeric;

alter table public.event
  drop constraint if exists event_booking_url_format,
  add constraint event_booking_url_format check (
    booking_url is null
    or (length(booking_url) <= 500 and booking_url ~* '^https://[a-z0-9.-]+\.[a-z]{2,}([/?#].*)?$')
  ),
  drop constraint if exists event_booking_price_from_check,
  add constraint event_booking_price_from_check check (
    booking_price_from is null or (booking_price_from >= 0 and booking_price_from <= 1000000000)
  ),
  drop constraint if exists event_booking_pair,
  add constraint event_booking_pair check ((booking_url is null) = (booking_price_from is null));

comment on column public.event.booking_url is
  'Book directly with the organizer: the organizer''s own booking page (https). Set = the listing sells nothing on Abonten (no ticket types) and its button opens this link. docs/architecture/book-directly.md';
comment on column public.event.booking_price_from is
  'Book directly with the organizer: the lowest price, in the event''s currency (major units; 0 = free). Shown as the listing''s price everywhere. Set exactly when booking_url is.';

-- ---------------------------------------------------------------------------
-- 2. The two modes never mix.

create or replace function public.guard_event_booking_mode()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.booking_url is not null then
    -- Abonten issues nothing for these listings, so nobody registers here.
    new.require_registration := false;
    if tg_op = 'UPDATE' and old.booking_url is null
       and exists (select 1 from public.ticket_type tt where tt.event_id = new.id) then
      raise exception 'This event sells tickets on Abonten. Remove its ticket types before people book directly with the organizer.'
        using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_event_booking_mode on public.event;
create trigger trg_event_booking_mode
  before insert or update of booking_url, booking_price_from, require_registration on public.event
  for each row execute function public.guard_event_booking_mode();

create or replace function public.guard_ticket_type_booking_mode()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.event e where e.id = new.event_id and e.booking_url is not null) then
    raise exception 'This event is booked directly with the organizer, so it sells no tickets on Abonten.'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_ticket_type_booking_mode on public.ticket_type;
create trigger trg_ticket_type_booking_mode
  before insert or update of event_id on public.ticket_type
  for each row execute function public.guard_ticket_type_booking_mode();

revoke all on function public.guard_event_booking_mode() from public, anon, authenticated;
revoke all on function public.guard_ticket_type_booking_mode() from public, anon, authenticated;

-- A promo code discounts an Abonten ticket; these listings sell none. An
-- active code is refused like on a free event (guard_promo_code_free_event);
-- switching a listing to booking retires its codes first
-- (updateEventTicketTypesCore).
create or replace function public.guard_promo_code_booking_mode()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_active
     and (tg_op = 'INSERT'
          or not old.is_active
          or new.event_id is distinct from old.event_id)
     and exists (select 1 from public.event e
                 where e.id = new.event_id and e.booking_url is not null) then
    raise exception 'Promo codes aren''t available on an event booked directly with the organizer.'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_promo_code_booking_mode on public.promo_code;
create trigger trg_promo_code_booking_mode
  before insert or update of is_active, event_id on public.promo_code
  for each row execute function public.guard_promo_code_booking_mode();

revoke all on function public.guard_promo_code_booking_mode() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. The "from" price is the listing's price everywhere.

do $book$
declare
  v_fn  regprocedure;
  v_def text;
  v_new text;
  v_old_args text;
begin
  -- Every list card (Explore rows, lists, nearby, similar, place events, map).
  select p.oid::regprocedure into strict v_fn
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = '_event_cards';
  v_def := pg_get_functiondef(v_fn);
  v_new := replace(v_def,
$a$    e.starts_at, e.ends_at, e.status, e.created_at, e.event_code, e.require_registration,
    tk.min_price,$a$,
$b$    e.starts_at, e.ends_at, e.status, e.created_at, e.event_code, e.require_registration,
    -- A listing booked with the organiser has no ticket types: its "from" price.
    coalesce(tk.min_price, e.booking_price_from),$b$);
  if v_new = v_def then
    raise exception 'book directly: the price of _event_cards was not found, aborting the migration';
  end if;
  execute v_new;

  -- The one rule for event lists: the price filter.
  select p.oid::regprocedure into strict v_fn
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = '_explore_event_candidates';
  v_def := pg_get_functiondef(v_fn);
  v_new := replace(v_def,
$a$         or (coalesce(p_min_price, 0) <= 0 and coalesce(p_max_price, 0) >= 0
             and not exists (select 1 from ticket_type tt where tt.event_id = e.id)))$a$,
$b$         -- Booked with the organiser: its "from" price inside the bounds.
         or (e.booking_url is not null
             and (p_min_price is null or e.booking_price_from >= p_min_price)
             and (p_max_price is null or e.booking_price_from <= p_max_price))
         or (coalesce(p_min_price, 0) <= 0 and coalesce(p_max_price, 0) >= 0
             and e.booking_url is null
             and not exists (select 1 from ticket_type tt where tt.event_id = e.id)))$b$);
  if v_new = v_def then
    raise exception 'book directly: the price filter of _explore_event_candidates was not found, aborting the migration';
  end if;
  execute v_new;

  -- Search results: their price and their price filter.
  select p.oid::regprocedure into strict v_fn
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'search_events';
  v_def := pg_get_functiondef(v_fn);
  v_new := replace(v_def,
$a$      e.address, tk.min_price, e.currency::text as currency,$a$,
$b$      e.address, coalesce(tk.min_price, e.booking_price_from) as min_price, e.currency::text as currency,$b$);
  if v_new = v_def then
    raise exception 'book directly: the price of search_events was not found, aborting the migration';
  end if;
  v_def := v_new;
  v_new := replace(v_def,
$a$        or coalesce(tk.in_price_range, coalesce(p_min_price, 0) <= 0))$a$,
$b$        or coalesce(tk.in_price_range,
                    case when e.booking_url is not null
                         then e.booking_price_from between coalesce(p_min_price, 0) and coalesce(p_max_price, 1e12)
                         else coalesce(p_min_price, 0) <= 0 end))$b$);
  if v_new = v_def then
    raise exception 'book directly: the price filter of search_events was not found, aborting the migration';
  end if;
  execute v_new;

  -- Abonten Weekly editions.
  select p.oid::regprocedure into strict v_fn
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'weekly_edition_document';
  v_def := pg_get_functiondef(v_fn);
  v_new := replace(v_def,
$a$        'min_price', tickets.min_price,
        'currency', tickets.currency,$a$,
$b$        'min_price', coalesce(tickets.min_price, e.booking_price_from),
        'currency', coalesce(tickets.currency, e.currency::text),
        'booking_url', e.booking_url,$b$);
  if v_new = v_def then
    raise exception 'book directly: the price of weekly_edition_document was not found, aborting the migration';
  end if;
  execute v_new;

  -- A new show of a run is booked the same way as the show it copies.
  select p.oid::regprocedure into strict v_fn
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'event_add_show';
  v_def := pg_get_functiondef(v_fn);
  v_new := replace(v_def,
$a$    event_category, event_type, location, address, capacity, website_url,
    flyer_public_id, flyer_version, starts_at, ends_at, status,
    require_registration, featured, place_id, created_at,
    country_code, timezone, currency, refund_policy, refund_cutoff_hours,
    series_id
  ) values ($a$,
$b$    event_category, event_type, location, address, capacity, website_url,
    flyer_public_id, flyer_version, starts_at, ends_at, status,
    require_registration, featured, place_id, created_at,
    country_code, timezone, currency, refund_policy, refund_cutoff_hours,
    series_id, booking_url, booking_price_from
  ) values ($b$);
  if v_new = v_def then
    raise exception 'book directly: the column list of event_add_show was not found, aborting the migration';
  end if;
  v_def := v_new;
  v_new := replace(v_def,
$a$    v_src.country_code, v_timezone, v_src.currency, v_src.refund_policy, v_src.refund_cutoff_hours,
    v_series
  )$a$,
$b$    v_src.country_code, v_timezone, v_src.currency, v_src.refund_policy, v_src.refund_cutoff_hours,
    v_series, v_src.booking_url, v_src.booking_price_from
  )$b$);
  if v_new = v_def then
    raise exception 'book directly: the values of event_add_show were not found, aborting the migration';
  end if;
  execute v_new;

  -- Creating a listing: two optional arguments (a new signature, so the old
  -- one goes and the grants are set again below).
  select p.oid::regprocedure, pg_get_function_identity_arguments(p.oid) into strict v_fn, v_old_args
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'create_event';
  v_def := pg_get_functiondef(v_fn);
  v_new := replace(v_def,
$a$p_currency text DEFAULT NULL::text)$a$,
$b$p_currency text DEFAULT NULL::text, p_booking_url text DEFAULT NULL::text, p_booking_price_from numeric DEFAULT NULL::numeric)$b$);
  if v_new = v_def then
    raise exception 'book directly: the arguments of create_event were not found, aborting the migration';
  end if;
  v_def := v_new;
  v_new := replace(v_def,
$a$    country_code, timezone, currency
  )
  values ($a$,
$b$    country_code, timezone, currency, booking_url, booking_price_from
  )
  values ($b$);
  if v_new = v_def then
    raise exception 'book directly: the column list of create_event was not found, aborting the migration';
  end if;
  v_def := v_new;
  v_new := replace(v_def,
$a$    v_country, v_timezone, v_currency
  )
  on conflict (client_request_id) do nothing$a$,
$b$    v_country, v_timezone, v_currency,
    nullif(btrim(p_booking_url), ''), case when nullif(btrim(p_booking_url), '') is null then null else p_booking_price_from end
  )
  on conflict (client_request_id) do nothing$b$);
  if v_new = v_def then
    raise exception 'book directly: the values of create_event were not found, aborting the migration';
  end if;
  execute format('drop function public.create_event(%s)', v_old_args);
  execute v_new;
end
$book$;

revoke all on function public.create_event(uuid, uuid, text, text, text, text, text, text[], double precision, double precision, jsonb, integer, text, text, text, timestamptz, timestamptz, boolean, boolean, jsonb, jsonb, jsonb, jsonb, uuid, text, text, text, text, numeric)
  from public, anon, authenticated;
grant execute on function public.create_event(uuid, uuid, text, text, text, text, text, text[], double precision, double precision, jsonb, integer, text, text, text, timestamptz, timestamptz, boolean, boolean, jsonb, jsonb, jsonb, jsonb, uuid, text, text, text, text, numeric)
  to service_role;
