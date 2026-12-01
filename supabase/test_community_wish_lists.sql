-- Run only in an empty disposable PostgreSQL database.
\set ON_ERROR_STOP on

-- Simulate only the DB identity plumbing of Supabase Auth. This is not an Auth server test.
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid
  language sql stable set search_path = pg_catalog, pg_temp
  as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

\ir test_wish_list_upgrade.sql

insert into auth.users (id) values
  ('00000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000002');

begin;
set local role anon;
select public.submit_halftime_wishlist_v2(
  'bb000000-0000-4000-8000-000000000001',
  '{"items":[{"catalog_id":"song:Never Change"}],"guest_ids":[]}'
);
select public.submit_halftime_wishlist(
  'bb000000-0000-4000-8000-000000000002',
  '{"items":[{"catalog_id":"song:Never Change","duration_seconds":45}],"guest_ids":["rihanna"],"target_seconds":780,"transition_seconds":0,"share_publicly":true}'
);
select public.submit_halftime_wishlist_v2(
  'bb000000-0000-4000-8000-000000000003',
  jsonb_build_object(
    'items', jsonb_build_array(
      jsonb_build_object('catalog_id', 'mix:U Remind Me / The Next Episode / One More Chance'),
      jsonb_build_object('catalog_id', 'song:Empire State of Mind'),
      jsonb_build_object('catalog_id', 'song:Never Change')
    ), 'guest_ids', '[]'::jsonb,
    'nickname', '<Ni' || U&'\200B' || 'gga>', 'share_publicly', true
  )
);
select public.submit_halftime_wishlist_v2(
  'bb000000-0000-4000-8000-000000000004',
  '{"items":[{"catalog_id":"song:Empire State of Mind"}],"guest_ids":["solo"],"share_publicly":true}'
);
commit;

-- A preexisting approved private row must still stay private.
update wishlist_private.submissions set moderation_status = 'approved' where target_seconds = 780 and not share_publicly;

\ir migrations/202612010003_community_wish_lists.sql

insert into wishlist_private.community_owner (user_id) values ('00000000-0000-4000-8000-000000000001');
select set_config('test.pending_id', (select public_id::text from wishlist_private.submissions
  where token_digest = sha256(convert_to('bb000000-0000-4000-8000-000000000002', 'UTF8'))), false);
select set_config('test.censored_id', (select public_id::text from wishlist_private.submissions
  where token_digest = sha256(convert_to('wishlist:v2:bb000000-0000-4000-8000-000000000003', 'UTF8'))), false);
select set_config('test.reject_id', (select public_id::text from wishlist_private.submissions
  where token_digest = sha256(convert_to('wishlist:v2:bb000000-0000-4000-8000-000000000004', 'UTF8'))), false);
select set_config('test.private_id', (select public_id::text from wishlist_private.submissions
  where token_digest = sha256(convert_to('wishlist:v2:bb000000-0000-4000-8000-000000000001', 'UTF8'))), false);

begin;
set local role anon;
do $$
begin
  if public.list_halftime_community() is distinct from '{"entries":[],"next_cursor":null}'::jsonb
    or public.halftime_crowd_favorites() is distinct from '{"total":0,"songs":[],"mixes":[],"guests":[]}'::jsonb then
    raise exception 'The public responses must be empty before public approvals';
  end if;
  begin
    perform * from wishlist_private.submissions;
    raise exception 'Anonymous table read allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.list_halftime_moderation();
    raise exception 'Anonymous moderation read allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.moderate_halftime_wishlist(current_setting('test.pending_id')::uuid, 'approve');
    raise exception 'Anonymous moderation write allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.submit_halftime_wishlist_v2('bb000000-0000-4000-8000-000000000005',
      '{"items":[{"catalog_id":"song:Never Change"},{"catalog_id":"song:Never Change"}],"guest_ids":[],"share_publicly":true}');
    raise exception 'Duplicate song accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.submit_halftime_wishlist_v2('bb000000-0000-4000-8000-000000000005',
      '{"items":[{"catalog_id":"song:Never Change"}],"guest_ids":["rihanna","rihanna"],"share_publicly":true}');
    raise exception 'Duplicate guest accepted';
  exception when invalid_parameter_value then null;
  end;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
do $$
begin
  begin
    perform public.list_halftime_moderation();
    raise exception 'Non-owner moderation read allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.moderate_halftime_wishlist(current_setting('test.pending_id')::uuid, 'approve');
    raise exception 'Non-owner moderation write allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into wishlist_private.community_owner (user_id) values (auth.uid());
    raise exception 'Client owner write allowed';
  exception when insufficient_privilege then null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
do $$
begin
  if jsonb_array_length(public.list_halftime_moderation()->'entries') <> 3 then
    raise exception 'Owner queue must include pending public opt-ins only';
  end if;
  begin
    perform public.moderate_halftime_wishlist(current_setting('test.private_id')::uuid, 'approve');
    raise exception 'Owner must not be able to publish a private submission';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.moderate_halftime_wishlist(current_setting('test.pending_id')::uuid, 'hide');
    raise exception 'Owner must not be able to hide a pending submission';
  exception when invalid_parameter_value then null;
  end;
  if public.moderate_halftime_wishlist(current_setting('test.pending_id')::uuid, 'approve') <> '{"updated":true}'::jsonb
    or public.moderate_halftime_wishlist(current_setting('test.censored_id')::uuid, 'approve') <> '{"updated":true}'::jsonb
    or public.moderate_halftime_wishlist(current_setting('test.reject_id')::uuid, 'approve') <> '{"updated":true}'::jsonb then
    raise exception 'Owner approval receipt missing';
  end if;
  if public.moderate_halftime_wishlist(current_setting('test.reject_id')::uuid, 'reject') <> '{"updated":true}'::jsonb then
    raise exception 'Owner rejection receipt missing';
  end if;
