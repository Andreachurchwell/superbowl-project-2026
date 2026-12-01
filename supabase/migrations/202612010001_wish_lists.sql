begin;

create schema wishlist_private;
revoke all on schema wishlist_private from public, anon, authenticated, service_role;

create table wishlist_private.catalog (
  id text primary key,
  kind text not null check (kind in ('song', 'mix')),
  check (left(id, length(kind) + 1) = kind || ':' and length(id) > length(kind) + 1)
);

create table wishlist_private.guests (
  id text primary key
);

create table wishlist_private.submissions (
  id bigint generated always as identity primary key,
  token_digest bytea not null unique,
  payload_digest bytea not null,
  nickname text check (char_length(nickname) between 1 and 30),
  display_name text generated always as (coalesce(nickname, 'Anonymous')) stored,
  target_seconds integer not null check (target_seconds between 1 and 7200),
  transition_seconds integer not null check (transition_seconds between 0 and 3600),
  share_publicly boolean not null default false,
  moderation_status text not null default 'pending' check (moderation_status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

create table wishlist_private.submission_items (
  submission_id bigint not null references wishlist_private.submissions (id) on delete cascade,
  position integer not null check (position between 1 and 30),
  catalog_id text not null references wishlist_private.catalog (id),
  duration_seconds integer not null check (duration_seconds between 1 and 1800),
  primary key (submission_id, position),
  unique (submission_id, catalog_id)
);

create table wishlist_private.submission_guests (
  submission_id bigint not null references wishlist_private.submissions (id) on delete cascade,
  guest_id text not null references wishlist_private.guests (id),
  primary key (submission_id, guest_id)
);

alter table wishlist_private.catalog enable row level security;
alter table wishlist_private.guests enable row level security;
alter table wishlist_private.submissions enable row level security;
alter table wishlist_private.submission_items enable row level security;
alter table wishlist_private.submission_guests enable row level security;

revoke all on all tables in schema wishlist_private from public, anon, authenticated, service_role;
revoke all on all sequences in schema wishlist_private from public, anon, authenticated, service_role;

create function wishlist_private.valid_seconds(value jsonb, minimum integer, maximum integer)
returns boolean
language sql
immutable
set search_path = pg_catalog, pg_temp
as $$
  select case
    when jsonb_typeof(value) = 'number' and value::text ~ '^[0-9]{1,4}$'
      then value::text::integer between minimum and maximum
    else false
  end;
$$;

revoke all on function wishlist_private.valid_seconds(jsonb, integer, integer)
from public, anon, authenticated, service_role;

create function public.submit_halftime_wishlist(p_token uuid, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  item jsonb;
  guest jsonb;
  catalog_ids text[] := array[]::text[];
  guest_ids text[] := array[]::text[];
  selected_id text;
  submission_id bigint;
  token_hash bytea;
  payload_hash bytea;
  existing_hash bytea;
begin
  if p_token is null or p_token::text !~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
    raise exception using errcode = '22023', message = 'A valid submission token is required.';
  end if;
  if jsonb_typeof(p_payload) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'Expected a submission object.';
  end if;
  if (p_payload - array['items', 'guest_ids', 'nickname', 'target_seconds', 'transition_seconds', 'share_publicly']) <> '{}'::jsonb
    or not (p_payload ?& array['items', 'guest_ids', 'target_seconds', 'transition_seconds']) then
    raise exception using errcode = '22023', message = 'The submission fields are invalid.';
  end if;

  if not wishlist_private.valid_seconds(p_payload->'target_seconds', 1, 7200)
    or not wishlist_private.valid_seconds(p_payload->'transition_seconds', 0, 3600) then
    raise exception using errcode = '22023', message = 'The target or transition allowance is out of range.';
  end if;
  if p_payload ? 'nickname' and (
    jsonb_typeof(p_payload->'nickname') not in ('string', 'null')
    or char_length(p_payload->>'nickname') > 30
  ) then
    raise exception using errcode = '22023', message = 'The nickname must be text of at most 30 characters.';
  end if;
  if p_payload ? 'share_publicly' and jsonb_typeof(p_payload->'share_publicly') <> 'boolean' then
    raise exception using errcode = '22023', message = 'The sharing choice must be true or false.';
  end if;
  if jsonb_typeof(p_payload->'items') <> 'array' or jsonb_typeof(p_payload->'guest_ids') <> 'array' then
    raise exception using errcode = '22023', message = 'Expected lists of segments and guests.';
  end if;
  if jsonb_array_length(p_payload->'items') not between 1 and 30
    or jsonb_array_length(p_payload->'guest_ids') > 3 then
    raise exception using errcode = '22023', message = 'Choose 1 to 30 segments and up to three guests.';
  end if;

  for item in select value from jsonb_array_elements(p_payload->'items') loop
    if jsonb_typeof(item) <> 'object' then
      raise exception using errcode = '22023', message = 'Each segment must be an object.';
    end if;
    if (item - array['catalog_id', 'duration_seconds']) <> '{}'::jsonb
      or jsonb_typeof(item->'catalog_id') is distinct from 'string'
      or not wishlist_private.valid_seconds(item->'duration_seconds', 1, 1800) then
      raise exception using errcode = '22023', message = 'The segment fields or duration are invalid.';
    end if;
    selected_id := item->>'catalog_id';
    if selected_id = any(catalog_ids) or not exists (
      select 1 from wishlist_private.catalog as c where c.id = selected_id
    ) then
      raise exception using errcode = '22023', message = 'A segment is repeated or outside the catalog.';
    end if;
    catalog_ids := array_append(catalog_ids, selected_id);
  end loop;

  for guest in select value from jsonb_array_elements(p_payload->'guest_ids') loop
    if jsonb_typeof(guest) <> 'string' then
      raise exception using errcode = '22023', message = 'Each guest ID must be text.';
    end if;
    selected_id := guest #>> '{}';
    if selected_id = any(guest_ids) or not exists (
      select 1 from wishlist_private.guests as g where g.id = selected_id
    ) then
      raise exception using errcode = '22023', message = 'A guest is repeated or outside the guest list.';
    end if;
    guest_ids := array_append(guest_ids, selected_id);
  end loop;
  if 'solo' = any(guest_ids) and cardinality(guest_ids) <> 1 then
    raise exception using errcode = '22023', message = 'Solo show must be the only guest choice.';
  end if;

  token_hash := sha256(convert_to(p_token::text, 'UTF8'));
  payload_hash := sha256(convert_to(p_payload::text, 'UTF8'));
  insert into wishlist_private.submissions
    (token_digest, payload_digest, nickname, target_seconds, transition_seconds, share_publicly)
  values (
    token_hash, payload_hash, nullif(btrim(p_payload->>'nickname'), ''),
    (p_payload->>'target_seconds')::integer, (p_payload->>'transition_seconds')::integer,
    coalesce((p_payload->>'share_publicly')::boolean, false)
  )
  on conflict (token_digest) do nothing
  returning id into submission_id;

  if submission_id is null then
    select s.payload_digest into existing_hash from wishlist_private.submissions as s where s.token_digest = token_hash;
    if existing_hash is distinct from payload_hash then
      raise exception using errcode = '23505', message = 'This submission token belongs to a different wish list.';
    end if;
    return jsonb_build_object('accepted', true);
  end if;

  insert into wishlist_private.submission_items (submission_id, position, catalog_id, duration_seconds)
    select submission_id, ordinality::integer, value->>'catalog_id', (value->>'duration_seconds')::integer
    from jsonb_array_elements(p_payload->'items') with ordinality;
  insert into wishlist_private.submission_guests (submission_id, guest_id)
    select submission_id, value from unnest(guest_ids) as choices(value);

  return jsonb_build_object('accepted', true);
end;
$$;

revoke all on function public.submit_halftime_wishlist(uuid, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.submit_halftime_wishlist(uuid, jsonb) to anon;

commit;
