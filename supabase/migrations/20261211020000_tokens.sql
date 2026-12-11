-- Personal tokens: the owner's scripts send `apikey` (the publishable key) plus `X-Hoardly-Token: hrd_...`.
-- Only the token's sha256 is stored; the token itself is shown once, by create_token.
create table public.api_tokens (
	id bigint generated always as identity primary key,
	name text not null check (btrim(name) <> ''),
	hash bytea not null unique,
	created_at timestamptz not null default now(),
	last_used_at timestamptz
);
select public.add_owner_rule('public.api_tokens');

create function api.create_token(name text)
returns table (id bigint, name text, created_at timestamptz, last_used_at timestamptz, token text)
language sql volatile as $$
	with secret as (select 'hrd_' || encode(extensions.gen_random_bytes(32), 'hex') as token)
	insert into public.api_tokens (name, hash)
	select btrim(create_token.name), sha256(convert_to(secret.token, 'UTF8')) from secret
	returning id, name, created_at, last_used_at, (select token from secret)
$$;

create function api.list_tokens()
returns table (id bigint, name text, created_at timestamptz, last_used_at timestamptz)
language sql stable as $$
	select id, name, created_at, last_used_at from public.api_tokens order by created_at desc, id desc
$$;

-- Deleting the row revokes the token; returns how many were deleted (0 or 1)
create function api.revoke_token(id bigint) returns bigint
language sql volatile as $$
	with gone as (delete from public.api_tokens t where t.id = revoke_token.id returning 1)
	select count(*) from gone
$$;

-- The token's owner, or null. Definer: the request is still anon when this runs.
-- A token made before the owner turned TOTP on matches nothing: it was not made by a session that gave the code.
-- shortcut: last_used_at is only written in read-write transactions (PostgREST runs GET as read only); use POST, as
-- supabase-js rpc does, or move the stamp elsewhere if GET calls must count.
create function public.token_owner(token text) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare
	token_hash bytea := sha256(convert_to(token, 'UTF8'));
	owner uuid;
begin
	select t.owner_id into owner from public.api_tokens t
	where t.hash = token_hash
		and not exists (
			select from auth.mfa_factors f
			where f.user_id = t.owner_id and f.status = 'verified' and f.created_at > t.created_at
		);
	if owner is not null and current_setting('transaction_read_only') = 'off' then
		update public.api_tokens set last_used_at = now() where hash = token_hash;
	end if;
	return owner;
end
$$;
revoke execute on function public.token_owner from public, authenticated;
grant execute on function public.token_owner to anon;

-- PostgREST's db_pre_request: with X-Hoardly-Token, the request runs as the token's owner (role authenticated,
-- auth.uid() = owner, aal2 because a token is made by a fully signed-in session); a token that matches nothing is a 401.
-- Invoker, because Postgres refuses SET ROLE inside a security definer function; SET ROLE checks the session user
-- (authenticator, a member of authenticated), so anon needs no grant. No SET clause: it would scope the SET LOCALs.
create function public.check_token() returns void
language plpgsql volatile as $$
declare
	token text := nullif(current_setting('request.headers', true), '')::json ->> 'x-hoardly-token';
	owner uuid;
begin
	-- A signed-in session (or the secret key) keeps its own identity
	if token is null or current_user <> 'anon' then
		return;
	end if;
	owner := public.token_owner(token);
	if owner is null then
		raise exception 'invalid token' using errcode = 'PT401';
	end if;
	perform set_config('request.jwt.claims', json_build_object('sub', owner, 'role', 'authenticated', 'aal', 'aal2')::text, true);
	set local role authenticated;
end
$$;
revoke execute on function public.check_token from public;
grant execute on function public.check_token to anon, authenticated, service_role;

alter role authenticator set pgrst.db_pre_request = 'public.check_token';
notify pgrst, 'reload config';
