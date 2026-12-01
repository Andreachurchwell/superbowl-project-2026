begin;

alter table wishlist_private.submissions
  add column public_id uuid not null default gen_random_uuid() unique,
  add column approved_at timestamptz,
  drop constraint submissions_moderation_status_check,
  add constraint submissions_moderation_status_check
    check (moderation_status in ('pending', 'approved', 'rejected', 'hidden'));

-- Keep any existing approvals eligible. Before this migration they had no approval timestamp.
update wishlist_private.submissions
set approved_at = created_at
where moderation_status = 'approved';

alter table wishlist_private.submissions
  add constraint submissions_approval_timestamp_check
    check (moderation_status <> 'approved' or approved_at is not null);

create index submissions_community_order
  on wishlist_private.submissions (approved_at desc, public_id desc)
  where share_publicly and moderation_status = 'approved';
create index submissions_moderation_queue_order
  on wishlist_private.submissions (moderation_status, created_at desc, public_id desc)
  where share_publicly;

-- Managed only by a project operator in SQL Editor. No API grants or write policy.
create table wishlist_private.community_owner (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null references auth.users (id) on delete cascade
);
alter table wishlist_private.community_owner enable row level security;
revoke all on wishlist_private.community_owner from public, anon, authenticated, service_role;

create function wishlist_private.community_display_text(p_text text)
returns text
language sql
immutable
set search_path = pg_catalog, pg_temp
as $$
  select regexp_replace(
    regexp_replace(translate(normalize(p_text, NFC), U&'\200B\200C\200D\200E\200F\202A\202B\202C\202D\202E\2066\2067\2068\2069\FEFF', ''), '[[:cntrl:]]', '', 'g'),
    '\mnigg(a|as|az|er|ers)\M', 'N****', 'gi'
  );
$$;

create function wishlist_private.community_guest_label(p_guest text)
returns text
language sql
immutable
set search_path = pg_catalog, pg_temp
as $$
  select case p_guest
    when 'beyonce' then U&'Beyonc\00E9'
    when 'rihanna' then 'Rihanna'
    when 'alicia-keys' then 'Alicia Keys'
    when 'kanye-west' then 'Kanye West'
    when 'pharrell-williams' then 'Pharrell Williams'
    when 'justin-timberlake' then 'Justin Timberlake'
    when 'someone-else' then 'Someone else'
    when 'solo' then U&'Solo show\2014no guests'
  end;
$$;

create function wishlist_private.require_community_owner()
returns void
language plpgsql
stable
set search_path = pg_catalog, pg_temp
as $$
begin
  if not exists (
    select 1 from wishlist_private.community_owner as o where o.user_id = auth.uid()
  ) then
    raise exception using errcode = '42501', message = 'Owner access is required.';
  end if;
end;
$$;

-- Called only by the guarded wrappers below. The owner view sees the submitted
-- nickname as plain text for review. Public output uses a separate display value.
create function wishlist_private.community_page(
  p_status text, p_owner_view boolean, p_before_at timestamptz, p_before_id uuid, p_limit integer
)
returns jsonb
language plpgsql
stable
set search_path = pg_catalog, pg_temp
as $$
begin
  if p_limit is null or p_limit not between 1 and 12
    or (p_before_at is null) <> (p_before_id is null) then
    raise exception using errcode = '22023', message = 'Invalid page size or cursor.';
  end if;

  return (
    with candidates as (
      select s.id, s.public_id, s.display_name, s.created_at as sort_at
      from wishlist_private.submissions as s
      where p_owner_view and s.share_publicly and s.moderation_status = p_status
        and (p_before_at is null or (s.created_at, s.public_id) < (p_before_at, p_before_id))
      union all
      select s.id, s.public_id, s.display_name, s.approved_at as sort_at
      from wishlist_private.submissions as s
      where not p_owner_view and s.share_publicly and s.moderation_status = 'approved'
        and (p_before_at is null or (s.approved_at, s.public_id) < (p_before_at, p_before_id))
    ), fetched as materialized (
      select * from candidates order by sort_at desc, public_id desc limit p_limit + 1
    ), page as materialized (
      select * from fetched order by sort_at desc, public_id desc limit p_limit
    )
    select jsonb_build_object(
      'entries', coalesce((
        select jsonb_agg(jsonb_build_object(
          'public_id', p.public_id,
          'nickname', case when p_owner_view then p.display_name
            else coalesce(nullif(btrim(wishlist_private.community_display_text(
              translate(normalize(p.display_name, NFKC), '<>', '')
            )), ''), 'Anonymous') end,
          'items', (
            select jsonb_agg(jsonb_build_object(
              'title', wishlist_private.community_display_text(substr(c.id, length(c.kind) + 2)),
              'kind', c.kind
            ) order by i.position)
            from wishlist_private.submission_items as i
            join wishlist_private.catalog as c on c.id = i.catalog_id
            where i.submission_id = p.id
          ),
          'guests', coalesce((
            select jsonb_agg(wishlist_private.community_guest_label(g.guest_id) order by g.guest_id)
            from wishlist_private.submission_guests as g
            where g.submission_id = p.id and wishlist_private.community_guest_label(g.guest_id) is not null
          ), '[]'::jsonb)
        ) order by p.sort_at desc, p.public_id desc) from page as p
      ), '[]'::jsonb),
      'next_cursor', case when (select count(*) from fetched) > p_limit then (
        select jsonb_build_object('at', p.sort_at, 'id', p.public_id)
        from page as p order by p.sort_at, p.public_id limit 1
      ) end
    )
  );
