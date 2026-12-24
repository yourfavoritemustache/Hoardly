begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'a@test.local');

set local role authenticated;
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000a"}';

create temp table s as select id, title from api.save_bookmarks((
	select jsonb_agg(jsonb_build_object('url', 'https://a.test/' || n, 'title', 'Page ' || n)) from generate_series(1, 60) n
));
create function pg_temp.shuffled(search text default '', per_page int default 200) returns bigint[]
language sql volatile as $$ select array_agg(id) from api.list_bookmarks('all', search, 'random', 0, per_page) $$;

select is(
	(select array_agg(id order by id) from unnest(pg_temp.shuffled()) id),
	(select array_agg(id order by id) from s),
	'the random sort lists every Bookmark once'
);
-- 60 Bookmarks come out twice in the same order once in 60! runs
select isnt(pg_temp.shuffled(), pg_temp.shuffled(), 'each call has its own order');
select is(cardinality(pg_temp.shuffled('', 10)), 10, 'a page holds per_page Bookmarks');

select api.record_access((select id from s where title = 'Page 1'));
select ok(
	not (select id from s where title = 'Page 1') = any (pg_temp.shuffled('accessed:never')),
	'the search applies: accessed:never leaves out an accessed one'
);

select * from finish();
rollback;
