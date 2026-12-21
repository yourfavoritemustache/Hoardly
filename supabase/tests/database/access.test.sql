begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, email) values
	('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
	('00000000-0000-0000-0000-00000000000b', 'b@test.local');

set local role authenticated;
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000a"}';

create temp table s as select id, title from api.save_bookmarks(jsonb_build_array(
	'{"url": "https://a.test/never", "title": "Never"}'::jsonb,
	'{"url": "https://a.test/today", "title": "Today"}'::jsonb,
	'{"url": "https://a.test/old", "title": "Old"}'::jsonb
));
create function pg_temp.id(t text) returns bigint language sql as $$ select id from s where title = t $$;
create function pg_temp.found(search text) returns setof text
language sql as $$ select title from api.list_bookmarks('all', search, 'name') $$;

select results_eq(
	$$select accessed_at, access_count from api.get_bookmark(pg_temp.id('Never'))$$,
	$$values (null::timestamptz, 0)$$,
	'a saved Bookmark starts never accessed'
);

select api.record_access(pg_temp.id('Today'));
select api.record_access(pg_temp.id('Today'), now() + interval '1 day');
select results_eq(
	$$select accessed_at, access_count from api.get_bookmark(pg_temp.id('Today'))$$,
	$$values (now(), 2)$$,
	'each access counts; one ahead of the server counts as now'
);

select api.record_access(pg_temp.id('Old'), now() - interval '40 days');
select api.record_access(pg_temp.id('Old'), now() - interval '60 days');
select results_eq(
	$$select accessed_at, access_count from api.get_bookmark(pg_temp.id('Old'))$$,
	$$values (now() - interval '40 days', 2)$$,
	'an access sent late counts but keeps the latest time'
);
select results_eq(
	$$select accessed_at, access_count from api.list_bookmarks('all', 'Old')$$,
	$$values (now() - interval '40 days', 2)$$,
	'list_bookmarks carries both'
);

select is(
	(select array_agg((t ->> 'filter')::boolean) from jsonb_array_elements(
		public.parse_search('accessed:never accessed:<24h -accessed:>30d accessed:soon') -> 'terms') t),
	'{t,t,t,f}'::boolean[],
	'parse_search reads accessed: with a known value only'
);

select results_eq($$select pg_temp.found('accessed:never')$$, $$values ('Never')$$, 'accessed:never keeps never accessed');
select results_eq($$select pg_temp.found('accessed:<24h')$$, $$values ('Today')$$, 'accessed:<24h keeps the last day''s');
select results_eq($$select pg_temp.found('accessed:<2m')$$, $$values ('Old'), ('Today')$$, 'accessed:<2m: within 2 months');
select results_eq($$select pg_temp.found('accessed:>30d')$$, $$values ('Old')$$,
	'accessed:>30d keeps those last accessed longer ago, not never accessed ones');
select results_eq($$select pg_temp.found('-accessed:never')$$, $$values ('Old'), ('Today')$$, 'accessed: negates');
select results_eq($$select pg_temp.found('accessed:<999999y')$$, $$values ('Old'), ('Today')$$,
	'accessed: with a huge N finds, not fails');
select results_eq($$select pg_temp.found('accessed:>999999m')$$, $$select null::text where false$$,
	'accessed:> with a huge N finds none');

select is(
	api.bookmark_filters('all') -> 'accessed',
	'{"never": 1, "<24h": 1, "<7d": 1, ">30d": 1}',
	'bookmark_filters counts the accessed suggestions'
);

-- Another owner's access changes nothing
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000b"}';
select api.record_access(pg_temp.id('Never'));
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000a"}';
select results_eq(
	$$select access_count from api.get_bookmark(pg_temp.id('Never'))$$,
	$$values (0)$$,
	'record_access touches the owner''s Bookmarks only'
);

select * from finish();
rollback;
