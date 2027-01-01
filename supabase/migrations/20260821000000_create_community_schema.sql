-- Base schema for a NEW HerStreet Supabase project. The later migrations build on it.
-- Reconstructed from the app and the later migrations; it is not a dump of the original project.
-- Never run it on a project that already has HerStreet data.
do $$
begin
    if to_regclass('public.reports') is not null then
        raise exception 'HerStreet tables already exist here. This migration is only for a new project.';
    end if;
end;
$$;

create type public.moderation_status_type as enum ('pending', 'approved', 'rejected', 'hidden', 'archived');
create type public.verification_status_type as enum ('unverified', 'community_confirmed', 'verified', 'disputed');
create type public.archive_status_type as enum ('active', 'archived');
create type public.report_confirmation_type as enum ('confirmed', 'changed');

create table public.report_categories (
    id uuid primary key default gen_random_uuid(),
    slug text not null unique,
    display_name text not null,
    sort_order integer not null default 0,
    is_active boolean not null default true
);

create table public.report_values (
    id uuid primary key default gen_random_uuid(),
    category_id uuid not null references public.report_categories (id),
    slug text not null unique,
    display_name text not null,
    default_ttl_hours integer not null check (default_ttl_hours > 0),
    sort_order integer not null default 0,
    is_active boolean not null default true,
    unique (id, category_id)
);

create table public.reports (
    id uuid primary key default gen_random_uuid(),
    creator_id uuid not null references auth.users (id) on delete cascade,
    category_id uuid not null,
    value_id uuid not null,
    -- Only the approximate point exists. submit_report discards the exact one.
    public_latitude double precision not null check (public_latitude between -90 and 90),
    public_longitude double precision not null check (public_longitude between -180 and 180),
    public_location_label text check (char_length(public_location_label) <= 100),
    comment text check (char_length(comment) <= 280),
    observed_at timestamptz not null,
    expires_at timestamptz not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    confidence_base numeric(3, 2) not null default 0.50 check (confidence_base between 0 and 1),
    verification_status public.verification_status_type not null default 'unverified',
    moderation_status public.moderation_status_type not null default 'pending',
    archive_status public.archive_status_type not null default 'active',
    confirmation_count integer not null default 0,
    disagreement_count integer not null default 0,
    deleted_at timestamptz,
    foreign key (value_id, category_id) references public.report_values (id, category_id)
);
create index reports_creator_idx on public.reports (creator_id, created_at desc);
create index reports_public_idx on public.reports (expires_at)
    where moderation_status = 'approved' and archive_status = 'active' and deleted_at is null;

create table public.report_confirmations (
    id uuid primary key default gen_random_uuid(),
    report_id uuid not null references public.reports (id) on delete cascade,
    user_id uuid not null references auth.users (id) on delete cascade,
    response public.report_confirmation_type not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (report_id, user_id)
);

-- Add moderators from the Supabase SQL editor; nothing in the app can write to this table.
create table public.moderators (
    user_id uuid primary key references auth.users (id) on delete cascade,
    created_at timestamptz not null default now()
);

create table public.moderation_actions (
    id uuid primary key default gen_random_uuid(),
    report_id uuid not null references public.reports (id) on delete cascade,
    moderator_id uuid references auth.users (id) on delete set null,
    action text not null,
    reason_code text,
    reason_text text,
    previous_status public.moderation_status_type,
    new_status public.moderation_status_type not null,
    created_at timestamptz not null default now()
);
create index moderation_actions_report_idx on public.moderation_actions (report_id, created_at desc);

-- Row level security: the browser may read the choices and a person's own responses. Everything else goes
-- through the functions below.
alter table public.report_categories enable row level security;
alter table public.report_values enable row level security;
alter table public.reports enable row level security;
alter table public.report_confirmations enable row level security;
alter table public.moderators enable row level security;
alter table public.moderation_actions enable row level security;

revoke all on public.report_categories, public.report_values, public.reports, public.report_confirmations,
    public.moderators, public.moderation_actions from public, anon, authenticated;
grant select on public.report_categories, public.report_values to anon, authenticated;
grant select on public.report_confirmations to authenticated;

create policy "Active categories are public" on public.report_categories
    for select to anon, authenticated using (is_active);
create policy "Active values are public" on public.report_values
    for select to anon, authenticated using (is_active);
create policy "People read their own responses" on public.report_confirmations
    for select to authenticated using (user_id = (select auth.uid()));

