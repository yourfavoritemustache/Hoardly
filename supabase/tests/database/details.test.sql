begin;
create extension if not exists pgtap with schema extensions;
select plan(38);

insert into auth.users (id, email) values
	('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
	('00000000-0000-0000-0000-00000000000b', 'b@test.local');

-- A fake pg_net answer to the fetch in flight for the Bookmark saved with this URL
create function pg_temp.answer(page text, status int, body text default '', type text default 'text/html; charset=utf-8')
returns void language sql as $$
	insert into net._http_response (id, status_code, content_type, content, timed_out, error_msg)
	select b.details_request, answer.status, answer.type, answer.body,
		answer.status is null and answer.body = 'timeout',
		case when answer.status is null then 'Couldn''t resolve host name' end
	from public.bookmarks b where b.url = answer.page
$$;
create function pg_temp.bm(page text) returns public.bookmarks
language sql as $$ select * from public.bookmarks b where b.url = bm.page $$;

-- A page with og: and twitter: tags (attributes in any order, quoted either way, with character references),
-- relative image and icon links, and a <title> the og:title wins over
create temp table page (html text);
insert into page values ($html$<html><head>
<title>Fallback &amp; title</title>
<meta content="An &quot;article&quot; &#8212; really" property="og:description">
<meta property='og:title' content='It&#39;s the title'>
<meta property="og:image" content="/img/cover.png" />
<meta property="og:type" content="article">
<meta name="twitter:image" content="//cdn.a.test/tw.png">
<link rel="apple-touch-icon" href="/touch.png">
<link rel="shortcut icon" href="favicon.ico">
</head><body><img src="data:image/gif;base64,R0"><img alt=x src=https://img.test/body.jpg><img src="/img/cover.png"></body></html>$html$);

set local role authenticated;
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000a"}';
select api.save_bookmarks('[
	{"url": "https://a.test/blog/post?x=1"},
	{"url": "https://a.test/mine", "title": "My title", "description": "My words", "cover_url": "https://a.test/my.png", "type": "video"},
	{"url": "https://a.test/plain"},
	{"url": "https://a.test/bare"},
	{"url": "https://a.test/gone"},
	{"url": "https://a.test/pic.jpg"},
	{"url": "https://a.test/flaky"},
	{"url": "https://a.test/slow"},
	{"url": "ftp://a.test/file"}
]');
reset role;

-- Saving asks pg_net for the page
select results_eq(
	$$select q.url, q.timeout_milliseconds from net.http_request_queue q
		join public.bookmarks b on b.details_request = q.id where b.url = 'https://a.test/blog/post?x=1'$$,
	$$values ('https://a.test/blog/post?x=1', 20000)$$,
	'saving a Bookmark asks pg_net for its page, with a 20 s timeout'
);
select is((pg_temp.bm('ftp://a.test/file')).needs_details, false, 'a URL that is not http(s) needs no details');

-- page_details parses the page
select results_eq(
	$$select title, description, cover_url, favicon_url, type, images
		from public.page_details('https://a.test/blog/post?x=1', 'text/html', (select html from page))$$,
	$$values ('It''s the title', 'An "article" — really', 'https://a.test/img/cover.png', 'https://a.test/blog/favicon.ico',
		'article', '{https://a.test/img/cover.png,https://cdn.a.test/tw.png,https://img.test/body.jpg}'::text[])$$,
	'page_details reads og: and twitter: tags, resolves relative links and decodes character references'
);
select results_eq(
	$$select title, description, cover_url, favicon_url, type, images from public.page_details('https://a.test/x', 'text/html',
		'<head><title> Just
		a &lt;title&gt; </title><meta name="description" content="Plain"><link rel=apple-touch-icon href="https://a.test/t.png"></head>')$$,
	$$values ('Just a <title>', 'Plain', null, 'https://a.test/t.png', null, '{}'::text[])$$,
	'without og: tags, page_details falls back to <title>, the description tag and the touch icon'
);
select is(public.absolute_url('https://a.test', 'f.ico'), 'https://a.test/f.ico', 'a relative link resolves against a URL with no path');
select is(public.absolute_url('https://a.test/', 'javascript:alert(1)'), null, 'a link that is not http(s) is dropped');

-- fill_details: a page that answered fills the empty fields only
select pg_temp.answer('https://a.test/blog/post?x=1', 200, (select html from page));
select pg_temp.answer('https://a.test/mine', 200, (select html from page));
select pg_temp.answer('https://a.test/plain', 200, '<html><head><title>Plain page</title></head></html>');
select pg_temp.answer('https://a.test/bare', 200, '<html>nothing to see</html>');
select pg_temp.answer('https://a.test/gone', 404);
select pg_temp.answer('https://a.test/pic.jpg', 200, '', 'image/jpeg');
select pg_temp.answer('https://a.test/flaky', 503);
select public.fill_details();

select results_eq(
	$$select title, description, cover_url, favicon_url, type, images, needs_details, details_request
		from pg_temp.bm('https://a.test/blog/post?x=1')$$,
	$$values ('It''s the title', 'An "article" — really', 'https://a.test/img/cover.png', 'https://a.test/blog/favicon.ico',
		'article', '{https://a.test/img/cover.png,https://cdn.a.test/tw.png,https://img.test/body.jpg}'::text[], false, null::bigint)$$,
	'a new Bookmark gets title, description, cover, favicon, type and images, and is done'
);
select results_eq(
	$$select title, description, cover_url, favicon_url, type, needs_details from pg_temp.bm('https://a.test/mine')$$,
	$$values ('My title', 'My words', 'https://a.test/my.png', 'https://a.test/favicon.ico', 'video', false)$$,
	'fields the user filled are never overwritten; empty ones are filled'
);
select results_eq(
	$$select title, description, cover_url, favicon_url, type, needs_details from pg_temp.bm('https://a.test/plain')$$,
	$$values ('Plain page', '', null, null, 'link', false)$$,
	'a page with only a <title> gives its title'
);
select results_eq(
	$$select title, needs_details, details_attempts from pg_temp.bm('https://a.test/bare')$$,
	$$values ('https://a.test/bare', false, 0::smallint)$$,
	'a page with no tags is final'
);
select results_eq(
	$$select title, needs_details, details_attempts, details_retry_at from pg_temp.bm('https://a.test/gone')$$,
	$$values ('https://a.test/gone', false, 0::smallint, null::timestamptz)$$,
	'a 404 is final'
);
select results_eq(
	$$select type, cover_url, needs_details from pg_temp.bm('https://a.test/pic.jpg')$$,
	$$values ('image', 'https://a.test/pic.jpg', false)$$,
	'an image is its own cover, of type image'
);

-- Unanswered fetches wait; a user's edit meanwhile does not fetch again
select is((pg_temp.bm('https://a.test/slow')).needs_details, true, 'a Bookmark whose page has not answered keeps waiting');
create temp table slow as select details_request from pg_temp.bm('https://a.test/slow');
set local role authenticated;
select api.update_bookmark((select id from public.bookmarks where url = 'https://a.test/slow'), '{"title": "Mine now"}');
reset role;
select is((pg_temp.bm('https://a.test/slow')).details_request, (select details_request from slow), 'editing a waiting Bookmark does not fetch again');

-- Transient failures retry after about 5 min, 1 h and 24 h, then give up
select results_eq(
	$$select needs_details, details_attempts, details_request, details_retry_at from pg_temp.bm('https://a.test/flaky')$$,
	$$values (true, 1::smallint, null::bigint, now() + interval '5 minutes')$$,
	'a 5xx is retried after 5 minutes'
);
select public.fill_details();
select is((pg_temp.bm('https://a.test/flaky')).details_request, null, 'a retry is not sent before it is due');
update public.bookmarks set details_retry_at = now() - interval '1 second' where url = 'https://a.test/flaky';
select public.fill_details();
select results_eq(
	$$select details_request is not null, details_retry_at from pg_temp.bm('https://a.test/flaky')$$,
	$$values (true, null::timestamptz)$$,
	'a due retry fetches the page again'
);
select pg_temp.answer('https://a.test/flaky', 429);
select public.fill_details();
select results_eq(
	$$select needs_details, details_attempts, details_retry_at from pg_temp.bm('https://a.test/flaky')$$,
	$$values (true, 2::smallint, now() + interval '1 hour')$$,
	'a 429 is retried after an hour'
);
update public.bookmarks set details_retry_at = now() - interval '1 second' where url = 'https://a.test/flaky';
select public.fill_details();
select pg_temp.answer('https://a.test/flaky', null, 'timeout');
select public.fill_details();
select results_eq(
	$$select needs_details, details_attempts, details_retry_at from pg_temp.bm('https://a.test/flaky')$$,
	$$values (true, 3::smallint, now() + interval '24 hours')$$,
	'a timeout is retried after a day'
);
update public.bookmarks set details_retry_at = now() - interval '1 second' where url = 'https://a.test/flaky';
select public.fill_details();
select pg_temp.answer('https://a.test/flaky', null);
select public.fill_details();
select results_eq(
	$$select title, needs_details, details_attempts, details_request, details_retry_at from pg_temp.bm('https://a.test/flaky')$$,
	$$values ('https://a.test/flaky', false, 4::smallint, null::bigint, null::timestamptz)$$,
	'a network error after three retries gives up'
);

-- refresh_bookmark fetches again, from scratch
set local role authenticated;
select results_eq(
	$$select needs_details, images from api.refresh_bookmark((select id from public.bookmarks where url = 'https://a.test/blog/post?x=1'))$$,
	$$values (true, '{}'::text[])$$,
	'refresh_bookmark answers the Bookmark, waiting for details, its page images cleared for the fetch to fill'
);
select api.refresh_bookmark((select id from public.bookmarks where url = 'https://a.test/flaky'));
reset role;
select results_eq(
	$$select needs_details, details_attempts, details_request is not null, details_retry_at from pg_temp.bm('https://a.test/flaky')$$,
	$$values (true, 0::smallint, true, null::timestamptz)$$,
	'refresh_bookmark resets the attempts and fetches the page again'
);
select is(
	(select count(*) from net.http_request_queue q join public.bookmarks b on b.details_request = q.id where b.url = 'https://a.test/flaky'),
	1::bigint, 'the refresh is queued in pg_net'
);
update public.bookmarks set title = url, description = '', cover_url = null where url = 'https://a.test/blog/post?x=1';
select pg_temp.answer('https://a.test/blog/post?x=1', 200, '<html><head><title>New title</title></head></html>');
select public.fill_details();
select results_eq(
	$$select title, cover_url, favicon_url, images from pg_temp.bm('https://a.test/blog/post?x=1')$$,
	$$values ('New title', null, 'https://a.test/blog/favicon.ico', '{}'::text[])$$,
	'a refreshed page fills the fields emptied by the refresh'
);

-- Refresh image: the page's cover replaces the one the user picked; title and description stay
set local role authenticated;
select api.refresh_bookmark((select id from public.bookmarks where url = 'https://a.test/mine'), image_only => true);
reset role;
select pg_temp.answer('https://a.test/mine', 200, (select html from page));
select public.fill_details();
select results_eq(
	$$select title, description, cover_url, replace_cover from pg_temp.bm('https://a.test/mine')$$,
	$$values ('My title', 'My words', 'https://a.test/img/cover.png', false)$$,
	'Refresh image replaces the cover and keeps title and description'
);
-- A page with no image keeps the cover, and says so in the Issue log
set local role authenticated;
select api.refresh_bookmark((select id from public.bookmarks where url = 'https://a.test/mine'), image_only => true);
reset role;
select pg_temp.answer('https://a.test/mine', 200, '<html><head><title>No image</title></head></html>');
select public.fill_details();
select results_eq(
	$$select cover_url, replace_cover from pg_temp.bm('https://a.test/mine')$$,
	$$values ('https://a.test/img/cover.png', false)$$,
	'Refresh image of a page with no image keeps the cover'
);
select is(
	(select reason from public.bookmark_issues i join public.bookmarks b on b.id = i.bookmark_id where b.url = 'https://a.test/mine'),
	'Page read, but no image found for the cover',
	'Refresh image of a page with no image logs it'
);

-- Another owner cannot refresh it
create temp table bare as select id from public.bookmarks where url = 'https://a.test/bare';
grant select on bare to authenticated;
set local role authenticated;
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000b"}';
select is_empty($$select from api.refresh_bookmark((select id from bare))$$, 'another owner cannot refresh a Bookmark');
reset role;
select is((pg_temp.bm('https://a.test/bare')).needs_details, false, 'another owner''s refresh changes nothing');

-- get_bookmark reads the answer itself, without waiting for the job
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000a"}';
set local role authenticated;
select api.save_bookmarks('[
	{"url": "https://a.test/asked"}, {"url": "https://a.test/other"}, {"url": "https://a.test/down"}, {"url": "https://a.test/breaks"}
]');
reset role;
create temp table asked as select id, url from public.bookmarks where url ~ '/(asked|other|down|breaks)$';
grant select on asked to authenticated;
set local role authenticated;
select results_eq(
	$$select title, needs_details from api.get_bookmark((select id from asked where url like '%/asked'))$$,
	$$values ('https://a.test/asked', true)$$,
	'get_bookmark answers a Bookmark whose page has not answered as it is, waiting'
);
reset role;
select pg_temp.answer('https://a.test/asked', 200, (select html from page));
select pg_temp.answer('https://a.test/other', 200, (select html from page));
select pg_temp.answer('https://a.test/down', 503);
select pg_temp.answer('https://a.test/breaks', 200, (select html from page));

set local role authenticated;
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000b"}';
select api.get_bookmark((select id from asked where url like '%/asked'));
select public.read_details((select id from asked where url like '%/asked'));
reset role;
select is((pg_temp.bm('https://a.test/asked')).needs_details, true, 'another owner cannot have the answer read');

set local role authenticated;
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000a"}';
select results_eq(
	$$select title, cover_url, needs_details from api.get_bookmark((select id from asked where url like '%/asked'))$$,
	$$values ('It''s the title', 'https://a.test/img/cover.png', false)$$,
	'get_bookmark gives the details as soon as the page has answered'
);
select results_eq(
	$$select needs_details, issues -> 0 ->> 'reason' from api.get_bookmark((select id from asked where url like '%/down'))$$,
	$$values (true, 'Page answered 503 (server error)')$$,
	'get_bookmark gives the Issue log entry of a failed fetch, its retry to come'
);
reset role;
select is((pg_temp.bm('https://a.test/other')).needs_details, true, 'get_bookmark reads the answer of its own Bookmark only');

-- A page that breaks the reading
create or replace function public.page_details(
	url text, content_type text, html text,
	out title text, out description text, out cover_url text, out favicon_url text, out type text, out images text[]
) language plpgsql immutable as $$ begin raise 'broken'; end $$;
set local role authenticated;
select results_eq(
	$$select title, needs_details from api.get_bookmark((select id from asked where url like '%/breaks'))$$,
	$$values ('https://a.test/breaks', true)$$,
	'a Bookmark still opens when its page cannot be read'
);
reset role;

-- The job and its privileges
select ok(
	not has_function_privilege('anon', 'public.read_details(bigint)', 'execute'),
	'read_details needs a signed-in user'
);
select is((select schedule from cron.job where jobname = 'fill-details'), '* * * * *', 'fill_details runs every minute');
select ok(
	not has_function_privilege('authenticated', 'public.fill_details(bigint)', 'execute'),
	'the signed-in role cannot run the job'
);

select * from finish();
rollback;
