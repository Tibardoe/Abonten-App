-- Payout notices (docs/architecture/payout-notices.md).
--
-- An organizer's ticket money becomes available 48 hours after their event
-- ends (is_event_settled), but nothing told them: an organizer with GH₵900
-- waiting had not asked for it ten days later. And once they did ask,
-- nobody was told either way: not the organizer when the money was sent
-- (the help page promised they would be), not the finance staff who pay it
-- out by hand while automatic transfers are off. So:
--
-- 1. "GH₵900 is ready to withdraw": the payout-notices job (hourly) tells
--    an account when the earnings of its events have settled, in the app,
--    as a push and by email. One notice covers every event that settled
--    since the last one; a run of shows on one weekend is one notice (it
--    waits while another of the account's events settles within 36 hours,
--    never more than 72 hours), and an account gets at most one a day,
--    between 09:00 and 20:00 on its own clock. The words say whether a
--    payout account is still to be added.
-- 2. Reminders: 7 and 30 days after that notice, if the money is still
--    there and no payout was asked for since, "GH₵900 is waiting for you".
--    Two at most.
-- 3. The payout itself: sent, didn't go through, cancelled, or came back
--    (a reversed transfer), whichever path changed it (Admin, the transfer
--    webhook). A trigger on payout.status, so no path can miss it.
-- 4. Staff: every payout an organizer asks for is queued for an email to
--    the admins who can settle payouts (finance.payout); the health check
--    run sends it (payoutRequestAlertsCore, production only).
--
-- A team's notice reaches its Owners and Finance members through the
-- existing fan-out (the type starts with `payout_`, so payout.view), and
-- its email through the existing copy to members. Money notices are
-- transactional: nobody can switch them off, and their emails are not
-- held behind the 12-hour gap between other emails (source `money`).
--
-- Events that settled before 21 days ago are treated as already announced,
-- so switching this on tells no one about old (or test-mode) money.

begin;

-- ---------------------------------------------------------------------------
-- 1. A delivery source for money notices
-- ---------------------------------------------------------------------------

alter table public.notification_delivery
  drop constraint if exists notification_delivery_source_check;
alter table public.notification_delivery
  add constraint notification_delivery_source_check
  check (source = any (array['rewards'::text, 'app'::text, 'recommendations'::text, 'money'::text]));

