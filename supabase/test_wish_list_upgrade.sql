-- Run only on an empty disposable database with the Supabase roles present.
\set ON_ERROR_STOP on
\ir migrations/202612010001_wish_lists.sql
\ir seed.sql
\ir test_wish_lists.sql

-- Save a timed submission before migrating.
begin;
set local role anon;
select public.submit_halftime_wishlist(
  'aa000000-0000-4000-8000-000000000001',
  '{"items":[{"catalog_id":"song:Empire State of Mind","duration_seconds":800},{"catalog_id":"song:Never Change","duration_seconds":20}],"guest_ids":["solo"],"target_seconds":780,"transition_seconds":0}'
);
commit;

\ir migrations/202612010002_timing_free_wish_lists.sql

begin;
set local role anon;
do $$
declare
  token constant uuid := 'aa000000-0000-4000-8000-000000000001';
  another_token constant uuid := 'aa000000-0000-4000-8000-000000000002';
  timed constant jsonb := '{"items":[{"catalog_id":"song:Empire State of Mind","duration_seconds":800},{"catalog_id":"song:Never Change","duration_seconds":20}],"guest_ids":["solo"],"target_seconds":780,"transition_seconds":0}';
  untimed constant jsonb := '{"items":[{"catalog_id":"song:Never Change"},{"catalog_id":"song:Empire State of Mind"}],"guest_ids":["beyonce","rihanna"]}';
  receipt constant jsonb := '{"accepted":true}';
  invalid jsonb;
begin
  if public.submit_halftime_wishlist(token, timed) is distinct from receipt
    or public.submit_halftime_wishlist(another_token, timed) is distinct from receipt then
    raise exception 'The old RPC must still accept retries and new timed submissions';
  end if;
  if public.submit_halftime_wishlist_v2(token, untimed) is distinct from receipt
    or public.submit_halftime_wishlist_v2(token, untimed) is distinct from receipt then
    raise exception 'V2 must accept a timing-free submission and retry within its own token namespace';
  end if;
  begin
    perform public.submit_halftime_wishlist_v2(token, untimed || '{"nickname":"changed"}'::jsonb);
    raise exception 'A different v2 payload must not reuse an accepted token';
  exception when unique_violation then null;
  end;
  begin
    perform public.submit_halftime_wishlist(another_token, untimed);
    raise exception 'V1 must still require timing';
  exception when invalid_parameter_value then null;
  end;
  for invalid in select value from jsonb_array_elements(jsonb_build_array(
    untimed || '{"items":[]}'::jsonb,
    untimed || '{"items":[{"catalog_id":"song:unlisted"}]}'::jsonb,
    untimed || jsonb_build_object('items', (untimed->'items') || (untimed->'items')),
    untimed || jsonb_build_object('items', (select jsonb_agg(untimed->'items'->0) from generate_series(1,31))),
    jsonb_set(untimed, '{items,0,duration_seconds}', '45'),
    jsonb_set(untimed, '{items,0,position}', '3'),
    untimed || '{"items":[{}]}'::jsonb,
    untimed || '{"target_seconds":780}'::jsonb,
    untimed || '{"transition_seconds":0}'::jsonb,
    untimed || '{"guest_ids":["solo","beyonce"]}'::jsonb,
    untimed || '{"guest_ids":["beyonce","beyonce"]}'::jsonb,
    untimed || '{"guest_ids":["beyonce","rihanna","alicia-keys","kanye-west"]}'::jsonb,
    untimed || '{"guest_ids":["unlisted"]}'::jsonb,
    untimed || '{"share_publicly":"true"}'::jsonb,
    untimed || '{"moderation_status":"approved"}'::jsonb
  )) loop
    begin
      perform public.submit_halftime_wishlist_v2(another_token, invalid);
      raise exception 'Invalid v2 payload accepted: %', invalid;
    exception when invalid_parameter_value then null;
    end;
  end loop;
  begin
    perform count(*) from wishlist_private.submissions;
    raise exception 'Anonymous table read succeeded';
  exception when insufficient_privilege then null;
  end;
end;
$$;

reset role;
do $$
declare
  timed_id bigint;
  untimed_id bigint;
begin
  if (select count(*) from wishlist_private.submissions) <> 3 then
    raise exception 'Expected the historical row and one new row per format';
  end if;
  select id into strict timed_id from wishlist_private.submissions
    where token_digest = sha256(convert_to('aa000000-0000-4000-8000-000000000001', 'UTF8'))
      and target_seconds = 780 and transition_seconds = 0;
  select id into strict untimed_id from wishlist_private.submissions
    where token_digest = sha256(convert_to('wishlist:v2:aa000000-0000-4000-8000-000000000001', 'UTF8'))
      and target_seconds is null and transition_seconds is null and display_name = 'Anonymous'
      and moderation_status = 'pending' and not share_publicly;
  if (select array_agg(catalog_id order by position) from wishlist_private.submission_items where submission_id = timed_id)
      is distinct from array['song:Empire State of Mind', 'song:Never Change']
    or (select array_agg(duration_seconds order by position) from wishlist_private.submission_items where submission_id = timed_id)
      is distinct from array[800, 20]
    or (select array_agg(guest_id) from wishlist_private.submission_guests where submission_id = timed_id)
      is distinct from array['solo']
    or (select array_agg(catalog_id order by position) from wishlist_private.submission_items where submission_id = untimed_id)
      is distinct from array['song:Never Change', 'song:Empire State of Mind']
    or exists (select 1 from wishlist_private.submission_items where submission_id = untimed_id and duration_seconds is not null)
    or (select array_agg(guest_id order by guest_id) from wishlist_private.submission_guests where submission_id = untimed_id)
      is distinct from array['beyonce', 'rihanna'] then
    raise exception 'Item order, timing history, or saved guests are incorrect';
  end if;

  if exists (
    select 1 from pg_class as c join pg_namespace as n on c.relnamespace = n.oid
      where n.nspname = 'wishlist_private' and c.relkind = 'r'
        and (not c.relrowsecurity or has_table_privilege('anon', c.oid, 'SELECT, INSERT, UPDATE, DELETE')
          or has_table_privilege('authenticated', c.oid, 'SELECT, INSERT, UPDATE, DELETE'))
  ) or exists (
    select 1 from pg_proc
      where oid = 'public.submit_halftime_wishlist_v2(uuid,jsonb)'::regprocedure
        and (not prosecdef or proconfig is distinct from array['search_path=pg_catalog, pg_temp']
          or exists (select 1 from aclexplode(proacl) where grantee = 0 and privilege_type = 'EXECUTE'))
  ) or has_function_privilege('authenticated', 'public.submit_halftime_wishlist_v2(uuid,jsonb)', 'EXECUTE')
    or has_function_privilege('service_role', 'public.submit_halftime_wishlist_v2(uuid,jsonb)', 'EXECUTE') then
    raise exception 'Unexpected table or v2 function privileges';
  end if;
end;
$$;
rollback;
select 'WISHLIST V2 SQL CHECKS PASSED' as result;
