-- Once a user turns TOTP on, their rows open only to a session that gave the code (aal2).
-- Without this, a password alone would reach the data straight through the API.
create function public.signed_in_fully() returns boolean
language sql stable security definer set search_path = '' as $$
	select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
		or not exists (select from auth.mfa_factors where user_id = auth.uid() and status = 'verified')
$$;
revoke execute on function public.signed_in_fully from public, anon;
grant execute on function public.signed_in_fully to authenticated;

-- Owner rule: owner_id, the owner policy, the restrictive mfa policy, and grants to signed-in users only.
-- Usage: select public.add_owner_rule('public.things'); right after creating the table.
create or replace function public.add_owner_rule(tbl regclass) returns void
language plpgsql as $$
begin
	execute format('alter table %s add column owner_id uuid not null default auth.uid() references auth.users on delete cascade', tbl);
	execute format('create index on %s (owner_id)', tbl);
	execute format('alter table %s enable row level security', tbl);
	execute format('create policy owner on %s to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()))', tbl);
	execute format('create policy mfa on %s as restrictive to authenticated using ((select public.signed_in_fully())) with check ((select public.signed_in_fully()))', tbl);
	execute format('revoke all on %s from anon, authenticated', tbl);
	execute format('grant select, insert, update, delete on %s to authenticated', tbl);
end
$$;
