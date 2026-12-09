begin;
create extension if not exists pgtap with schema extensions;
select plan(26);

insert into auth.users (id, email) values
	('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
	('00000000-0000-0000-0000-00000000000b', 'b@test.local');

set local role authenticated;
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000a"}';

-- Groups: there is always one
select results_eq(
	$$select jsonb_array_length(groups), groups -> 0 ->> 'name' from api.get_settings()$$,
	$$values (1, 'My Collections')$$,
	'get_settings makes the first Group when there is none'
);
select throws_ok($$select api.set_groups('[]')$$, '22023', null, 'the Groups list cannot be empty');

-- save_collection
create temp table c (name text, id bigint);
insert into c select name, id from api.save_collection('{"name": "Work"}');
insert into c select name, id from api.save_collection('{"name": "Home"}');
select results_eq(
	$$select name, position, parent_id from api.list_collections() where group_id = (select (groups -> 0 ->> 'id')::bigint from api.get_settings())$$,
	$$values ('Work', 0, null::bigint), ('Home', 1, null::bigint)$$,
	'a top-level Collection joins the first Group, last'
);
insert into c select name, id from api.save_collection(jsonb_build_object('name', 'Docs', 'parent_id', (select id from c where name = 'Work')));
insert into c select name, id from api.save_collection(jsonb_build_object('name', 'Code', 'parent_id', (select id from c where name = 'Work'), 'position', 0));
select results_eq(
	$$select name, position, group_id from api.list_collections() where parent_id = (select id from c where name = 'Work')$$,
	$$values ('Code', 0, null::bigint), ('Docs', 1, null::bigint)$$,
	'a nested Collection has no Group and takes the position given'
);
insert into c select name, id from api.save_collection(jsonb_build_object('name', 'Deep', 'parent_id', (select id from c where name = 'Docs')));
select throws_ok($$select api.save_collection('{"name": ""}')$$, '23514', null, 'a Collection needs a name');

-- Counts
select api.save_bookmarks(jsonb_build_array(
	jsonb_build_object('url', 'https://a.test/1', 'collection_id', (select id from c where name = 'Work')),
	jsonb_build_object('url', 'https://a.test/2', 'collection_id', (select id from c where name = 'Work')),
	jsonb_build_object('url', 'https://a.test/3', 'collection_id', (select id from c where name = 'Docs')),
	jsonb_build_object('url', 'https://a.test/4', 'collection_id', (select id from c where name = 'Deep')),
	jsonb_build_object('url', 'https://a.test/5', 'collection_id', (select id from c where name = 'Home'))
));
select api.delete_bookmarks(jsonb_build_object('ids', (select jsonb_agg(id) from public.bookmarks where url = 'https://a.test/2')));
select results_eq(
	$$select name, count from api.list_collections() where name in ('Work', 'Docs') order by name$$,
	$$values ('Docs', 1::bigint), ('Work', 1::bigint)$$,
	'count holds the Collection''s own Bookmarks outside Trash'
);

-- Moving a Bookmark between Collections and Unsorted
select results_eq(
	$$select collection_id from api.update_bookmark((select id from public.bookmarks where url = 'https://a.test/1'), jsonb_build_object('collection_id', (select id from c where name = 'Home')))$$,
	$$select id from c where name = 'Home'$$,
	'a Bookmark moves to another Collection'
);
select results_eq(
	$$select collection_id from api.update_bookmark((select id from public.bookmarks where url = 'https://a.test/1'), '{"collection_id": null}')$$,
	$$values (null::bigint)$$,
	'a Bookmark moves to Unsorted'
);

-- update_collection
select results_eq(
	$$select name, icon, view_settings from api.update_collection((select id from c where name = 'Home'), '{"name": "House", "icon": "🏠", "view_settings": {"view": "grid"}}')$$,
	$$values ('House', '🏠', '{"view": "grid"}'::jsonb)$$,
	'rename and change the icon and view'
);
select results_eq(
	$$select view_settings from api.update_collection((select id from c where name = 'Home'), '{"view_settings": {"sort": "oldest"}}')$$,
	$$values ('{"view": "grid", "sort": "oldest"}'::jsonb)$$,
	'view settings are merged, not replaced'
);
select results_eq(
	$$select parent_id, group_id, position from api.update_collection((select id from c where name = 'Home'), jsonb_build_object('parent_id', (select id from c where name = 'Work'), 'position', 1))$$,
	$$select id, null::bigint, 1 from c where name = 'Work'$$,
	'nesting a top-level Collection clears its Group'
);
select results_eq(
	$$select name, position from api.list_collections() where parent_id = (select id from c where name = 'Work')$$,
	$$values ('Code', 0), ('House', 1), ('Docs', 2)$$,
	'a move renumbers the new siblings'
);
select api.update_collection((select id from c where name = 'Docs'), '{"position": 0}');
select results_eq(
	$$select name, position from api.list_collections() where parent_id = (select id from c where name = 'Work')$$,
	$$values ('Docs', 0), ('Code', 1), ('House', 2)$$,
	'reordering among siblings'
);
select api.set_groups('[{"name": "Main"}, {"name": "Side"}]');
select results_eq(
	$$select parent_id, group_id, position from api.update_collection((select id from c where name = 'Home'), jsonb_build_object('parent_id', null, 'group_id', (select (groups -> 1 ->> 'id')::bigint from api.get_settings())))$$,
	$$select null::bigint, (groups -> 1 ->> 'id')::bigint, 0 from api.get_settings()$$,
	'moving a nested Collection to the top level puts it in the Group given'
);
select results_eq(
	$$select group_id from api.update_collection((select id from c where name = 'Code'), '{"parent_id": null}')$$,
	$$select (groups -> 0 ->> 'id')::bigint from api.get_settings()$$,
	'with no Group given, it joins the first Group'
);
select throws_ok(
	format('select api.update_collection(%s, %L)', (select id from c where name = 'Work'), jsonb_build_object('parent_id', (select id from c where name = 'Deep'))),
	'22023', null, 'a Collection cannot nest inside its own descendant'
);
select throws_ok(
	format('select api.update_collection(%s, %L)', (select id from c where name = 'Work'), jsonb_build_object('parent_id', (select id from c where name = 'Work'))),
	'22023', null, 'or inside itself'
);

-- set_groups
select results_eq(
	$$select name, position, collapsed, hidden from api.set_groups(jsonb_build_array(
		jsonb_build_object('name', 'Life', 'collapsed', true, 'collections', jsonb_build_array((select id from c where name = 'Home'), (select id from c where name = 'Docs'))),
		jsonb_build_object('name', 'Job', 'hidden', true, 'collections', jsonb_build_array((select id from c where name = 'Work'), (select id from c where name = 'Code')))
	))$$,
	$$values ('Life', 0, true, false), ('Job', 1, false, true)$$,
	'set_groups renames, reorders, collapses and hides Groups'
);
select results_eq(
	$$select groups -> 0 -> 'collections', groups -> 1 -> 'collections' from api.get_settings()$$,
	$$select jsonb_build_array((select id from c where name = 'Home'), (select id from c where name = 'Docs')),
		jsonb_build_array((select id from c where name = 'Work'), (select id from c where name = 'Code'))$$,
	'each Group lists its top-level Collections in order; a listed nested Collection moves to the top level'
);
select throws_ok(
	$$select api.set_groups('[{"name": "Life"}]')$$,
	'23503', null, 'a Group holding Collections cannot be deleted'
);
select api.set_groups(jsonb_build_array(
	jsonb_build_object('name', 'Life', 'collections', jsonb_build_array((select id from c where name = 'Home'), (select id from c where name = 'Docs'), (select id from c where name = 'Work'), (select id from c where name = 'Code'))),
	jsonb_build_object('name', 'Job')
));
select results_eq(
	$$select name from api.set_groups('[{"name": "Life"}]')$$,
	$$values ('Life')$$,
	'an empty Group can be deleted'
);

-- delete_collections
select api.update_collection((select id from c where name = 'Docs'), jsonb_build_object('parent_id', (select id from c where name = 'Work')));
select is(api.delete_collections(array[(select id from c where name = 'Work')]), 3::bigint, 'deleting a Collection deletes its children too');
select is_empty($$select * from api.list_collections() where name in ('Work', 'Docs', 'Deep')$$, 'the whole subtree is gone');
select results_eq(
	$$select url, collection_id from api.list_bookmarks('trash') order by url$$,
	$$values ('https://a.test/2', null::bigint), ('https://a.test/3', null::bigint), ('https://a.test/4', null::bigint)$$,
	'their Bookmarks are in Trash and restore to Unsorted'
);

-- Another owner
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000b"}';
select is_empty($$select * from api.list_collections()$$, 'another owner sees none of the Collections');
select throws_ok(
	format('select api.save_collection(%L)', jsonb_build_object('name', 'Mine', 'parent_id', (select id from c where name = 'Home'))),
	'23503', null, 'nor nests under them'
);

select * from finish();
rollback;
