begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

insert into auth.users (id, email) values
	('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
	('00000000-0000-0000-0000-00000000000b', 'b@test.local');

-- url_key
select is(public.url_key('https://WWW.Example.COM/Path'), 'example.com/Path', 'host lowercased without www., path kept');
select is(public.url_key('https://a.test/p#top'), 'a.test/p', 'no fragment');
select is(public.url_key('https://a.test/p/'), 'a.test/p', 'no trailing /');
select is(public.url_key('https://a.test/'), 'a.test', 'no trailing / on the bare host');
select is(public.url_key('https://a.test/p/?id=1'), 'a.test/p?id=1', 'no trailing / before the query');
select is(public.url_key('https://a.test/p?utm_source=x&id=1&UTM_Medium=y'), 'a.test/p?id=1', 'no utm_* parameters');
select is(public.url_key('https://a.test/p?utm_source=x'), 'a.test/p', 'no ? once every parameter is gone');
select is(public.url_key('http://a.test/p'), public.url_key('https://a.test/p'), 'http = https');
select is(public.url_key(' https://a.test/p '), 'a.test/p', 'no surrounding spaces');

set local role authenticated;
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000a"}';

-- A file saved first is not the original; then A is, and B and C are Duplicates
select api.save_bookmarks('[{"url": "https://a.test/x", "title": "F", "type": "file"}]');
select api.save_bookmarks('[{"url": "https://a.test/x", "title": "A"}, {"url": "https://other.test", "title": "Other"}]');
select results_eq(
	$$select title, needs_details from api.save_bookmarks('[{"url": "http://www.A.test/x/#top", "title": "B"}]')$$,
	$$values ('B', true)$$,
	'a manual save of an existing URL goes through'
);
select api.save_bookmarks('[{"url": "https://a.test/x?utm_source=feed", "title": "C"}]');
select results_eq(
	$$select title from api.list_bookmarks('duplicates', sort => 'oldest')$$,
	$$values ('B'), ('C')$$,
	'Duplicates lists every copy but the original; files take no part'
);
select results_eq($$select count from api.list_bookmarks('duplicates') limit 1$$, $$values (2::bigint)$$, 'count is the number of Duplicates');

-- Trash takes no part: with A in Trash, B is the original
select api.delete_bookmarks(jsonb_build_object('ids', (select jsonb_agg(id) from public.bookmarks where title = 'A')));
select results_eq($$select title from api.list_bookmarks('duplicates')$$, $$values ('C')$$, 'a copy in Trash is neither original nor listed');

-- find_urls
select results_eq(
	$$select * from api.find_urls(array['https://www.a.test/x/', 'https://new.test', 'https://Other.test/#a'])$$,
	$$values ('https://www.a.test/x/'), ('https://Other.test/#a')$$,
	'find_urls reports, as given, the URLs a Bookmark already has'
);
select api.delete_bookmarks(jsonb_build_object('ids', (select jsonb_agg(id) from public.bookmarks where title = 'Other')));
select api.save_bookmarks('[{"url": "https://file.test", "title": "File", "type": "file"}]');
select is_empty(
	$$select * from api.find_urls(array['https://other.test', 'https://file.test'])$$,
	'find_urls ignores Bookmarks in Trash and files'
);

-- Import mode
select results_eq(
	$$select title, needs_details from api.save_bookmarks('[
		{"url": "https://a.test/x#again", "title": "Again"},
		{"url": "https://new.test/1", "title": "New"},
		{"url": "http://new.test/1/", "title": "New twice"},
		{"url": "https://other.test", "title": "Back from Trash"}
	]', import_mode => true)$$,
	$$values ('New', false), ('Back from Trash', false)$$,
	'import mode skips Duplicates, in the batch too, and asks for no page details'
);

-- Another owner sees none of these
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000b"}';
select is_empty($$select * from api.find_urls(array['https://a.test/x'])$$, 'find_urls looks at the owner''s Bookmarks only');
select is_empty($$select * from api.list_bookmarks('duplicates')$$, 'Duplicates lists the owner''s Bookmarks only');
select results_eq(
	$$select title from api.save_bookmarks('[{"url": "https://a.test/x", "title": "Mine"}]', import_mode => true)$$,
	$$values ('Mine')$$,
	'import mode skips only the owner''s own URLs'
);

select * from finish();
rollback;
