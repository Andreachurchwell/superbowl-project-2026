# Wish list setup

The hosted project already accepts timed and timing-free submissions. The community upgrade adds public browsing, audience totals, and owner moderation while preserving the working submission flow.

## Upgrade an existing project

In Supabase **SQL Editor**, run the entire [community migration](migrations/202612010003_community_wish_lists.sql) in a new query. It runs after the original and timing-free migrations. Existing projects keep their current catalog, submissions, and sharing choices.

## Set up a fresh project

1. In Supabase **SQL Editor**, run the [original wish list migration](migrations/202612010001_wish_lists.sql).
2. Run the [catalog seed](seed.sql) in a separate query.
3. Run the [timing-free migration](migrations/202612010002_timing_free_wish_lists.sql).
4. Run the [community migration](migrations/202612010003_community_wish_lists.sql).
5. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the ignored `frontend/.env.local`, then restart Vite. Use only the project HTTPS URL and publishable key in frontend configuration.

## Configure the owner

1. In Supabase **Authentication** settings, keep email/password sign-in enabled, turn off **Allow new users to sign up**, and keep anonymous Auth sign-ins disabled. Public wish list submission still works with the project's anonymous Data API role.
2. In **Authentication → Users**, create the owner's email/password account from the dashboard, or select the owner's existing verified account. Set a private, unique password through the dashboard. For a new account you control, confirm ownership of the address before marking it confirmed. Copy its **User UID** from the dashboard.
3. In **SQL Editor**, run the following after replacing `OWNER_AUTH_USER_UUID` with that User UID. The foreign key requires an existing Auth user. Running it again with a different UID replaces owner access. Ordinary Auth users have no write access to this table.

```sql
insert into wishlist_private.community_owner (singleton, user_id)
values (true, 'OWNER_AUTH_USER_UUID'::uuid)
on conflict (singleton) do update set user_id = excluded.user_id;
```

4. Open the local site with `?view=wishlist-admin` appended to its base URL, for example `http://localhost:5173/?view=wishlist-admin`. Sign in with the configured account. **Pending public lists** shows community submissions for approval or rejection. Use **Approved public lists** to hide or reject a published list. Rejected and hidden lists leave the public feed and totals on the next fetch. Sign out when finished. Sessions live in memory and require signing in again after a reload or expiry.

For local Auth email flows, use `http://localhost:5173/` as the **Site URL** if this project is only being used locally. Once public deployment is approved, use the real HTTPS site base, including the repository path if applicable. Add only exact URLs for any trusted local and deployed callbacks you use. The moderation page signs in directly with email and password and does not process invite or recovery redirects. [Supabase Auth configuration](https://supabase.com/docs/guides/auth/general-configuration) · [Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)

## What visitors see

Only approved lists that explicitly requested public sharing appear. The builder sends `share_publicly: true` through the existing submission RPC when a visitor clicks **Submit to community**. No additional migration is needed for this form change. Existing private submissions stay private. Each public record contains a display-only ID, a sanitized nickname or **Anonymous**, ordered titles with song or mix types, and selected guest labels. The page cursor uses approval time and the public ID. Public requests carry no admin session, and listings and totals are fetched again on **Refresh**.

Crowd favorites count distinct eligible lists per catalog item or guest choice and divide by the total eligible lists in the same database snapshot. A mix counts only as a mix. Guest counts come from explicit choices, and lists with no guests still count in the denominator. Choices with no selections are omitted. Ties keep equal counts and percentages. Percentages can add up to more than 100%.

## What the database enforces

- One atomic write stores a wish list, its ordered items, and any guest choices. The new `submit_halftime_wishlist_v2` RPC accepts 1 to 30 unique catalog IDs and leaves the timing columns `NULL`. The original `submit_halftime_wishlist` RPC still validates and stores timings for older frontends.
- The nickname is optional and limited to 30 characters. Blank nicknames use **Anonymous**. Choose up to three distinct guest IDs. **Solo show—no guests** stands alone. For clients that omit the sharing field, the RPC still defaults to private. Every new submission starts at `pending` regardless of its sharing choice.
- The browser calls the versioned submission RPC through Supabase’s Data API. Private tables use RLS and deny direct client access. Both submission functions use a fixed search path, accept only their documented fields, and return `{"accepted":true}`. The public read functions return only display fields and aggregates. The moderation functions check the Auth user against the private owner record on each request. [Supabase API routes](https://supabase.com/docs/guides/api/creating-routes) · [Database functions](https://supabase.com/docs/guides/database/functions)

## Catalog and retries

The seed is generated from the existing sanitized frontend export, without performance notes, dates, or links. The original catalog label, normalized to NFC and prefixed with `song:` or `mix:`, is the ID used by the browser and seed. Order and score changes preserve the ID. Treat a canonical label change as an ID change that needs a deliberate migration. To rebuild the seed after intentional catalog additions, run `node supabase/generate_catalog_seed.mjs` from the repository root. The seed adds IDs and retains existing references. Use `node supabase/generate_catalog_seed.mjs --check` to check it against the current export.

The browser saves a random retry token under a fingerprint of the exact payload. It does not save the payload with that token. The browser and database use separate retry namespaces for the timed and timing-free formats. The database stores the token digest and a payload digest. An unchanged retry returns the same minimal receipt without adding a row. A changed payload with the same token is rejected. Clearing browser storage or changing devices can create a new attempt. This does not enforce one submission per person or prevent deliberate spam. Keep raw tokens out of application logs.

For a local upgrade check, run [the SQL regression script](test_wish_list_upgrade.sql) with `psql -d <disposable_database> -f supabase/test_wish_list_upgrade.sql` from the repository root. Use an empty disposable PostgreSQL database with the Supabase roles `anon`, `authenticated`, and `service_role` present. The script installs both migrations around a timed fixture and checks both RPCs.

For a community upgrade check, run [the community SQL regression script](test_community_wish_lists.sql) with `psql -d <empty_disposable_database> -f supabase/test_community_wish_lists.sql`. Use an isolated PostgreSQL instance without the Supabase roles or Auth schema. The test creates disposable roles and an `auth.uid()` stand-in to check database authorization. Hosted Auth and PostgREST still require verification.

Public deployment is still on hold pending the separate setlist.fm publishing clarification.
