-- "Last time": an event names its previous edition
-- (docs/architecture/event-videos-and-last-time.md).
--
-- An organizer whose event comes back (a monthly paint night, a yearly
-- festival) links the new listing to the last one. The new event page then
-- shows how the last one went (its date, rating, reviews' photos, photos
-- and videos), and the old page points to the new one. Only one of the
-- same organizer's own earlier events can be named; the rule is checked by
-- the database for every writer.

alter table public.event
  add column if not exists previous_edition_id uuid
    references public.event (id) on delete set null;

comment on column public.event.previous_edition_id is
  'The previous edition of this event: one of the same organizer''s earlier events (guard_event_previous_edition). Shown as "Last time" on this event''s page and "This event is back" on the old one.';

alter table public.event
  drop constraint if exists event_previous_edition_not_self;
alter table public.event
  add constraint event_previous_edition_not_self
    check (previous_edition_id is null or previous_edition_id <> id);

create index if not exists idx_event_previous_edition
  on public.event (previous_edition_id)
  where previous_edition_id is not null;

-- An event's first start: its own, or its first date when it has several.
create or replace function public._event_first_start(p_event_id uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    e.starts_at,
    (select min(o.starts_at) from public.event_occurrence o where o.event_id = e.id))
  from public.event e
  where e.id = p_event_id;
$$;

revoke all on function public._event_first_start(uuid) from public, anon, authenticated;

create or replace function public.guard_event_previous_edition()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_organizer uuid;
  v_prev_start timestamptz;
  v_this_start timestamptz;
begin
  if new.previous_edition_id is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.previous_edition_id is not distinct from old.previous_edition_id then
    return new;
  end if;
  select e.organizer_id into v_organizer
  from public.event e where e.id = new.previous_edition_id;
  if not found or v_organizer is distinct from new.organizer_id then
    raise exception 'The last edition must be one of your own events.'
      using errcode = 'check_violation';
  end if;
  v_prev_start := public._event_first_start(new.previous_edition_id);
  v_this_start := coalesce(new.starts_at, public._event_first_start(new.id));
  if v_prev_start is null or v_this_start is null or v_prev_start >= v_this_start then
    raise exception 'The last edition must have taken place before this event.'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_event_previous_edition() from public, anon, authenticated;

drop trigger if exists trg_event_previous_edition on public.event;
create trigger trg_event_previous_edition
  before insert or update of previous_edition_id on public.event
  for each row execute function public.guard_event_previous_edition();

-- What the event page shows about an event's editions, read as the viewer
-- (security invoker: every row goes through its own read rules, so a
-- hidden or removed edition, review or photo simply isn't there).
--   previous: the previous edition (same organizer), its first start, its
--             rating, its own visible photos and its reviews' photos;
--   next:     the newest upcoming edition that names this event as its
--             previous one ("This event is back"), never a postponed one.
create or replace function public.event_edition_links(p_event_id uuid)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_organizer uuid;
  v_prev_id   uuid;
  v_prev      jsonb;
  v_next      jsonb;
begin
  select e.organizer_id, e.previous_edition_id
    into v_organizer, v_prev_id
  from public.event e
  where e.id = p_event_id;
  if v_organizer is null then
    return null;
  end if;

  if v_prev_id is not null then
    select jsonb_build_object(
      'id', p.id,
      'event_code', p.event_code,
      'title', p.title,
      'timezone', p.timezone,
      'first_start', coalesce(
        p.starts_at,
        (select min(o.starts_at) from public.event_occurrence o where o.event_id = p.id)),
      'average_rating', s.average_rating,
      'total_ratings', coalesce(s.total_ratings, 0),
      'photos', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'public_id', ph.public_id, 'version', ph.version, 'kind', ph.kind)
               order by ph.position)
        from (select ep.public_id, ep.version, ep.kind, ep.position
                from public.event_photo ep
               where ep.event_id = p.id and ep.moderation_state = 'visible'
               order by ep.position
               limit 8) ph), '[]'::jsonb),
      'review_photos', coalesce((
        select jsonb_agg(jsonb_build_object('public_id', rp.public_id, 'version', rp.version)
               order by rp.helpful_count desc, rp.created_at desc, rp.position)
        from (select ph.public_id, ph.version, ph.position, r.helpful_count, r.created_at
                from public.event_review r
                join public.event_review_photo ph on ph.event_review_id = r.id
               where r.event_id = p.id
                 and r.status = 'approved'
                 and coalesce(r.moderation_state, 'visible') = 'visible'
               order by r.helpful_count desc, r.created_at desc, ph.position
               limit 8) rp), '[]'::jsonb))
      into v_prev
    from public.event p
    left join lateral public.review_summary('event', p.id) s on true
    where p.id = v_prev_id
      and p.organizer_id = v_organizer;
  end if;

  select jsonb_build_object(
    'id', n.id,
    'event_code', n.event_code,
    'title', n.title,
    'timezone', n.timezone,
    'first_start', coalesce(
      n.starts_at,
      (select min(o.starts_at) from public.event_occurrence o where o.event_id = n.id)))
    into v_next
  from public.event n
  where n.previous_edition_id = p_event_id
    and n.organizer_id = v_organizer
    and n.status = 'published'
    and n.archived_at is null
    and n.postponed_at is null
  order by n.created_at desc
  limit 1;

  return jsonb_build_object('previous', v_prev, 'next', v_next);
end;
$$;

revoke all on function public.event_edition_links(uuid) from public;
grant execute on function public.event_edition_links(uuid) to anon, authenticated, service_role;
