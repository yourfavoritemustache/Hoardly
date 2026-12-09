begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id, email) values
	('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
	('00000000-0000-0000-0000-00000000000b', 'b@test.local');

set local role authenticated;
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000a"}';

create temp table c (name text, id bigint);
create function pg_temp.cid(n text) returns bigint language sql as $$ select id from c where name = n $$;
create function pg_temp.add(n text, parent text default null) returns void language sql as $$
	insert into c select name, id from api.save_collection(jsonb_build_object('name', n, 'parent_id', pg_temp.cid(parent)))
$$;

-- merge_collections
select pg_temp.add('A');
select pg_temp.add('A1', 'A');
select pg_temp.add('B');
select pg_temp.add('B1', 'B');
select pg_temp.add('T');
select pg_temp.add('T0', 'T');
select api.save_bookmarks(jsonb_build_array(
	jsonb_build_object('url', 'https://m.test/a', 'collection_id', pg_temp.cid('A')),
	jsonb_build_object('url', 'https://m.test/a-trash', 'collection_id', pg_temp.cid('A')),
	jsonb_build_object('url', 'https://m.test/b', 'collection_id', pg_temp.cid('B'))
));
select api.delete_bookmarks(jsonb_build_object('ids', (select jsonb_agg(id) from public.bookmarks where url = 'https://m.test/a-trash')));

select throws_ok(
	format('select api.merge_collections(array[%s], %s)', pg_temp.cid('T'), pg_temp.cid('T0')),
	'22023', null, 'a Collection cannot merge into one nested in it'
);
select throws_ok(
	format('select api.merge_collections(array[%s], -1)', pg_temp.cid('A')),
	'22023', null, 'the target must exist'
);
select is(
	api.merge_collections(array[pg_temp.cid('A'), pg_temp.cid('B'), pg_temp.cid('T')], pg_temp.cid('T')),
	2::bigint, 'merge deletes the merged Collections, skipping the target'
);
select is_empty($$select * from api.list_collections() where name in ('A', 'B')$$, 'the merged Collections are gone');
select results_eq(
	$$select url from public.bookmarks where collection_id = pg_temp.cid('T') order by url$$,
	$$values ('https://m.test/a'), ('https://m.test/a-trash'), ('https://m.test/b')$$,
	'their Bookmarks, Trash included, move into the target'
);
select results_eq(
	$$select name, position, group_id from api.list_collections() where parent_id = pg_temp.cid('T')$$,
	$$values ('T0', 0, null::bigint), ('A1', 1, null::bigint), ('B1', 2, null::bigint)$$,
	'their children move into the target, last'
);

-- remove_empty_collections
select pg_temp.add('E');
select pg_temp.add('E1', 'E');
select pg_temp.add('F');
select pg_temp.add('F1', 'F');
select pg_temp.add('G');
select api.save_bookmarks(jsonb_build_array(
	jsonb_build_object('url', 'https://m.test/f1', 'collection_id', pg_temp.cid('F1')),
	jsonb_build_object('url', 'https://m.test/g-trash', 'collection_id', pg_temp.cid('G'))
));
select api.delete_bookmarks(jsonb_build_object('ids', (select jsonb_agg(id) from public.bookmarks where url = 'https://m.test/g-trash')));

select is(api.remove_empty_collections(), 6::bigint, 'remove_empty_collections counts the nested ones too');
select results_eq(
	$$select name from api.list_collections() order by name$$,
	$$values ('F'), ('F1'), ('T')$$,
	'a Collection is kept while it, or one nested in it, holds a Bookmark outside Trash'
);
select results_eq(
	$$select collection_id from public.bookmarks where url = 'https://m.test/g-trash'$$,
	$$values (null::bigint)$$,
	'Bookmarks in Trash of a removed Collection restore to Unsorted'
);
select is(api.remove_empty_collections(), 0::bigint, 'nothing left to remove');

-- update_collections
select pg_temp.add('beta', 'T');
select pg_temp.add('Alpha', 'T');
select pg_temp.add('apple');
select api.set_groups(jsonb_build_array(
	jsonb_build_object('name', 'Zed', 'collections', jsonb_build_array(pg_temp.cid('T'), pg_temp.cid('F'), pg_temp.cid('apple'))),
	jsonb_build_object('name', 'alpha')
));

select is(api.update_collections('{"expanded": true}'), 6::bigint, 'update_collections changes every Collection');
select results_eq($$select bool_and(expanded) from api.list_collections()$$, $$values (true)$$, 'expand all');
select api.update_collections('{"expanded": false}');
select results_eq($$select bool_or(expanded) from api.list_collections()$$, $$values (false)$$, 'collapse all');
select api.update_collections('{"view_settings": {"view": "grid"}}');
select api.update_collection(pg_temp.cid('T'), '{"view_settings": {"sort": "oldest"}}');
select api.update_collections('{"view_settings": {"view": "list"}}');
select results_eq(
	$$select view_settings from api.list_collections() where name = 'T'$$,
	$$values ('{"view": "list", "sort": "oldest"}'::jsonb)$$,
	'view settings are merged into each one'
);

select api.update_collections('{"order_by": "name"}');
select results_eq(
	$$select name, position from api.list_collections() where parent_id = pg_temp.cid('T') or group_id is not null order by parent_id nulls first, position$$,
	$$values ('apple', 0), ('F', 1), ('T', 2), ('Alpha', 0), ('beta', 1)$$,
	'sort all by name renumbers each set of siblings, ignoring case'
);
select results_eq(
	$$select g ->> 'name' from api.get_settings(), jsonb_array_elements(groups) g$$,
	$$values ('alpha'), ('Zed')$$,
	'and the Groups'
);
select throws_ok($$select api.update_collections('{"order_by": "count"}')$$, '22023', null, 'only by name');

select * from finish();
rollback;
