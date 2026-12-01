-- Run only in a disposable database after the migration and seed.
begin;
set local role anon;

do $$
declare
  token uuid := 'aa000000-0000-4000-8000-000000000001';
  payload jsonb := '{"items":[{"catalog_id":"song:Empire State of Mind","duration_seconds":800},{"catalog_id":"song:Never Change","duration_seconds":20}],"guest_ids":["solo"],"target_seconds":780,"transition_seconds":0}';
  invalid jsonb;
begin
  if public.submit_halftime_wishlist(token, payload) is distinct from '{"accepted":true}'::jsonb
    or public.submit_halftime_wishlist(token, payload) is distinct from '{"accepted":true}'::jsonb then
    raise exception 'Expected the same minimal receipt on retry';
  end if;
  begin
    perform public.submit_halftime_wishlist(token, payload || '{"nickname":"changed"}'::jsonb);
    raise exception 'Expected changed payload to fail with the same token';
  exception when unique_violation then null;
  end;
  for invalid in select value from jsonb_array_elements(jsonb_build_array(
    payload || '{"items":[]}'::jsonb,
    payload || '{"items":[{"catalog_id":"song:unlisted","duration_seconds":20}]}'::jsonb,
    payload || jsonb_build_object('items', (payload->'items') || (payload->'items')),
    payload || jsonb_build_object('items', (select jsonb_agg(payload->'items'->0) from generate_series(1,31))),
    jsonb_set(payload, '{items,0,duration_seconds}', '1.5'),
    jsonb_set(payload, '{items,0,duration_seconds}', '1801'),
    jsonb_set(payload, '{items,0,duration_seconds}', '0'),
    jsonb_set(payload, '{items,0,position}', '3'),
    payload || '{"target_seconds":7201}'::jsonb,
    payload || '{"transition_seconds":-1}'::jsonb,
    payload || '{"guest_ids":["solo","beyonce"]}'::jsonb,
    payload || '{"guest_ids":["beyonce","beyonce"]}'::jsonb,
    payload || '{"guest_ids":["beyonce","rihanna","alicia-keys","kanye-west"]}'::jsonb,
    payload || '{"guest_ids":["unlisted"]}'::jsonb,
    payload || jsonb_build_object('nickname', repeat('a',31)),
    payload || '{"share_publicly":"true"}'::jsonb,
    payload || '{"moderation_status":"approved"}'::jsonb
  )) loop
    begin
      perform public.submit_halftime_wishlist('aa000000-0000-4000-8000-000000000002', invalid);
      raise exception 'Expected invalid payload to fail';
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
begin
  if (select count(*) from wishlist_private.submissions) <> 1
    or (select array_agg(catalog_id order by position) from wishlist_private.submission_items)
      is distinct from array['song:Empire State of Mind', 'song:Never Change']
    or (select array_agg(duration_seconds order by position) from wishlist_private.submission_items)
      is distinct from array[800, 20]
    or (select array_agg(guest_id) from wishlist_private.submission_guests) is distinct from array['solo']
    or not exists (select 1 from wishlist_private.submissions
      where nickname is null and display_name = 'Anonymous' and moderation_status = 'pending'
        and not share_publicly and length(token_digest) = 32) then
    raise exception 'Stored submission, order, defaults, or retry count are incorrect';
  end if;
  if exists (
    select 1 from pg_class as c join pg_namespace as n on c.relnamespace = n.oid
      where n.nspname = 'wishlist_private' and c.relkind = 'r'
        and (not c.relrowsecurity or has_table_privilege('anon', c.oid, 'SELECT, INSERT, UPDATE, DELETE')
          or has_table_privilege('authenticated', c.oid, 'SELECT, INSERT, UPDATE, DELETE'))
  ) or has_function_privilege('authenticated', 'public.submit_halftime_wishlist(uuid,jsonb)', 'EXECUTE') then
    raise exception 'Unexpected table or function permissions';
  end if;
end;
$$;
rollback;
select 'WISHLIST SQL CHECKS PASSED' as result;