-- Snaps to the middle of a 0.002 degree cell (about 220 m north to south). The result is the same every time, so
-- repeated reports cannot be averaged to reveal the exact point.
create function public.approximate_coordinate(p_value double precision)
returns double precision
language sql
immutable
set search_path = public, pg_temp
as $$
    select round(((floor(p_value / 0.002) + 0.5) * 0.002)::numeric, 3)::double precision;
$$;
revoke all on function public.approximate_coordinate(double precision) from public, anon, authenticated;

create function public.is_moderator()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
    select exists (select 1 from public.moderators m where m.user_id = auth.uid());
$$;

-- Checks the choice and the time together, and returns when the observation expires.
create function public.report_expiry(p_category_id uuid, p_value_id uuid, p_observed_at timestamptz)
returns timestamptz
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
    ttl_hours integer;
    expiry timestamptz;
begin
    select v.default_ttl_hours into ttl_hours
    from public.report_values v
    join public.report_categories c on c.id = v.category_id
    where v.id = p_value_id and c.id = p_category_id and v.is_active and c.is_active;
    if not found then
        raise exception 'Choose a category and a matching observation';
    end if;
    if p_observed_at is null or p_observed_at > now() + interval '5 minutes' then
        raise exception 'The observation time cannot be in the future';
    end if;
    expiry := p_observed_at + make_interval(hours => ttl_hours);
    if expiry <= now() then
        raise exception 'This observation is too old to share';
    end if;
    return expiry;
end;
$$;
revoke all on function public.report_expiry(uuid, uuid, timestamptz) from public, anon, authenticated;

