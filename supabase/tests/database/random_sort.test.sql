begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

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

-- A space of a Collection's id and '+': its Bookmarks and those of the Collections nested in it, at any depth
create temp table c (name text, id bigint);
insert into c select 'Top', id from api.save_collection('{"name": "Top"}');
insert into c select 'Child', id from api.save_collection((select jsonb_build_object('name', 'Child', 'parent_id', id) from c where name = 'Top'));
insert into c select 'Grandchild', id from api.save_collection((select jsonb_build_object('name', 'Grandchild', 'parent_id', id) from c where name = 'Child'));
insert into c select 'Other', id from api.save_collection('{"name": "Other"}');
create temp table n as select id from api.save_bookmarks((
	select jsonb_agg(jsonb_build_object('url', 'https://b.test/' || name, 'title', 'In ' || name, 'collection_id', id)) from c
));
create function pg_temp.listed(name text, suffix text default '+') returns setof text
language sql volatile as $$
	select title from api.list_bookmarks((select c.id || suffix from c where c.name = listed.name), '', 'name')
$$;

select results_eq($$select pg_temp.listed('Top')$$, $$values ('In Child'), ('In Grandchild'), ('In Top')$$, 'id+ takes nested Collections in');
select results_eq($$select pg_temp.listed('Grandchild')$$, $$values ('In Grandchild')$$, 'id+ of a Collection with none nested is its own');
select results_eq($$select pg_temp.listed('Top', '')$$, $$values ('In Top')$$, 'id alone leaves them out');
select throws_ok($$select * from api.list_bookmarks('all+')$$, '22023', null, 'only a Collection takes +');

select volatility_is('api', 'list_bookmarks', array['text', 'text', 'text', 'integer', 'integer'], 'stable',
	'listing is a read: it does not count as a change by a personal token');

select * from finish();
rollback;
