begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'a@test.local');

-- A fake pg_net answer to the fetch in flight for the Bookmark saved with this URL
create function pg_temp.answer(page text, body text) returns void
language sql as $$
	insert into net._http_response (id, status_code, content_type, content, timed_out)
	select b.details_request, 200, 'text/html', answer.body, false from public.bookmarks b where b.url = answer.page
$$;
create function pg_temp.images(page text) returns text[]
language sql as $$ select b.images from public.bookmarks b where b.url = images.page $$;

set local role authenticated;
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000a"}';
select api.save_bookmarks('[
	{"url": "https://a.test/tab", "images": ["https://a.test/1.png", "https://a.test/2.png"]},
	{"url": "https://a.test/plain"}
]');
reset role;

select is(pg_temp.images('https://a.test/tab'), '{https://a.test/1.png,https://a.test/2.png}',
	'save_bookmarks keeps the page images the extension read');

select pg_temp.answer('https://a.test/tab', '<meta property="og:image" content="https://a.test/og.png">');
select pg_temp.answer('https://a.test/plain', '<meta property="og:image" content="https://a.test/og.png">');
select public.fill_details();

select is(pg_temp.images('https://a.test/tab'), '{https://a.test/1.png,https://a.test/2.png,https://a.test/og.png}',
	'the page fetch adds its images after those already saved');
select is(pg_temp.images('https://a.test/plain'), '{https://a.test/og.png}', 'the page fetch fills empty images');

update public.bookmarks set images = array(select 'https://a.test/' || n || '.png' from generate_series(1, 20) n),
	needs_details = true, details_request = null, details_retry_at = now()
where url = 'https://a.test/tab';
select public.fill_details();
select pg_temp.answer('https://a.test/tab', '<meta property="og:image" content="https://a.test/1.png"><img src="/new.png">');
select public.fill_details();
select is(pg_temp.images('https://a.test/tab'), array(select 'https://a.test/' || n || '.png' from generate_series(1, 20) n),
	'images stay unique and at most 20');

-- find_bookmarks: the popup opens a page's Bookmark instead of saving a Duplicate
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000b', 'b@test.local');
set local role authenticated;
select api.save_bookmarks('[{"url": "http://www.a.test/tab/#top"}, {"url": "https://a.test/tab?trashed"}]');
select api.delete_bookmarks(jsonb_build_object('ids', array(select id from api.list_bookmarks('all', 'trashed'))));
select results_eq(
	$$select * from api.find_bookmarks('https://a.test/tab')$$,
	$$select id from public.bookmarks where url in ('https://a.test/tab', 'http://www.a.test/tab/#top') order by id$$,
	'find_bookmarks answers the Bookmarks a URL has once normalized, oldest first'
);
select is_empty($$select * from api.find_bookmarks('https://a.test/tab?trashed')$$, 'find_bookmarks skips Trash');
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000b"}';
select is_empty($$select * from api.find_bookmarks('https://a.test/tab')$$, 'find_bookmarks sees only the owner''s Bookmarks');
reset role;

select * from finish();
rollback;