-- Money emails go out when due: the 12-hour gap between a person's emails
-- (rewards, digests) does not hold them back. Patched in place, checked
-- against its anchor (the live body is 20260924100200's).
do $patch$
declare
  v_fn  regprocedure := 'public._notification_delivery_due(integer)'::regprocedure;
  v_def text := pg_get_functiondef('public._notification_delivery_due(integer)'::regprocedure);
  v_old text := 'else not exists (';
  v_new text := 'else d.source = ''money'' or not exists (';
begin
  if position(v_new in v_def) > 0 then
    return;
  end if;
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception 'migration check: _notification_delivery_due anchor not found exactly once';
  end if;
  execute replace(v_def, v_old, v_new);
end;
$patch$;

-- ---------------------------------------------------------------------------
-- 2. What has been announced
-- ---------------------------------------------------------------------------

create table if not exists public.payout_notice (
  id              uuid primary key default gen_random_uuid(),
  account_id      uuid not null references public.user_info(id) on delete cascade,
  kind            text not null check (kind in ('ready', 'reminder')),
  currency        text not null,
  -- ready: the newly settled earnings; reminder: what is available.
  amount          numeric not null,
  available       numeric not null,
  notification_id uuid references public.notification(id) on delete set null,
  -- A reminder: the ready notice it follows.
  ready_notice_id uuid references public.payout_notice(id) on delete cascade,
  created_at      timestamptz not null default now(),
  check ((kind = 'reminder') = (ready_notice_id is not null))
);

create index if not exists payout_notice_account_idx
  on public.payout_notice (account_id, currency, created_at desc);
create index if not exists payout_notice_ready_idx
  on public.payout_notice (ready_notice_id) where ready_notice_id is not null;

comment on table public.payout_notice is
  'Every "your money is ready" notice and reminder sent to an organizer account (payout_notices_run). Service role only.';

create table if not exists public.payout_ready_event (
  event_id   uuid not null references public.event(id) on delete cascade,
  account_id uuid not null references public.user_info(id) on delete cascade,
  currency   text not null,
  -- The event's settled earnings when it was looked at (major units).
  amount     numeric not null,
  -- The notice that announced it; null when there was nothing to announce
  -- (refunded to zero, cancelled, the account closed) or for the baseline.
  notice_id  uuid references public.payout_notice(id) on delete set null,
  baseline   boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (event_id, account_id, currency)
);

create index if not exists payout_ready_event_notice_idx
  on public.payout_ready_event (notice_id) where notice_id is not null;

comment on table public.payout_ready_event is
  'Each settled event whose earnings payout_notices_run has looked at, so none is announced twice. Service role only.';

create table if not exists public.payout_staff_alert (
  payout_id  uuid primary key references public.payout(id) on delete cascade,
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  attempts   integer not null default 0,
  alerted_at timestamptz
);

create index if not exists payout_staff_alert_due_idx
  on public.payout_staff_alert (created_at) where alerted_at is null;

comment on table public.payout_staff_alert is
  'Payouts organizers asked for, waiting to be emailed to the staff who settle them (payoutRequestAlertsCore). Service role only.';

alter table public.payout_notice enable row level security;
alter table public.payout_ready_event enable row level security;
alter table public.payout_staff_alert enable row level security;
revoke all on table public.payout_notice from public, anon, authenticated;
revoke all on table public.payout_ready_event from public, anon, authenticated;
revoke all on table public.payout_staff_alert from public, anon, authenticated;
grant all on table public.payout_notice to service_role;
grant all on table public.payout_ready_event to service_role;
grant all on table public.payout_staff_alert to service_role;

-- ---------------------------------------------------------------------------
-- 3. Helpers
-- ---------------------------------------------------------------------------

-- What an account may ask a payout for, at a given time: the same entry
-- families and settlement rule as request_organizer_payout and
-- get_organizer_finance_overview (settled = not cancelled and 48 hours past
-- the last date; a postponed event never), with the time as a parameter.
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
  )
  select coalesce((
           select sum(pe.net)
           from per_event pe
           join public.event e on e.id = pe.event_id
           where e.status <> 'canceled'
             and public._event_settles_at(e.id) <= p_now
         ), 0)
       + coalesce((
           select sum(le.amount)
           from public.organizer_ledger_entry le
           where le.organizer_id = p_account
             and le.currency = upper(p_currency)
             and le.entry_type in ('payout_hold', 'payout_release')
         ), 0);
$$;

comment on function public._payout_available(uuid, text, timestamptz) is
  'An account''s available balance in one currency at a time (the request_organizer_payout rule). Service role only.';

