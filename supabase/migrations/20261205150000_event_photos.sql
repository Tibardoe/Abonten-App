-- Event photos (docs/architecture/event-photos.md).
--
-- An event shows one flyer. Organizers also have pictures that sell the
-- night better than a poster can: the venue, the lineup, a second flyer,
-- and above all what the last edition looked like. An event may now carry
-- up to EIGHT photos besides its flyer, each marked as being about this
-- event or from a past edition. The flyer stays the event's one picture in
-- every list, card, share image and Weekly edition; the photos show only
-- on the event's own page.
--
-- Nothing here touches the legacy, unused public.event_media table.
--
-- Written only through public.event_photos_set (service role), called by
-- @abonten/services/events/eventPhotosCore after it has checked that the
-- caller manages the event. Clients read visible photos of events they can
-- see; staff hide or remove one from Admin › Events.

create table if not exists public.event_photo (
  id                      uuid        primary key default gen_random_uuid(),
  event_id                uuid        not null references public.event (id) on delete cascade,
  public_id               text        not null check (length(public_id) between 1 and 300),
  version                 text        not null check (length(version) between 1 and 40),
  -- 'event': about this event (venue, lineup, another flyer);
  -- 'past_edition': how an earlier edition looked.
  kind                    text        not null default 'event'
                                      check (kind in ('event', 'past_edition')),
  position                smallint    not null default 0 check (position between 0 and 99),
  width                   integer     check (width is null or width > 0),
  height                  integer     check (height is null or height > 0),
  -- Who added it (the person, also when they act for a team or for Field Ops).
  added_by                uuid,
  -- The person adding it confirmed they may use it (the same promise a
  -- Spotlight post asks for).
  rights_acknowledged_at  timestamptz not null default now(),
  moderation_state        text        not null default 'visible'
                                      check (moderation_state in ('visible', 'hidden', 'removed')),
  moderated_by            uuid,
  moderated_at            timestamptz,
  moderation_reason       text        check (moderation_reason is null or length(moderation_reason) <= 1000),
  created_at              timestamptz not null default now(),
  unique (event_id, public_id)
);

comment on table public.event_photo is
  'Up to 8 photos of an event besides its flyer (kind event | past_edition), shown only on the event page. Written only by event_photos_set (service role); staff moderate through Admin › Events. docs/architecture/event-photos.md';

create index if not exists idx_event_photo_event
  on public.event_photo (event_id, position);
create index if not exists idx_event_photo_public_id
  on public.event_photo (public_id);

alter table public.event_photo enable row level security;

revoke all on table public.event_photo from anon, authenticated;
grant select on table public.event_photo to anon, authenticated;
grant all on table public.event_photo to service_role;

-- A visible photo of an event the reader may see (the event's own rules
-- decide that, inside the subquery).
drop policy if exists event_photo_select_visible on public.event_photo;
create policy event_photo_select_visible on public.event_photo
  for select to anon, authenticated
  using (
    moderation_state = 'visible'
    and exists (select 1 from public.event e where e.id = event_photo.event_id)
  );

-- Replace an event's visible photos with the given list, in order.
-- p_photos: [{ "public_id", "version", "kind", "width"?, "height"? }, ...]
-- Photos staff hid or removed stay as they are (and a removed one cannot
-- come back by being sent again). Returns the photos that were taken off,
-- so the caller can delete their files once nothing else uses them.
create or replace function public.event_photos_set(
  p_event_id uuid,
  p_photos   jsonb,
  p_actor    uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event_id uuid;
  v_count    integer;
  v_removed  jsonb;
begin
  -- One writer at a time per event.
  select e.id into v_event_id from public.event e where e.id = p_event_id for update;
  if v_event_id is null then
    raise exception 'Event not found' using errcode = 'P0002';
  end if;
  if p_photos is null or jsonb_typeof(p_photos) <> 'array' then
    raise exception 'event_photos_set: p_photos must be an array' using errcode = '22023';
  end if;
  v_count := jsonb_array_length(p_photos);
  if v_count > 8 then
    raise exception 'An event can have at most 8 photos besides its flyer.' using errcode = 'check_violation';
  end if;
  if (select count(distinct x ->> 'public_id') from jsonb_array_elements(p_photos) x) <> v_count
     or exists (select 1 from jsonb_array_elements(p_photos) x
                where coalesce(x ->> 'public_id', '') = '' or coalesce(x ->> 'version', '') = ''
                   or coalesce(x ->> 'kind', 'event') not in ('event', 'past_edition')) then
    raise exception 'event_photos_set: each photo needs a distinct public_id, a version and a known kind' using errcode = '22023';
  end if;

  with gone as (
    delete from public.event_photo p
    where p.event_id = p_event_id
      and p.moderation_state = 'visible'
      and not exists (
        select 1 from jsonb_array_elements(p_photos) x
        where x ->> 'public_id' = p.public_id)
    returning p.public_id, p.version
  )
  select coalesce(jsonb_agg(jsonb_build_object('public_id', g.public_id, 'version', g.version)), '[]'::jsonb)
    into v_removed
  from gone g;

  insert into public.event_photo
    (event_id, public_id, version, kind, position, width, height, added_by)
  select p_event_id,
         t.x ->> 'public_id',
         t.x ->> 'version',
         coalesce(t.x ->> 'kind', 'event'),
         (t.ord - 1)::smallint,
         nullif(t.x ->> 'width', '')::integer,
         nullif(t.x ->> 'height', '')::integer,
         p_actor
  from jsonb_array_elements(p_photos) with ordinality as t(x, ord)
  on conflict (event_id, public_id) do update
    set position = excluded.position,
        kind     = excluded.kind;

  return jsonb_build_object('removed', v_removed);
end;
$$;

revoke all on function public.event_photos_set(uuid, jsonb, uuid) from public, anon, authenticated;
grant execute on function public.event_photos_set(uuid, jsonb, uuid) to service_role;

comment on function public.event_photos_set(uuid, jsonb, uuid) is
  'Replaces an event''s visible photos (max 8, in order). Service role only: @abonten/services/events/eventPhotosCore checks the caller manages the event first. Returns {removed: [{public_id, version}]}.';
