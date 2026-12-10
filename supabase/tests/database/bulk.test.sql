begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, email) values
	('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
	('00000000-0000-0000-0000-00000000000b', 'b@test.local');

set local role authenticated;

-- b's Bookmark and Collection, which a's bulk actions must not reach
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000b"}';
create temp table theirs as select id from api.save_collection('{"name": "Theirs"}');
select api.save_bookmarks('[{"url": "https://b.test/1", "title": "alpha of b"}]');

set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000a"}';
create temp table dest as select id from api.save_collection('{"name": "Dest"}');
select api.save_bookmarks(jsonb_build_array(
	jsonb_build_object('url', 'https://a.test/1', 'title', 'alpha one'),
	jsonb_build_object('url', 'https://a.test/2', 'title', 'alpha two'),
	jsonb_build_object('url', 'https://a.test/3', 'title', 'beta'),
	jsonb_build_object('url', 'https://a.test/4', 'title', 'alpha trashed')
));
create temp table ids as select title, id from public.bookmarks;
select api.delete_bookmarks(jsonb_build_object('ids', (select jsonb_agg(id) from ids where title = 'alpha trashed')));

-- ids
select is(
	api.update_bookmarks(jsonb_build_object('ids', (select jsonb_agg(id) from ids where title in ('alpha one', 'beta'))), '{"favorite": true}'),
	2::bigint, 'update_bookmarks with ids returns how many changed'
);
select results_eq(
	$$select title from public.bookmarks where favorite order by title$$,
	$$values ('alpha one'), ('beta')$$,
	'only the selected ids become favorites'
);

-- select all with a search
select is(
	api.update_bookmarks('{"space": "all", "search": "alpha"}', jsonb_build_object('collection_id', (select id from dest))),
	2::bigint, 'select all moves only the Bookmarks matching the search'
);
select results_eq(
	$$select title from api.list_bookmarks((select id from dest)::text, sort => 'oldest')$$,
	$$values ('alpha one'), ('alpha two')$$,
	'the matching Bookmarks are in the Collection; beta and Trash stay'
);
select is(
	api.update_bookmarks(jsonb_build_object('ids', (select jsonb_agg(id) from ids where title = 'alpha one')), '{"collection_id": null}'),
	1::bigint, 'collection_id null moves to Unsorted'
);
select results_eq(
	$$select title from api.list_bookmarks('unsorted', sort => 'oldest')$$,
	$$values ('alpha one'), ('beta')$$,
	'the moved Bookmark is in Unsorted'
);

-- a move takes Bookmarks out of Trash
select api.update_bookmarks('{"space": "trash"}', jsonb_build_object('collection_id', (select id from dest)));
select results_eq(
	$$select title from api.list_bookmarks((select id from dest)::text, sort => 'oldest')$$,
	$$values ('alpha two'), ('alpha trashed')$$,
	'moving Trash to a Collection restores into it'
);

select throws_ok(
	$$select api.update_bookmarks('{"space": "all"}', '{"title": "x"}')$$,
	'22023', null, 'a patch without collection_id, favorite or trash is refused'
);

-- trash: Bookmarks go to Trash; those already there are not deleted forever
select api.update_bookmarks(jsonb_build_object('ids', (select jsonb_agg(id) from ids where title = 'alpha two')), '{"trash": true}');
select is(
	api.update_bookmarks(jsonb_build_object('ids', (select jsonb_agg(id) from ids where title in ('alpha two', 'alpha trashed'))), '{"trash": true}'),
	2::bigint, 'trash counts the selection, Bookmarks already in Trash included'
);
select results_eq(
	$$select title from api.list_bookmarks('trash', sort => 'oldest')$$,
	$$values ('alpha two'), ('alpha trashed')$$,
	'both are in Trash, none deleted forever'
);
select api.update_bookmarks('{"space": "trash"}', '{"trash": true}');
select is((select count(*) from public.bookmarks where title like 'alpha%'), 3::bigint, 'trash in the Trash space deletes nothing');
select throws_ok(
	format('select api.update_bookmarks(''{"space": "all"}'', ''{"collection_id": %s}'')', (select id from theirs)),
	'23503', null, 'no move into another owner''s Collection'
);

-- delete with select all and a search
select is(api.delete_bookmarks('{"space": "all", "search": "beta"}'), 1::bigint, 'select all deletes only the matching Bookmarks');

set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000b"}';
select results_eq(
	$$select title, favorite, collection_id, deleted_at from public.bookmarks$$,
	$$values ('alpha of b', false, null::bigint, null::timestamptz)$$,
	'another owner''s Bookmarks are untouched'
);

select * from finish();
rollback;
