begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

-- Owner rule on a throwaway table (the transaction is rolled back), owned by a user with TOTP turned on
create table public.mfa_probe (id bigint generated always as identity primary key, body text);
select public.add_owner_rule('public.mfa_probe');

insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000c', 'c@test.local');
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
values (gen_random_uuid(), '00000000-0000-0000-0000-00000000000c', 'app', 'totp', 'verified', now(), now());
insert into public.mfa_probe (body, owner_id) values ('c', '00000000-0000-0000-0000-00000000000c');

set local role authenticated;

-- Password only (aal1): the API must not hand out the rows the sign-in screen still guards
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000c", "aal": "aal1"}';
select is_empty('select * from public.mfa_probe', 'a TOTP user sees none of their rows before giving the code');
select throws_ok(
	$$insert into public.mfa_probe (body) values ('c2')$$,
	'42501',
	null,
	'a TOTP user cannot write before giving the code'
);

-- Password and code (aal2)
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000c", "aal": "aal2"}';
select results_eq('select body from public.mfa_probe', $$values ('c')$$, 'a TOTP user sees their rows after giving the code');
reset role;

select is(
	has_function_privilege('anon', 'public.signed_in_fully()', 'execute'),
	false,
	'anon cannot call signed_in_fully'
);

select * from finish();
rollback;
