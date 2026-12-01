begin;

-- The v1 RPC still writes validated times. The v2 RPC leaves these columns null.
alter table wishlist_private.submissions
  alter column target_seconds drop not null,
  alter column transition_seconds drop not null,
  add constraint submission_timing_pair check (
    (target_seconds is null) = (transition_seconds is null)
  );

alter table wishlist_private.submission_items
  alter column duration_seconds drop not null;

create function public.submit_halftime_wishlist_v2(p_token uuid, p_payload jsonb)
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
  if (p_payload - array['items', 'guest_ids', 'nickname', 'share_publicly']) <> '{}'::jsonb
    or not (p_payload ?& array['items', 'guest_ids']) then
    raise exception using errcode = '22023', message = 'The submission fields are invalid.';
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
    raise exception using errcode = '22023', message = 'Expected lists of songs or mixes and guests.';
  end if;
  if jsonb_array_length(p_payload->'items') not between 1 and 30
    or jsonb_array_length(p_payload->'guest_ids') > 3 then
    raise exception using errcode = '22023', message = 'Choose 1 to 30 songs or mixes and up to three guests.';
  end if;

  for item in select value from jsonb_array_elements(p_payload->'items') loop
    if jsonb_typeof(item) <> 'object' then
      raise exception using errcode = '22023', message = 'Each song or mix must be an object.';
    end if;
    if (item - 'catalog_id') <> '{}'::jsonb
      or jsonb_typeof(item->'catalog_id') is distinct from 'string' then
      raise exception using errcode = '22023', message = 'The song or mix fields are invalid.';
    end if;
    selected_id := item->>'catalog_id';
    if selected_id = any(catalog_ids) or not exists (
      select 1 from wishlist_private.catalog as c where c.id = selected_id
    ) then
      raise exception using errcode = '22023', message = 'A song or mix is repeated or outside the catalog.';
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

  -- Separate v2 retries from v1 even if the same UUID is reused.
  token_hash := sha256(convert_to('wishlist:v2:' || p_token::text, 'UTF8'));
  payload_hash := sha256(convert_to(p_payload::text, 'UTF8'));
  insert into wishlist_private.submissions
    (token_digest, payload_digest, nickname, share_publicly)
  values (
    token_hash, payload_hash, nullif(btrim(p_payload->>'nickname'), ''),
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

  insert into wishlist_private.submission_items (submission_id, position, catalog_id)
    select submission_id, ordinality::integer, value->>'catalog_id'
    from jsonb_array_elements(p_payload->'items') with ordinality;
  insert into wishlist_private.submission_guests (submission_id, guest_id)
    select submission_id, value from unnest(guest_ids) as choices(value);

  return jsonb_build_object('accepted', true);
end;
$$;

revoke all on function public.submit_halftime_wishlist_v2(uuid, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.submit_halftime_wishlist_v2(uuid, jsonb) to anon;

notify pgrst, 'reload schema';

commit;
