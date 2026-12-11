begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

insert into auth.users (id, email) values
	('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
	('00000000-0000-0000-0000-00000000000b', 'b@test.local');

set local role authenticated;
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000a"}';
select api.save_bookmarks('[{"url": "https://a.test/1"}]');

-- create_token: the token once, its hash stored
select set_config('test.token', token, true), set_config('test.token_id', id::text, true) from api.create_token(' script ');
select matches(current_setting('test.token'), '^hrd_[0-9a-f]{64}$', 'a token is hrd_ and 32 random bytes in hex');
select results_eq(
	$$select name, hash = sha256(convert_to(current_setting('test.token'), 'UTF8')) from public.api_tokens$$,
	$$values ('script', true)$$,
	'only the sha256 of the token is stored, under the trimmed name'
);
select results_eq(
	$$select name, last_used_at from api.list_tokens()$$,
	$$values ('script', null::timestamptz)$$,
	'list_tokens lists the token without it'
);
select throws_ok($$select api.create_token(' ')$$, '23514', null, 'a token needs a name');

set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000b"}';
select is_empty('select * from api.list_tokens()', 'another owner sees no token of A');
select is(api.revoke_token(current_setting('test.token_id')::bigint), 0::bigint, 'another owner cannot revoke it');

-- The pre-request check, as PostgREST calls it for a request with the publishable key
set local role anon;
set local "request.jwt.claims" = '{"role": "anon"}';
select public.check_token();
select is(current_user::text, 'anon', 'without the header the request stays anon');

select set_config('request.headers', json_build_object('x-hoardly-token', current_setting('test.token'))::text, true);
select public.check_token();
select is(current_user::text, 'authenticated', 'a valid token runs the request as authenticated');
select is(auth.uid(), '00000000-0000-0000-0000-00000000000a'::uuid, 'as the token''s owner');
select results_eq('select url from api.list_bookmarks(''all'')', $$values ('https://a.test/1')$$, 'who reaches their Bookmarks');
select isnt((select last_used_at from api.list_tokens()), null, 'last_used_at is stamped');

set local role anon;
select set_config('request.headers', '{"x-hoardly-token": "hrd_wrong"}', true);
select throws_ok('select public.check_token()', 'PT401', 'invalid token', 'a token that matches nothing is a 401');

-- A signed-in session keeps its own identity, header or not
set local role authenticated;
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000b"}';
select set_config('request.headers', json_build_object('x-hoardly-token', current_setting('test.token'))::text, true);
select public.check_token();
select is(auth.uid(), '00000000-0000-0000-0000-00000000000b'::uuid, 'a signed-in request ignores the header');

-- Turning TOTP on retires the tokens made before it
reset role;
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
values (gen_random_uuid(), '00000000-0000-0000-0000-00000000000a', 'app', 'totp', 'verified', now() + interval '1 minute', now());
set local role anon;
select throws_ok('select public.check_token()', 'PT401', 'invalid token', 'a token made before TOTP was turned on is a 401');
reset role;
delete from auth.mfa_factors where user_id = '00000000-0000-0000-0000-00000000000a';

-- revoke_token
set local role authenticated;
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000a"}';
select is(api.revoke_token(current_setting('test.token_id')::bigint), 1::bigint, 'the owner revokes their token');
set local role anon;
select set_config('request.headers', json_build_object('x-hoardly-token', current_setting('test.token'))::text, true);
select throws_ok('select public.check_token()', 'PT401', 'invalid token', 'a revoked token is a 401');
reset role;

select is(
	has_function_privilege('authenticated', 'public.token_owner(text)', 'execute'),
	false,
	'signed-in sessions cannot probe tokens'
);
select ok(has_function_privilege('service_role', 'public.check_token()', 'execute'), 'secret-key requests can run the check');

select * from finish();
rollback;