-- Writes one money notice to an account: the in-app row (English text as a
-- fallback; every screen and push words it from data.notice in the
-- reader''s language), its push (a person''s own; a team''s members get
-- theirs from the fan-out) and its email (a team''s goes to the members who
-- got the notice, through notification_delivery_copy_to_team).
create or replace function public._payout_notice_write(
  p_account uuid,
  p_type    text,
  p_params  jsonb,
  p_title   text,
  p_body    text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  insert into public.notification (user_id, type, title, body, link, data)
  values (
    p_account, p_type, p_title, p_body, '/finances',
    jsonb_build_object(
      'kind', 'payout',
      'notice', jsonb_build_object('id', p_type, 'params', p_params)
    )
  )
  returning id into v_id;

  if not exists (select 1 from public.team t where t.account_id = p_account) then
    insert into public.notification_delivery (notification_id, user_id, channel, source, urgent)
    values (v_id, p_account, 'push', 'app', false)
    on conflict (notification_id, channel) do nothing;
  end if;

  insert into public.notification_delivery (notification_id, user_id, channel, source, urgent)
  values (v_id, p_account, 'email', 'money', false)
  on conflict (notification_id, channel) do nothing;

  return v_id;
end;
$$;

-- The name a team''s notice carries ("GH₵900 for Kente Nights is ready to
-- withdraw"); null for a person.
create or replace function public._payout_notice_team(p_account uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(nullif(btrim(u.full_name), ''), u.username)
  from public.team t
  join public.user_info u on u.id = t.account_id
  where t.account_id = p_account;
$$;

-- May this account be told now? An active account, a team only while it
-- is active (a paused team hears once it resumes), and only from 09:00 to
-- 19:59 on the account's own clock.
create or replace function public._payout_notice_may_send(p_account uuid, p_now timestamptz)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select u.status_id = 1
       and not exists (select 1 from public.team t
                       where t.account_id = p_account and t.status <> 'active')
       and extract(hour from (p_now at time zone public._user_timezone(p_account))) between 9 and 19
    from public.user_info u
    where u.id = p_account
  ), false);
$$;

-- ---------------------------------------------------------------------------
-- 4. The job: ready notices and reminders
-- ---------------------------------------------------------------------------

create or replace function public.payout_notices_run(p_now timestamptz default now())
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r             record;
  v_ready       integer := 0;
  v_reminders   integer := 0;
  v_held        integer := 0;
  v_quiet       integer := 0;
  v_available   numeric;
  v_amount      numeric;
  v_has_account boolean;
  v_team        text;
  v_params      jsonb;
  v_minor       bigint;
  v_avail_minor bigint;
  v_notification uuid;
  v_notice      uuid;
  v_count       integer;
begin
  -- One run at a time (a slow run and the next hour's must not both send).
  if not pg_try_advisory_xact_lock(hashtextextended('payout_notices_run', 0)) then
    return jsonb_build_object('skipped', 'already_running');
  end if;

  -- 4a. Earnings that settled and were not announced, per account and
  -- currency. A cancelled event never settles: it is recorded with nothing
  -- to announce once its date has passed.
  for r in
    with due as (
      select le.organizer_id as account_id, le.currency::text as currency, le.event_id,
             sum(le.amount) as net
      from public.organizer_ledger_entry le
      where le.event_id is not null
        and le.entry_type in ('earning', 'refund_adjustment', 'refund_hold', 'refund_release',
                              'promoter_commission', 'promoter_commission_reversal')
        and not exists (
          select 1 from public.payout_ready_event x
          where x.event_id = le.event_id
            and x.account_id = le.organizer_id
            and x.currency = le.currency::text
        )
      group by le.organizer_id, le.currency::text, le.event_id
    ), looked as (
      select d.account_id, d.currency, d.event_id, d.net, e.title,
             e.status = 'canceled' as cancelled,
             public._event_settles_at(e.id) as settles_at
      from due d
      join public.event e on e.id = d.event_id
    )
    select l.account_id, l.currency,
           array_agg(l.event_id order by l.event_id) as event_ids,
           array_agg(l.net order by l.event_id) as nets,
           sum(l.net) filter (where not l.cancelled and l.net > 0) as amount,
           count(*) filter (where not l.cancelled and l.net > 0) as events,
           (array_agg(l.title order by l.net desc, l.event_id)
              filter (where not l.cancelled and l.net > 0))[1] as top_title,
           min(l.settles_at) filter (where not l.cancelled and l.net > 0) as first_settled
    from looked l
    where l.settles_at <= p_now
    group by l.account_id, l.currency
  loop
    v_notice := null;

    if coalesce(r.amount, 0) > 0 then
      -- A run of shows: wait while another of the account's events with
      -- sales settles within 36 hours, but never past 72 hours.
      if r.first_settled > p_now - interval '72 hours'
         and exists (
           select 1
           from public.organizer_ledger_entry le
           join public.event e on e.id = le.event_id
           where le.organizer_id = r.account_id
             and le.currency = r.currency
             and le.entry_type = 'earning'
             and e.status <> 'canceled'
             and public._event_settles_at(e.id) > p_now
             and public._event_settles_at(e.id) <= p_now + interval '36 hours'
         ) then
        v_held := v_held + 1;
        continue;
      end if;

      -- At most one "ready" notice a day per account.
      if exists (
        select 1 from public.payout_notice n
        where n.account_id = r.account_id
          and n.kind = 'ready'
          and n.created_at > p_now - interval '20 hours'
      ) then
        v_held := v_held + 1;
        continue;
      end if;

      -- A paused team waits, and so does an active account outside 09:00
      -- to 20:00 on its clock; a closed or restricted account is recorded
      -- below with nothing sent.
      if exists (select 1 from public.team t
                 where t.account_id = r.account_id and t.status <> 'active') then
        v_quiet := v_quiet + 1;
        continue;
      end if;
      if exists (select 1 from public.user_info u
                 where u.id = r.account_id and u.status_id = 1)
         and not public._payout_notice_may_send(r.account_id, p_now) then
        v_quiet := v_quiet + 1;
        continue;
      end if;

      v_available := public._payout_available(r.account_id, r.currency, p_now);
      v_amount := least(r.amount, v_available);

      if v_amount > 0 and public._payout_notice_may_send(r.account_id, p_now) then
        v_has_account := exists (
          select 1 from public.payout_account pa
          where pa.organizer_id = r.account_id
            and pa.status = 'active'
            and upper(pa.currency) = r.currency
        );
        v_team := public._payout_notice_team(r.account_id);
        v_minor := public.major_to_minor(v_amount, r.currency);
        v_avail_minor := public.major_to_minor(v_available, r.currency);
        v_params := jsonb_build_object(
          'amountMinor', v_minor,
          'availableMinor', v_avail_minor,
          'currency', r.currency,
          'title', r.top_title,
          'others', greatest(r.events - 1, 0),
          'showTotal', case when v_available > v_amount then 'yes' else 'no' end,
          'hasAccount', case when v_has_account then 'yes' else 'no' end,
          'team', v_team
        );

        v_notification := public._payout_notice_write(
          r.account_id,
          'payout_funds_ready',
          v_params,
          public.money_text(v_minor, r.currency) || ' is ready to withdraw',
          'From ' || r.top_title
            || case when r.events > 1 then ' and ' || (r.events - 1) || ' more' else '' end
            || '. '
            || case when v_has_account
                    then 'Request it in Finances whenever you like.'
                    else 'Add where it should go in Finances, then request it.' end
        );

        insert into public.payout_notice (account_id, kind, currency, amount, available, notification_id, created_at)
        values (r.account_id, 'ready', r.currency, v_amount, v_available, v_notification, p_now)
        returning id into v_notice;
        v_ready := v_ready + 1;
      end if;
    end if;

    -- Every event looked at is recorded, announced or not.
    insert into public.payout_ready_event (event_id, account_id, currency, amount, notice_id, created_at)
    select ids.event_id, r.account_id, r.currency, ids.net, v_notice, p_now
    from unnest(r.event_ids, r.nets) as ids(event_id, net)
    on conflict (event_id, account_id, currency) do nothing;
  end loop;

  -- 4b. Reminders: 7 and 30 days after a ready notice, while the money is
  -- still there and no payout has been asked for since.
  for r in
    select distinct on (n.account_id, n.currency)
           n.id, n.account_id, n.currency, n.created_at
    from public.payout_notice n
    where n.kind = 'ready'
      and n.created_at > p_now - interval '31 days'
    order by n.account_id, n.currency, n.created_at desc
  loop
    select count(*) into v_count
    from public.payout_notice m
    where m.ready_notice_id = r.id;

    if v_count >= 2
       or p_now < r.created_at + (case when v_count = 0 then interval '7 days' else interval '30 days' end) then
      continue;
    end if;

    if exists (
      select 1 from public.payout p
      where p.organizer_id = r.account_id
        and upper(p.currency) = r.currency
        and p.created_at > r.created_at
    ) then
      continue;
    end if;

    if not public._payout_notice_may_send(r.account_id, p_now) then
      v_quiet := v_quiet + 1;
      continue;
    end if;

    v_available := public._payout_available(r.account_id, r.currency, p_now);
    if v_available <= 0 then
      continue;
    end if;

    v_has_account := exists (
      select 1 from public.payout_account pa
      where pa.organizer_id = r.account_id
        and pa.status = 'active'
        and upper(pa.currency) = r.currency
    );
    v_team := public._payout_notice_team(r.account_id);
    v_avail_minor := public.major_to_minor(v_available, r.currency);

    v_notification := public._payout_notice_write(
      r.account_id,
      'payout_funds_reminder',
      jsonb_build_object(
        'availableMinor', v_avail_minor,
        'currency', r.currency,
        'hasAccount', case when v_has_account then 'yes' else 'no' end,
        'team', v_team
      ),
      public.money_text(v_avail_minor, r.currency) || ' is waiting for you',
      case when v_has_account
           then 'Your ticket earnings are ready to withdraw. Request them in Finances whenever you like.'
           else 'Your ticket earnings are ready to withdraw. Add where they should go in Finances, then request them.' end
    );

    insert into public.payout_notice (account_id, kind, currency, amount, available, notification_id, ready_notice_id, created_at)
    values (r.account_id, 'reminder', r.currency, v_available, v_available, v_notification, r.id, p_now);
    v_reminders := v_reminders + 1;
  end loop;

  return jsonb_build_object(
    'ready', v_ready,
    'reminders', v_reminders,
    'held', v_held,
    'quiet', v_quiet,
    'at', p_now
  );
end;
$$;

comment on function public.payout_notices_run(timestamptz) is
  'Tells organizer accounts when their ticket earnings are ready to withdraw, and reminds them 7 and 30 days later. Run hourly by the payout-notices job. Service role only.';

-- ---------------------------------------------------------------------------
-- 5. The payout itself: sent, didn't go through, cancelled, came back
-- ---------------------------------------------------------------------------

create or replace function public._payout_status_notice()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_type     text;
  v_provider text;
  v_last4    text;
  v_minor    bigint;
  v_money    text;
  v_params   jsonb;
begin
  v_type := case
    when old.status = 'processing' and new.status = 'completed' then 'payout_sent'
    when old.status = 'processing' and new.status = 'failed' then 'payout_failed'
    when old.status = 'processing' and new.status = 'cancelled' then 'payout_cancelled'
    when old.status = 'completed' and new.status = 'reversed' then 'payout_reversed'
  end;
  if v_type is null then
    return null;
  end if;

  select nullif(btrim(pa.provider), ''), right(regexp_replace(pa.account_number, '\D', '', 'g'), 4)
    into v_provider, v_last4
  from public.payout_account pa
  where pa.id = new.payout_account_id;

  v_minor := public.major_to_minor(new.amount, upper(new.currency::text));
  v_money := public.money_text(v_minor, upper(new.currency::text));
  v_params := jsonb_build_object(
    'amountMinor', v_minor,
    'currency', upper(new.currency::text),
    'provider', v_provider,
    'last4', nullif(v_last4, ''),
    'reference', new.reference,
    'team', public._payout_notice_team(new.organizer_id)
  );

  perform public._payout_notice_write(
    new.organizer_id,
    v_type,
    v_params,
    case v_type
      when 'payout_sent' then 'We sent you ' || v_money
      when 'payout_failed' then 'Your payout of ' || v_money || ' didn''t go through'
      when 'payout_cancelled' then 'Your payout of ' || v_money || ' was cancelled'
      else 'Your payout of ' || v_money || ' came back'
    end,
    case v_type
      when 'payout_sent' then 'It went to ' || coalesce(v_provider, 'your payout account')
                              || coalesce(' ending ' || nullif(v_last4, ''), '')
                              || '. Reference: ' || new.reference || '.'
      when 'payout_failed' then 'The money is back in your balance. Check your payout account in Finances, then request it again.'
      when 'payout_cancelled' then 'The money is back in your balance, ready to request again from Finances.'
      else 'The transfer was returned, so the money is back in your balance. Check your payout account in Finances, then request it again.'
    end
  );
  return null;
end;
$$;

drop trigger if exists payout_status_notice on public.payout;
create trigger payout_status_notice
  after update of status on public.payout
  for each row
  when (old.status is distinct from new.status)
  execute function public._payout_status_notice();

-- ---------------------------------------------------------------------------
-- 6. Staff: a payout an organizer asked for
-- ---------------------------------------------------------------------------

-- Staff-made payouts (admin_create_payout) carry no requested_by: the
-- person who made one needs no email about it.
create or replace function public._payout_staff_alert_queue()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.requested_by is not null then
    insert into public.payout_staff_alert (payout_id)
    values (new.id)
    on conflict (payout_id) do nothing;
  end if;
  return null;
end;
$$;

drop trigger if exists payout_staff_alert_queue on public.payout;
create trigger payout_staff_alert_queue
  after insert on public.payout
  for each row
  execute function public._payout_staff_alert_queue();

-- Claims the alerts to send (row locks; a claim older than 10 minutes was
-- abandoned and is claimed again; given up after 5 tries).
create or replace function public.payout_staff_alert_claim(p_limit integer default 20)
returns table (
  payout_id      uuid,
  reference      text,
  amount         numeric,
  currency       text,
  requested_at   timestamptz,
  account_name   text,
  account_handle text,
  account_kind   text,
  requested_by_handle text,
  account_type   text,
  provider       text,
  last4          text,
  review_status  text
)
language sql
security definer
set search_path = ''
as $$
  with due as (
    select a.payout_id
    from public.payout_staff_alert a
    where a.alerted_at is null
      and a.attempts < 5
      and (a.claimed_at is null or a.claimed_at < now() - interval '10 minutes')
    order by a.created_at
    limit greatest(least(p_limit, 100), 1)
    for update skip locked
  ), claimed as (
    update public.payout_staff_alert a
       set claimed_at = now(), attempts = a.attempts + 1
      from due
     where a.payout_id = due.payout_id
    returning a.payout_id
  )
  select p.id, p.reference, p.amount, upper(p.currency)::text, p.requested_at,
         nullif(btrim(u.full_name), ''), u.username, u.account_kind,
         rb.username,
         pa.account_type, pa.provider,
         right(regexp_replace(pa.account_number, '\D', '', 'g'), 4),
         p.review_status
  from claimed c
  join public.payout p on p.id = c.payout_id
  join public.user_info u on u.id = p.organizer_id
  left join public.user_info rb on rb.id = p.requested_by
  left join public.payout_account pa on pa.id = p.payout_account_id
  order by p.requested_at;
$$;

create or replace function public.payout_staff_alert_finish(p_ids uuid[], p_sent boolean)
returns integer
language sql
security definer
set search_path = ''
as $$
  with done as (
    update public.payout_staff_alert a
       set alerted_at = case when p_sent then now() else a.alerted_at end,
           claimed_at = case when p_sent then a.claimed_at else null end
     where a.payout_id = any (p_ids)
    returning 1
  )
  select count(*)::integer from done;
$$;

-- The admins who settle payouts: active, with finance.payout in the live
-- role matrix (admin_role_permission).
create or replace function public.payout_alert_recipients()
returns table (email text)
language sql
stable
security definer
set search_path = ''
as $$
  select distinct u.email::text
  from public.admin_user au
  join public.admin_user_role ur on ur.user_id = au.user_id
  join public.admin_role_permission rp on rp.role_key = ur.role_key
                                      and rp.permission_key = 'finance.payout'
  join auth.users u on u.id = au.user_id
  where au.status = 'active'
    and au.disabled_at is null
    and u.email is not null;
$$;

-- ---------------------------------------------------------------------------
-- 7. Rights
-- ---------------------------------------------------------------------------

revoke all on function public._payout_available(uuid, text, timestamptz) from public, anon, authenticated;
revoke all on function public._payout_notice_write(uuid, text, jsonb, text, text) from public, anon, authenticated;
revoke all on function public._payout_notice_team(uuid) from public, anon, authenticated;
revoke all on function public._payout_notice_may_send(uuid, timestamptz) from public, anon, authenticated;
revoke all on function public.payout_notices_run(timestamptz) from public, anon, authenticated;
revoke all on function public._payout_status_notice() from public, anon, authenticated;
revoke all on function public._payout_staff_alert_queue() from public, anon, authenticated;
revoke all on function public.payout_staff_alert_claim(integer) from public, anon, authenticated;
revoke all on function public.payout_staff_alert_finish(uuid[], boolean) from public, anon, authenticated;
revoke all on function public.payout_alert_recipients() from public, anon, authenticated;
grant execute on function public._payout_available(uuid, text, timestamptz) to service_role;
grant execute on function public.payout_notices_run(timestamptz) to service_role;
grant execute on function public.payout_staff_alert_claim(integer) to service_role;
grant execute on function public.payout_staff_alert_finish(uuid[], boolean) to service_role;
grant execute on function public.payout_alert_recipients() to service_role;

-- ---------------------------------------------------------------------------
-- 8. Baseline: money that settled before 21 days ago is not announced
-- ---------------------------------------------------------------------------

insert into public.payout_ready_event (event_id, account_id, currency, amount, baseline)
select le.event_id, le.organizer_id, le.currency::text, sum(le.amount), true
from public.organizer_ledger_entry le
join public.event e on e.id = le.event_id
where le.entry_type in ('earning', 'refund_adjustment', 'refund_hold', 'refund_release',
                        'promoter_commission', 'promoter_commission_reversal')
  and (e.status = 'canceled' or public._event_settles_at(e.id) <= now() - interval '21 days')
group by le.event_id, le.organizer_id, le.currency::text
on conflict (event_id, account_id, currency) do nothing;

-- ---------------------------------------------------------------------------
-- 9. The job
-- ---------------------------------------------------------------------------

select cron.unschedule(j.jobname)
from cron.job j
where j.jobname = 'payout-notices';

select cron.schedule('payout-notices', '17 * * * *',
  $cron$select public.payout_notices_run();$cron$);

-- ---------------------------------------------------------------------------
-- 10. Checks
-- ---------------------------------------------------------------------------

do $check$
begin
  if has_function_privilege('authenticated', 'public.payout_notices_run(timestamptz)', 'execute')
     or has_function_privilege('anon', 'public.payout_notices_run(timestamptz)', 'execute')
     or has_function_privilege('authenticated', 'public.payout_staff_alert_claim(integer)', 'execute')
     or has_function_privilege('authenticated', 'public._payout_available(uuid, text, timestamptz)', 'execute')
     or has_function_privilege('authenticated', 'public.payout_alert_recipients()', 'execute')
     or has_table_privilege('authenticated', 'public.payout_notice', 'select')
     or has_table_privilege('authenticated', 'public.payout_ready_event', 'select')
     or has_table_privilege('authenticated', 'public.payout_staff_alert', 'select')
     or has_table_privilege('anon', 'public.payout_notice', 'select') then
    raise exception 'migration check: payout notices are service role only';
  end if;
  if position('d.source = ''money''' in pg_get_functiondef('public._notification_delivery_due(integer)'::regprocedure)) = 0 then
    raise exception 'migration check: money emails are not exempt from the email gap';
  end if;
  if public.team_notice_capability('payout_funds_ready') <> 'payout.view'
     or public.team_notice_capability('payout_sent') <> 'payout.view' then
    raise exception 'migration check: payout notices must reach a team''s payout.view members';
  end if;
  if public._notification_optional_category('payout_funds_ready') is not null
     or public._notification_optional_category('payout_sent') is not null then
    raise exception 'migration check: money notices must not be optional';
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'payout_status_notice' and tgrelid = 'public.payout'::regclass)
     or not exists (select 1 from pg_trigger where tgname = 'payout_staff_alert_queue' and tgrelid = 'public.payout'::regclass) then
    raise exception 'migration check: payout triggers missing';
  end if;
  if not exists (select 1 from cron.job where jobname = 'payout-notices' and active) then
    raise exception 'migration check: the payout-notices job is not scheduled';
  end if;
end;
$check$;

commit;
