begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id, email) values
	('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
	('00000000-0000-0000-0000-00000000000b', 'b@test.local');

set local role authenticated;
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000a"}';

create temp table five as select id from api.save_collection('{"name": "Five"}');
select api.save_bookmarks(jsonb_build_array(
	jsonb_build_object('url', 'https://a.test/1', 'title', 'In5', 'collection_id', (select id from five)),
	jsonb_build_object('url', 'https://a.test/2', 'title', 'Loose'),
	jsonb_build_object('url', 'https://a.test/3', 'title', 'Kept')
));
create temp table ids as select title, id from public.bookmarks;

-- Delete moves to Trash
select is(
	api.delete_bookmarks(jsonb_build_object('ids', (select jsonb_agg(id) from ids where title in ('In5', 'Loose')))),
	2::bigint,
	'delete_bookmarks returns how many it moved'
);
select results_eq($$select title from api.list_bookmarks('trash')$$, $$values ('Loose'), ('In5')$$, 'Trash lists deleted Bookmarks');
select results_eq($$select title from api.list_bookmarks('all')$$, $$values ('Kept')$$, 'All leaves Trash out');
select is_empty($$select * from api.list_bookmarks((select id from five)::text)$$,'a Collection leaves its deleted Bookmarks out');
select is_empty($$select * from api.list_bookmarks('unsorted') where title = 'Loose'$$, 'Unsorted leaves Trash out');

-- Restore
select results_eq(
	$$select title, collection_id, deleted_at from api.restore_bookmarks(jsonb_build_object('ids', (select jsonb_agg(id) from ids where title = 'In5')))$$,
	$$select 'In5', id, null::timestamptz from five$$,
	'restore returns a Bookmark to its Collection'
);
select results_eq($$select title from api.list_bookmarks((select id from five)::text)$$,$$values ('In5')$$, 'the restored Bookmark is listed in its Collection');
select api.restore_bookmarks('{"space": "trash"}');
select results_eq(
	$$select title from api.list_bookmarks('unsorted') where title = 'Loose'$$,
	$$values ('Loose')$$,
	'a Bookmark without a Collection restores to Unsorted; select all restores the whole Trash'
);

-- Delete forever
select api.delete_bookmarks(jsonb_build_object('ids', (select jsonb_agg(id) from ids where title = 'Loose')));
select is(
	api.delete_bookmarks(jsonb_build_object('ids', (select jsonb_agg(id) from ids where title in ('Loose', 'Kept')))),
	2::bigint,
	'one call can delete forever from Trash and move to Trash'
);
select is_empty($$select * from api.get_bookmark((select id from ids where title = 'Loose'))$$, 'deleting from Trash deletes forever');
select results_eq($$select title from api.list_bookmarks('trash')$$, $$values ('Kept')$$, 'the rest moved to Trash');

-- Select all and Empty Trash
select is(api.delete_bookmarks('{"space": "all"}'), 1::bigint, 'select all moves the whole space to Trash');
select throws_ok($$select api.delete_bookmarks('{}')$$, '22023', null, 'a selection needs ids or a space');

-- RLS: owner b cannot touch owner a's Trash
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000b"}';
select is(api.delete_bookmarks(jsonb_build_object('ids', (select jsonb_agg(id) from ids))), 0::bigint, 'another owner deletes none of the Bookmarks');
select is(api.empty_trash(), 0::bigint, 'another owner empties only their own Trash');
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000a"}';

select is(api.empty_trash(), 2::bigint, 'empty_trash deletes every Bookmark in Trash forever');

select * from finish();
rollback;
