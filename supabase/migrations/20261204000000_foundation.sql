-- The API is the `api` schema, the only schema PostgREST exposes. Tables live in `public`.
-- api functions run as the caller (security invoker), so the owner rule below applies to them.
create schema api;
grant usage on schema api to anon, authenticated, service_role;

-- Owner rule, applied to every table right after it is created:
--   create table public.things (id bigint generated always as identity primary key, ...);
--   select public.add_owner_rule('public.things');
-- Adds owner_id (defaults to the signed-in user) and lets each user reach only their own rows.
create function public.add_owner_rule(tbl regclass) returns void
language plpgsql as $$
begin
	execute format('alter table %s add column owner_id uuid not null default auth.uid() references auth.users on delete cascade', tbl);
	execute format('create index on %s (owner_id)', tbl);
	execute format('alter table %s enable row level security', tbl);
	execute format('create policy owner on %s to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()))', tbl);
	execute format('revoke all on %s from anon, authenticated', tbl);
	execute format('grant select, insert, update, delete on %s to authenticated', tbl);
end
$$;
revoke execute on function public.add_owner_rule from public, anon, authenticated;

-- Health check, callable without signing in.
create function api.ping() returns text
language sql stable as $$ select 'pong' $$;