create function public.submit_report(
    p_category_id uuid,
    p_value_id uuid,
    p_latitude double precision,
    p_longitude double precision,
    p_public_location_label text default null,
    p_comment text default null,
    p_observed_at timestamptz default now()
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    requesting_user_id uuid := auth.uid();
    expiry timestamptz;
    new_report_id uuid;
begin
    if requesting_user_id is null then
        raise exception 'Sign in before submitting an observation';
    end if;
    -- "not between" is null for a missing value and false for none, so check both. NaN sorts above every number.
    if p_latitude is null or p_longitude is null
        or p_latitude not between -90 and 90 or p_longitude not between -180 and 180
    then
        raise exception 'Choose a valid location';
    end if;
    expiry := public.report_expiry(p_category_id, p_value_id, p_observed_at);

    -- One submission at a time per person, so parallel requests cannot pass the limit together.
    perform pg_advisory_xact_lock(hashtextextended(requesting_user_id::text, 0));
    if (
        select count(*) from public.reports r
        where r.creator_id = requesting_user_id and r.created_at > now() - interval '1 hour'
    ) >= 10 then
        raise exception 'You have shared many observations recently. Please try again later';
    end if;

    insert into public.reports (
        creator_id, category_id, value_id, public_latitude, public_longitude,
        public_location_label, comment, observed_at, expires_at
    )
    values (
        requesting_user_id, p_category_id, p_value_id,
        public.approximate_coordinate(p_latitude), public.approximate_coordinate(p_longitude),
        nullif(btrim(p_public_location_label), ''), nullif(btrim(p_comment), ''), p_observed_at, expiry
    )
    returning id into new_report_id;
    return new_report_id;
end;
$$;
revoke all on function public.submit_report(uuid, uuid, double precision, double precision, text, text, timestamptz)
    from public, anon;
grant execute on function public.submit_report(uuid, uuid, double precision, double precision, text, text, timestamptz)
    to authenticated;

-- Times are cut to the hour so a public report does not show exactly when someone was there.
create function public.get_public_reports()
returns table(
    id uuid,
    category_id uuid,
    category_slug text,
    category_name text,
    value_id uuid,
    observation_slug text,
    observation_name text,
    latitude double precision,
    longitude double precision,
    public_location_label text,
    comment text,
    observed_at timestamptz,
    created_at timestamptz,
    time_of_day text,
    verification_status public.verification_status_type,
    confirmation_count integer,
    disagreement_count integer,
    confidence_base numeric,
    expires_at timestamptz
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
    select
        r.id, r.category_id, c.slug, c.display_name, r.value_id, v.slug, v.display_name,
        r.public_latitude, r.public_longitude, r.public_location_label, r.comment,
        date_trunc('hour', r.observed_at), date_trunc('hour', r.created_at),
        case
            when t.local_hour >= 5 and t.local_hour < 12 then 'morning'
            when t.local_hour >= 12 and t.local_hour < 17 then 'afternoon'
            when t.local_hour >= 17 and t.local_hour < 21 then 'evening'
            else 'night'
        end,
        r.verification_status, r.confirmation_count, r.disagreement_count, r.confidence_base,
        date_trunc('hour', r.expires_at)
    from public.reports r
    join public.report_categories c on c.id = r.category_id
    join public.report_values v on v.id = r.value_id
    -- HerStreet launches in India. Change the time zone here when it covers other countries.
    cross join lateral (select extract(hour from r.observed_at at time zone 'Asia/Kolkata') as local_hour) t
    where r.moderation_status = 'approved'
      and r.archive_status = 'active'
      and r.deleted_at is null
      and r.expires_at > now()
    order by r.observed_at desc;
$$;
revoke all on function public.get_public_reports() from public;
grant execute on function public.get_public_reports() to anon, authenticated;

-- An edit can change everything a moderator approved and others confirmed, so both start again.
create function public.update_own_report(
    p_report_id uuid,
    p_category_id uuid,
    p_value_id uuid,
    p_public_location_label text,
    p_comment text,
    p_observed_at timestamptz
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    expiry timestamptz;
begin
    perform 1 from public.reports r
    where r.id = p_report_id
      and r.creator_id = auth.uid()
      and r.deleted_at is null
      and r.archive_status = 'active'
      and r.moderation_status in ('pending', 'approved')
      and r.expires_at > now()
    for update;
    if not found then
        raise exception 'This observation can no longer be edited';
    end if;
    expiry := public.report_expiry(p_category_id, p_value_id, p_observed_at);

    delete from public.report_confirmations rc where rc.report_id = p_report_id;
    update public.reports r
    set category_id = p_category_id,
        value_id = p_value_id,
        public_location_label = nullif(btrim(p_public_location_label), ''),
        comment = nullif(btrim(p_comment), ''),
        observed_at = p_observed_at,
        expires_at = expiry,
        moderation_status = 'pending',
        verification_status = 'unverified',
        updated_at = now()
    where r.id = p_report_id;
end;
$$;

create function public.delete_own_report(p_report_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
    update public.reports r
    set deleted_at = now(), archive_status = 'archived', updated_at = now()
    where r.id = p_report_id and r.creator_id = auth.uid() and r.deleted_at is null;
    if not found then
        raise exception 'This observation was not found or is already withdrawn';
    end if;
end;
$$;

create function public.moderate_report(
    p_report_id uuid,
    p_action text,
    p_reason_code text default null,
    p_reason_text text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    old_status public.moderation_status_type;
    next_status public.moderation_status_type;
begin
    if auth.uid() is null or not public.is_moderator() then
        raise exception 'Moderator permission required';
    end if;

    select r.moderation_status into old_status
    from public.reports r
    where r.id = p_report_id and r.deleted_at is null
    for update;
    if not found then
        raise exception 'This observation is no longer available';
    end if;

    next_status := case
        when p_action = 'approve' and old_status = 'pending' then 'approved'
        when p_action = 'reject' and old_status = 'pending' then 'rejected'
        when p_action = 'hide' and old_status in ('pending', 'approved') then 'hidden'
        when p_action = 'restore' and old_status in ('rejected', 'hidden', 'archived') then 'pending'
    end;
    if next_status is null then
        raise exception 'This action is not available for a % observation', old_status;
    end if;
    if p_action in ('reject', 'hide') and p_reason_code is null then
        raise exception 'Choose a reason before rejecting or hiding an observation';
    end if;

    update public.reports r set moderation_status = next_status, updated_at = now() where r.id = p_report_id;
    insert into public.moderation_actions (
        report_id, moderator_id, action, reason_code, reason_text, previous_status, new_status
    )
    values (
        p_report_id, auth.uid(), p_action, p_reason_code, nullif(btrim(p_reason_text), ''), old_status, next_status
    );
end;
$$;

create function public.prevent_self_confirmation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
    if exists (select 1 from public.reports r where r.id = new.report_id and r.creator_id = new.user_id) then
        raise exception 'You cannot respond to your own observation';
    end if;
    return new;
end;
$$;

create function public.refresh_report_confirmation_counts()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
    target_id uuid := case when tg_op = 'DELETE' then old.report_id else new.report_id end;
    confirmed integer;
    changed integer;
begin
    select count(*) filter (where rc.response = 'confirmed'), count(*) filter (where rc.response = 'changed')
    into confirmed, changed
    from public.report_confirmations rc
    where rc.report_id = target_id;

    update public.reports r
    set confirmation_count = confirmed,
        disagreement_count = changed,
        verification_status = case
            when r.verification_status = 'verified' then r.verification_status
            when changed >= 2 and changed >= confirmed then 'disputed'
            when confirmed >= 2 and confirmed > changed then 'community_confirmed'
            else 'unverified'
        end::public.verification_status_type
    where r.id = target_id;
    return null;
end;
$$;

create trigger report_confirmations_prevent_self
    before insert or update on public.report_confirmations
    for each row execute function public.prevent_self_confirmation();
create trigger report_confirmations_refresh_counts
    after insert or update or delete on public.report_confirmations
    for each row execute function public.refresh_report_confirmation_counts();

-- The app has no photo feature, but a later migration sets permissions on these two names. They only refuse.
create function public.register_report_photo(uuid, text, text, bigint, integer, integer)
returns void language plpgsql set search_path = public, pg_temp
as $$ begin raise exception 'Photos are not available'; end; $$;
create function public.moderate_report_photo(uuid, text)
returns void language plpgsql set search_path = public, pg_temp
as $$ begin raise exception 'Photos are not available'; end; $$;

-- The slugs match the lists in phaseTwoIntelligence.ts and reportIntelligence.ts; renaming one changes route scores.
insert into public.report_categories (slug, display_name, sort_order) values
    ('lighting_visibility', 'Lighting and visibility', 1),
    ('street_activity', 'Street activity', 2),
    ('transport_access', 'Transport access', 3),
    ('walking_conditions', 'Walking conditions', 4),
    ('essential_help_nearby', 'Essential help nearby', 5),
    ('public_community_places', 'Public and community places', 6);

insert into public.report_values (category_id, slug, display_name, default_ttl_hours, sort_order)
select c.id, v.slug, v.display_name, v.ttl_hours, v.sort_order
from (values
    ('lighting_visibility', 'well_lit', 'Well lit', 168, 1),
    ('lighting_visibility', 'partially_lit', 'Partially lit', 168, 2),
    ('lighting_visibility', 'poorly_lit', 'Poorly lit', 168, 3),
    ('lighting_visibility', 'clear_visibility', 'Clear visibility', 168, 4),
    ('lighting_visibility', 'obstructed_visibility', 'Obstructed visibility', 168, 5),
    ('street_activity', 'busy', 'Busy', 24, 1),
    ('street_activity', 'moderately_active', 'Moderately active', 24, 2),
    ('street_activity', 'quiet', 'Quiet', 24, 3),
    ('street_activity', 'isolated', 'Isolated', 24, 4),
    ('street_activity', 'shops_facilities_open', 'Shops or facilities open', 24, 5),
    ('transport_access', 'walkable_transport_connection', 'Walkable transport connection', 720, 1),
    ('transport_access', 'bus_availability', 'Buses available', 168, 2),
    ('transport_access', 'taxi_auto_availability', 'Taxis or autos available', 48, 3),
    ('walking_conditions', 'good_pavement', 'Good pavement', 720, 1),
    ('walking_conditions', 'broken_missing_pavement', 'Broken or missing pavement', 720, 2),
    ('walking_conditions', 'difficult_crossing', 'Difficult crossing', 720, 3),
    ('walking_conditions', 'heavy_traffic', 'Heavy traffic', 24, 4),
    ('walking_conditions', 'construction_obstruction', 'Construction or obstruction', 168, 5),
    ('essential_help_nearby', 'hospital_clinic', 'Hospital or clinic', 720, 1),
    ('essential_help_nearby', 'pharmacy', 'Pharmacy', 720, 2),
    ('essential_help_nearby', 'police_emergency_facility', 'Police or emergency facility', 720, 3),
    ('essential_help_nearby', 'petrol_station', 'Petrol station', 720, 4),
    ('public_community_places', 'park', 'Park', 720, 1),
    ('public_community_places', 'public_toilet', 'Public toilet', 720, 2),
    ('public_community_places', 'drinking_water', 'Drinking water', 720, 3),
    ('public_community_places', 'seating', 'Seating', 720, 4),
    ('public_community_places', 'place_of_worship', 'Place of worship', 720, 5)
) as v (category_slug, slug, display_name, ttl_hours, sort_order)
join public.report_categories c on c.slug = v.category_slug;