end;
$$;

create function public.list_halftime_community(
  p_before_at timestamptz default null, p_before_id uuid default null, p_limit integer default 6
)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select wishlist_private.community_page('approved', false, p_before_at, p_before_id, p_limit);
$$;

create function public.halftime_crowd_favorites()
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  with eligible as materialized (
    select s.id from wishlist_private.submissions as s
    where s.share_publicly and s.moderation_status = 'approved'
  ), totals as (
    select count(*) as total from eligible
  ), choices as (
    select c.kind, c.id, wishlist_private.community_display_text(substr(c.id, length(c.kind) + 2)) as label,
      count(distinct i.submission_id) as selections
    from eligible as e
    join wishlist_private.submission_items as i on i.submission_id = e.id
    join wishlist_private.catalog as c on c.id = i.catalog_id
    group by c.kind, c.id
    union all
    select 'guest', g.guest_id, wishlist_private.community_guest_label(g.guest_id), count(distinct g.submission_id)
    from eligible as e join wishlist_private.submission_guests as g on g.submission_id = e.id
    where wishlist_private.community_guest_label(g.guest_id) is not null
    group by g.guest_id
  ), summaries as (
    select c.kind, jsonb_agg(jsonb_build_object(
      'label', c.label, 'count', c.selections,
      'percentage', round(100.0 * c.selections / nullif(t.total, 0), 1)
    ) order by c.selections desc, c.label, c.id) as options
    from choices as c cross join totals as t
    group by c.kind
  )
  select jsonb_build_object(
    'total', t.total,
    'songs', coalesce((select s.options from summaries as s where s.kind = 'song'), '[]'::jsonb),
    'mixes', coalesce((select s.options from summaries as s where s.kind = 'mix'), '[]'::jsonb),
    'guests', coalesce((select s.options from summaries as s where s.kind = 'guest'), '[]'::jsonb)
  ) from totals as t;
$$;

create function public.list_halftime_moderation(
  p_status text default 'pending', p_before_at timestamptz default null,
  p_before_id uuid default null, p_limit integer default 6
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform wishlist_private.require_community_owner();
  if p_status is null or p_status not in ('pending', 'approved') then
    raise exception using errcode = '22023', message = 'Invalid moderation queue.';
  end if;
  return wishlist_private.community_page(p_status, true, p_before_at, p_before_id, p_limit);
end;
$$;

create function public.moderate_halftime_wishlist(p_public_id uuid, p_action text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform wishlist_private.require_community_owner();
  if p_action is null or p_action not in ('approve', 'reject', 'hide') then
    raise exception using errcode = '22023', message = 'Invalid moderation action.';
  end if;
  update wishlist_private.submissions as s
  set moderation_status = case p_action when 'approve' then 'approved'
    when 'reject' then 'rejected' else 'hidden' end,
    approved_at = case when p_action = 'approve' then clock_timestamp() else s.approved_at end
  where s.public_id = p_public_id and s.share_publicly
    and ((s.moderation_status = 'pending' and p_action in ('approve', 'reject'))
      or (s.moderation_status = 'approved' and p_action in ('hide', 'reject')));
  if not found then
    raise exception using errcode = '22023', message = 'The wish list cannot move to that state. Refresh the queue.';
  end if;
  return jsonb_build_object('updated', true);
end;
$$;

revoke all on function wishlist_private.community_display_text(text),
  wishlist_private.community_guest_label(text), wishlist_private.require_community_owner(),
  wishlist_private.community_page(text, boolean, timestamptz, uuid, integer)
  from public, anon, authenticated, service_role;

revoke all on function public.list_halftime_community(timestamptz, uuid, integer),
  public.halftime_crowd_favorites(), public.list_halftime_moderation(text, timestamptz, uuid, integer),
  public.moderate_halftime_wishlist(uuid, text)
  from public, anon, authenticated, service_role;

grant execute on function public.list_halftime_community(timestamptz, uuid, integer),
  public.halftime_crowd_favorites() to anon, authenticated;
grant execute on function public.list_halftime_moderation(text, timestamptz, uuid, integer),
  public.moderate_halftime_wishlist(uuid, text) to authenticated;

notify pgrst, 'reload schema';

commit;
