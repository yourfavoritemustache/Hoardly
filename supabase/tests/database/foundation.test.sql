begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

select has_schema('api');
select is(api.ping(), 'pong', 'api.ping answers');

-- Owner rule on a throwaway table (the transaction is rolled back)
create table public.owner_rule_probe (id bigint generated always as identity primary key, body text);
select public.add_owner_rule('public.owner_rule_probe');

insert into auth.users (id, email) values
	('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
	('00000000-0000-0000-0000-00000000000b', 'b@test.local');

set local role authenticated;
set local "request.jwt.claim.sub" = '00000000-0000-0000-0000-00000000000a';
insert into public.owner_rule_probe (body) values ('a');
select results_eq(
	'select owner_id from public.owner_rule_probe',
	$$values ('00000000-0000-0000-0000-00000000000a'::uuid)$$,
	'owner_id defaults to the signed-in user'
);

set local "request.jwt.claim.sub" = '00000000-0000-0000-0000-00000000000b';
select is_empty('select * from public.owner_rule_probe', 'another owner sees none of the rows');
select throws_ok(
	$$insert into public.owner_rule_probe (body, owner_id) values ('b', '00000000-0000-0000-0000-00000000000a')$$,
	'42501',
	null,
	'a row cannot be written for another owner'
);

set local role anon;
select throws_ok('select * from public.owner_rule_probe', '42501', null, 'anon cannot read tables');
reset role;

-- Every table in public follows the owner rule
select is_empty(
	$$
	select c.relname from pg_class c
	join pg_namespace n on n.oid = c.relnamespace
	where n.nspname = 'public' and c.relkind = 'r' and (
		not c.relrowsecurity
		or not exists (select from pg_attribute a where a.attrelid = c.oid and a.attname = 'owner_id' and a.atttypid = 'uuid'::regtype and a.attnotnull)
		or not exists (select from pg_attribute a where a.attrelid = c.oid and a.attname = 'id' and a.atttypid = 'bigint'::regtype and a.attidentity <> '')
		or not exists (select from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname and p.policyname = 'owner')
		or not exists (select from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname and p.policyname = 'mfa' and p.permissive = 'RESTRICTIVE')
		or exists (select from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname and p.policyname not in ('owner', 'mfa'))
		or has_table_privilege('anon', c.oid, 'select, insert, update, delete')
	)
	$$,
	'every public table has the owner rule: RLS with only the owner and mfa policies, owner_id, a bigint identity id, no anon access'
);

select * from finish();
rollback;
