-- Field Ops: more events with one code (docs/architecture/field-ops.md,
-- "More events with one code").
--
-- An owner who entered the consent code for one onboarding has agreed to
-- list with Abonten. The same team member may then add that owner's other
-- events for 30 days without sending a new code: an organizer who gave the
-- team two minutes once is hard to reach a second time. Each added event is
-- an onboarding of its own, reviewed by the team lead like any other, naming
-- the onboarding whose code the owner entered. It earns no commission (the
-- review leaves its rule empty), the owner is texted when it goes live, and
-- the rest of the rules are unchanged.

alter table public.fieldops_onboarding
  add column if not exists consent_from_onboarding_id uuid
    references public.fieldops_onboarding (id) on delete restrict;

comment on column public.fieldops_onboarding.consent_from_onboarding_id is
  'More events with one code: the onboarding whose consent code the owner entered. Written only by startFollowUpOnboardingCore; such a row is an event whose owner is already verified, and it earns no commission.';

alter table public.fieldops_onboarding
  drop constraint if exists fieldops_onboarding_follow_up_shape;
alter table public.fieldops_onboarding
  add constraint fieldops_onboarding_follow_up_shape check (
    consent_from_onboarding_id is null
    or (kind = 'event'
        and owner_user_id is not null
        and owner_phone_verified_at is not null
        and consent_from_onboarding_id <> id)
  );

-- One live onboarding per owner per campaign, as before, except the events
-- added under that owner's code.
drop index if exists public.fieldops_onboarding_owner_once_per_campaign;
create unique index fieldops_onboarding_owner_once_per_campaign
  on public.fieldops_onboarding (campaign_id, owner_user_id)
  where owner_user_id is not null
    and status not in ('rejected', 'withdrawn')
    and owner_duplicate_waived_by is null
    and consent_from_onboarding_id is null;

create index if not exists idx_fieldops_onboarding_consent_from
  on public.fieldops_onboarding (consent_from_onboarding_id)
  where consent_from_onboarding_id is not null;
