begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'a@test.local');
set local role authenticated;
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000a"}';

select results_eq(
	$$select title, created_at, updated_at, needs_details, tags from api.save_bookmarks('[
		{"url": "https://a.test", "title": "A", "created_at": "2020-09-13T12:26:40Z", "updated_at": "2021-01-01T00:00:00Z", "tags": ["js"]},
		{"url": "https://b.test", "title": "B", "created_at": "2020-09-13T12:30:00Z"}
	]', import_mode => true)$$,
	$$values
		('A', '2020-09-13T12:26:40Z'::timestamptz, '2021-01-01T00:00:00Z'::timestamptz, false, '{js}'::text[]),
		('B', '2020-09-13T12:30:00Z'::timestamptz, '2020-09-13T12:30:00Z'::timestamptz, false, '{}'::text[])$$,
	'import mode keeps the given dates (updated_at defaults to created_at) and fetches no page details'
);
select results_eq(
	$$select created_at = now(), updated_at = now() from api.save_bookmarks('[{"url": "https://d.test"}]', import_mode => true)$$,
	$$values (true, true)$$,
	'import mode dates an item without dates now'
);
select results_eq(
	$$select created_at = now(), updated_at = now(), needs_details from api.save_bookmarks('[
		{"url": "https://e.test", "created_at": "2020-01-01T00:00:00Z", "updated_at": "2020-01-01T00:00:00Z"}
	]')$$,
	$$values (true, true, true)$$,
	'a normal save ignores given dates'
);

select * from finish();
rollback;
