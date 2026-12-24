begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

insert into auth.users (id, email) values
	('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
	('00000000-0000-0000-0000-00000000000b', 'b@test.local');

set local role authenticated;
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000a"}';

-- save_bookmarks
select results_eq(
	$$select title, url, domain, needs_details, type, collection_id from api.save_bookmarks('[{"url": "https://WWW.Example.com/page?q=1"}]')$$,
	$$values ('https://WWW.Example.com/page?q=1', 'https://WWW.Example.com/page?q=1', 'example.com', true, 'link', null::bigint)$$,
	'a save without a title uses the URL as title, derives the domain and asks for page details'
);
select results_eq(
	$$select title, description, note, favorite, type, cover_url from api.save_bookmarks('[
		{"url": "https://a.test/1", "title": "One", "description": "d", "note": "**n**", "favorite": true, "type": "video", "cover_url": "https://a.test/c.png"},
		{"url": "https://a.test/2", "title": "Two"}
	]')$$,
	$$values ('One', 'd', '**n**', true, 'video', 'https://a.test/c.png'), ('Two', '', '', false, 'link', null)$$,
	'saves many at once, keeping given fields'
);
select throws_ok($$select api.save_bookmarks('[{"title": "no url"}]')$$, '23514', null, 'a save needs a URL');
select throws_ok(
	format('select api.save_bookmarks(%L)', jsonb_build_array(jsonb_build_object('url', 'https://a.test/n', 'note', repeat('x', 10001)))),
	'23514', null, 'a Note is at most 10,000 characters'
);
select lives_ok(
	format('select api.save_bookmarks(%L)', jsonb_build_array(jsonb_build_object('url', 'https://a.test/n', 'note', repeat('x', 10000)))),
	'a Note of 10,000 characters saves'
);
select throws_ok($$select api.save_bookmarks('[{"url": "https://a.test/t", "type": "podcast"}]')$$, '23514', null, 'type is one of the content types');

-- list_bookmarks: spaces and sorts
select results_eq(
	$$select title from api.list_bookmarks('unsorted', per_page => 3)$$,
	$$values ('https://a.test/n'), ('Two'), ('One')$$,
	'Unsorted lists newest first by default'
);
select results_eq(
	$$select title from api.list_bookmarks('all', sort => 'oldest', per_page => 2)$$,
	$$values ('https://WWW.Example.com/page?q=1'), ('One')$$,
	'oldest first'
);
select results_eq($$select title from api.list_bookmarks('favorites')$$, $$values ('One')$$, 'Favorites lists only favorites');
select results_eq($$select count from api.list_bookmarks('all') limit 1$$, $$values (4::bigint)$$, 'count is the total');
select throws_ok($$select * from api.list_bookmarks('all', sort => 'shuffled')$$, '22023', null, 'an unsupported sort is refused');
select throws_ok($$select * from api.list_bookmarks('nowhere')$$, '22023', null, 'an unknown space is refused');
select is_empty($$select * from api.list_bookmarks('12345')$$, 'a Collection id lists that Collection only');

-- Trash is not listed
reset role;
update public.bookmarks set deleted_at = now() where title = 'Two';
set local role authenticated;
select is_empty($$select * from api.list_bookmarks('all') where title = 'Two'$$, 'Bookmarks in Trash are not listed');

-- Paging
select is(
	(select count(*) from api.save_bookmarks((select jsonb_agg(jsonb_build_object('url', 'https://p.test/' || g)) from generate_series(1, 250) g))),
	250::bigint,
	'saves 250 at once'
);
select is((select count(*) from api.list_bookmarks('all')), 50::bigint, 'per_page defaults to 50');
select is((select count(*) from api.list_bookmarks('all', per_page => 1000)), 200::bigint, 'per_page is at most 200');
select is((select max(count) from api.list_bookmarks('all', per_page => 1000)), 253::bigint, 'count is the total over all pages');
select results_eq(
	$$select title from api.list_bookmarks('all', page => 1, per_page => 2)$$,
	$$values ('https://p.test/248'), ('https://p.test/247')$$,
	'page starts at 0 and skips page * per_page'
);

-- get_bookmark and update_bookmark
select results_eq(
	$$select title from api.get_bookmark((select id from public.bookmarks where title = 'One'))$$,
	$$values ('One')$$,
	'get_bookmark returns one Bookmark'
);
select results_eq(
	$$select title, description, favorite, cover_url, note, url, domain from api.update_bookmark(
		(select id from public.bookmarks where title = 'One'),
		'{"title": "Uno", "favorite": false, "cover_url": null, "url": "https://b.test/x", "owner_id": "00000000-0000-0000-0000-00000000000b"}'
	)$$,
	$$values ('Uno', 'd', false, null::text, '**n**', 'https://b.test/x', 'b.test')$$,
	'update_bookmark changes only the fields in the patch, and can clear one'
);

-- RLS: owner b sees and changes none of owner a's Bookmarks
do $$ begin perform set_config('hoardly.uno', (select id::text from public.bookmarks where title = 'Uno'), true); end $$;
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000b"}';
select is_empty($$select * from api.list_bookmarks('all')$$, 'another owner lists none of the Bookmarks');
select is_empty($$select * from api.get_bookmark(current_setting('hoardly.uno')::bigint)$$, 'another owner cannot get a Bookmark');
select is_empty(
	$$select * from api.update_bookmark(current_setting('hoardly.uno')::bigint, '{"title": "stolen"}')$$,
	'another owner cannot update a Bookmark'
);
reset role;
select is((select title from public.bookmarks where title = 'Uno'), 'Uno', 'the other owner''s update changed nothing');

select * from finish();
rollback;