end;
$$;

reset role;
-- Equal timestamps deliberately exercise the unique cursor tie-breaker.
update wishlist_private.submissions set approved_at = '2026-12-01 12:00:00+00'
  where share_publicly and moderation_status = 'approved';

set local role anon;
do $$
declare
  first_page jsonb := public.list_halftime_community(p_limit := 1);
  cursor_data jsonb := first_page->'next_cursor';
  second_page jsonb := public.list_halftime_community((cursor_data->>'at')::timestamptz, (cursor_data->>'id')::uuid, 1);
  censored jsonb;
  favorites jsonb := public.halftime_crowd_favorites();
begin
  if jsonb_array_length(first_page->'entries') <> 1 or jsonb_array_length(second_page->'entries') <> 1
    or second_page->'next_cursor' is distinct from 'null'::jsonb
    or first_page->'entries'->0->>'public_id' = second_page->'entries'->0->>'public_id' then
    raise exception 'Expected stable pagination when approval timestamps tie';
  end if;
  select value into strict censored from jsonb_array_elements((first_page->'entries') || (second_page->'entries'))
    where value->>'public_id' = current_setting('test.censored_id');
  if censored is distinct from jsonb_build_object(
    'public_id', current_setting('test.censored_id'), 'nickname', 'N****',
    'items', '[{"title":"U Remind Me / The Next Episode / One More Chance","kind":"mix"},{"title":"Empire State of Mind","kind":"song"},{"title":"Never Change","kind":"song"}]'::jsonb,
    'guests', '[]'::jsonb
  ) then
    raise exception 'Public fields, ordering or censorship failed';
  end if;
  if favorites is distinct from '{
    "total":2,
    "songs":[{"label":"Never Change","count":2,"percentage":100.0},{"label":"Empire State of Mind","count":1,"percentage":50.0}],
    "mixes":[{"label":"U Remind Me / The Next Episode / One More Chance","count":1,"percentage":50.0}],
    "guests":[{"label":"Rihanna","count":1,"percentage":50.0}]
  }'::jsonb then
    raise exception 'Crowd counts or denominator are incorrect: %', favorites;
  end if;
  begin
    perform public.list_halftime_community(p_limit := 100);
    raise exception 'Oversized public page allowed';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.list_halftime_community(p_before_id := (cursor_data->>'id')::uuid);
    raise exception 'Partial cursor allowed';
  exception when invalid_parameter_value then null;
  end;
end;
$$;

set local role authenticated;
select public.moderate_halftime_wishlist(current_setting('test.pending_id')::uuid, 'hide');

set local role anon;
do $$
declare
  favorites jsonb := public.halftime_crowd_favorites();
begin
  if jsonb_array_length(public.list_halftime_community()->'entries') <> 1
    or public.list_halftime_community()->'entries'->0->>'public_id' is distinct from current_setting('test.censored_id')
    or favorites->>'total' is distinct from '1' or favorites->'guests' is distinct from '[]'::jsonb
    or favorites->'songs' is distinct from '[
      {"label":"Empire State of Mind","count":1,"percentage":100.0},
      {"label":"Never Change","count":1,"percentage":100.0}
    ]'::jsonb then
    raise exception 'Hidden list was retained or tied counts and empty guests are incorrect';
  end if;
  perform public.submit_halftime_wishlist(
    'bb000000-0000-4000-8000-000000000002',
    '{"items":[{"catalog_id":"song:Never Change","duration_seconds":45}],"guest_ids":["rihanna"],"target_seconds":780,"transition_seconds":0,"share_publicly":true}'
  );
  perform public.submit_halftime_wishlist_v2(
    'bb000000-0000-4000-8000-000000000001',
    '{"items":[{"catalog_id":"song:Never Change"}],"guest_ids":[]}'
  );
  if public.submit_halftime_wishlist_v2('bb000000-0000-4000-8000-000000000006',
    '{"items":[{"catalog_id":"song:Never Change"}],"guest_ids":[]}')
      is distinct from '{"accepted":true}'::jsonb then
    raise exception 'New submissions must still work after the migration';
  end if;
end;
$$;

reset role;
do $$
begin
  if (select count(*) from wishlist_private.submissions) <> 6
    or not exists (
      select 1 from wishlist_private.submissions as s
      join wishlist_private.submission_items as i on i.submission_id = s.id and i.position = 1
      where s.public_id::text = current_setting('test.pending_id') and s.moderation_status = 'hidden'
        and s.target_seconds = 780 and s.transition_seconds = 0 and i.duration_seconds = 45
    )
    or not exists (
      select 1 from wishlist_private.submissions as s
      join wishlist_private.submission_items as i on i.submission_id = s.id and i.position = 1
      where s.public_id::text = current_setting('test.private_id') and not s.share_publicly
        and s.target_seconds is null and i.duration_seconds is null
    )
    or exists (
      select 1 from pg_class as c join pg_namespace as n on n.oid = c.relnamespace
      where n.nspname = 'wishlist_private' and c.relkind = 'r'
        and (not c.relrowsecurity or has_table_privilege('anon', c.oid, 'SELECT, INSERT, UPDATE, DELETE')
          or has_table_privilege('authenticated', c.oid, 'SELECT, INSERT, UPDATE, DELETE'))
    ) then
    raise exception 'Submission history, deduplication or private access controls changed';
  end if;
end;
$$;
rollback;
select 'COMMUNITY SQL CHECKS PASSED' as result;
