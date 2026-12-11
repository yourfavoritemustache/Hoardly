begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, email) values
	('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
	('00000000-0000-0000-0000-00000000000b', 'b@test.local');

-- A fake pg_net answer to the fetch in flight for the Bookmark saved with this URL; status null is a network error,
-- or a timeout when the body is 'timeout'
create function pg_temp.answer(page text, status int, body text default '', type text default 'text/html; charset=utf-8')
returns void language sql as $$
	insert into net._http_response (id, status_code, content_type, content, timed_out, error_msg)
	select b.details_request, answer.status, answer.type, answer.body,
		answer.status is null and answer.body = 'timeout',
		case when answer.status is null and answer.body <> 'timeout' then 'Couldn''t resolve host name' end
	from public.bookmarks b where b.url = answer.page
$$;
-- The Bookmark's entries, newest first
create function pg_temp.issues(page text) returns table (reason text, retry_at timestamptz)
language sql as $$
	select i ->> 'reason', (i ->> 'retry_at')::timestamptz
	from public.bookmarks b, jsonb_array_elements(public.issue_list(b.id)) i where b.url = issues.page
$$;
-- Lets the retry that is waiting go now
create function pg_temp.retry_now(page text) returns void
language sql as $$
	update public.bookmarks set details_retry_at = now() - interval '1 second' where url = retry_now.page;
	select public.fill_details();
$$;

set local role authenticated;
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000a"}';
select api.save_bookmarks('[
	{"url": "https://a.test/gone"},
	{"url": "https://a.test/blocked"},
	{"url": "https://a.test/json"},
	{"url": "https://a.test/bare"},
	{"url": "https://a.test/clip.mp4"},
	{"url": "https://a.test/flaky"}
]');
reset role;

select pg_temp.answer('https://a.test/gone', 404);
select pg_temp.answer('https://a.test/blocked', 403);
select pg_temp.answer('https://a.test/json', 200, '{}', 'application/json; charset=utf-8');
select pg_temp.answer('https://a.test/bare', 200, '<html><title>Bare</title></html>');
select pg_temp.answer('https://a.test/clip.mp4', 200, '', 'video/mp4');
select pg_temp.answer('https://a.test/flaky', 503);
select public.fill_details();

-- Final failures
select results_eq($$select * from pg_temp.issues('https://a.test/gone')$$,
	$$values ('Page answered 404 (dead link)', null::timestamptz)$$, 'a 404 logs a dead link');
select results_eq($$select * from pg_temp.issues('https://a.test/blocked')$$,
	$$values ('Page answered 403 (blocked)', null::timestamptz)$$, 'a 403 logs a blocked page');
select results_eq($$select * from pg_temp.issues('https://a.test/json')$$,
	$$values ('Answered with application/json, not a page Hoardly can read', null::timestamptz)$$,
	'an answer that is not a page logs its content type');
select results_eq($$select * from pg_temp.issues('https://a.test/bare')$$,
	$$values ('Page read, but no image found for the cover', null::timestamptz)$$, 'a page with no image logs the missing cover');
select is_empty($$select * from pg_temp.issues('https://a.test/clip.mp4')$$, 'a video needs no cover: nothing logged');

-- Every failed attempt is its own entry, with when the retry happens, until the job gives up
select results_eq($$select * from pg_temp.issues('https://a.test/flaky')$$,
	$$values ('Page answered 503 (server error)', now() + interval '5 minutes')$$, 'a 5xx logs the retry in 5 minutes');
select pg_temp.retry_now('https://a.test/flaky');
select pg_temp.answer('https://a.test/flaky', null, 'timeout');
select public.fill_details();
select pg_temp.retry_now('https://a.test/flaky');
select pg_temp.answer('https://a.test/flaky', 429);
select public.fill_details();
select pg_temp.retry_now('https://a.test/flaky');
select pg_temp.answer('https://a.test/flaky', null);
select public.fill_details();
select results_eq($$select * from pg_temp.issues('https://a.test/flaky')$$,
	$$values ('Network error: Couldn''t resolve host name, gave up after 3 retries', null::timestamptz),
		('Page answered 429 (rate-limited)', now() + interval '24 hours'),
		('Timed out after 20 s', now() + interval '1 hour'),
		('Page answered 503 (server error)', now() + interval '5 minutes')$$,
	'each failed attempt is logged, newest first, until the job gives up');

-- The owner reads the log with the Bookmark and in lists
set local role authenticated;
select results_eq(
	$$select jsonb_array_length(issues), issues -> 0 ->> 'reason'
		from api.get_bookmark((select id from public.bookmarks where url = 'https://a.test/gone'))$$,
	$$values (1, 'Page answered 404 (dead link)')$$, 'get_bookmark returns the log');
select results_eq(
	$$select jsonb_array_length(issues) from api.list_bookmarks('all') where url = 'https://a.test/flaky'$$,
	$$values (4)$$, 'list_bookmarks returns the log');
select results_eq(
	$$select issues from api.list_bookmarks('all') where url = 'https://a.test/clip.mp4'$$,
	$$values ('[]'::jsonb)$$, 'a Bookmark with no problems has an empty log');

-- Users can't write or delete entries
select throws_ok(
	$$insert into public.bookmark_issues (bookmark_id, reason) select id, 'mine' from public.bookmarks limit 1$$,
	'42501', null, 'the owner cannot add an entry');
select throws_ok($$delete from public.bookmark_issues$$, '42501', null, 'the owner cannot delete entries');

-- Another owner sees none of them
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000b"}';
select is((select count(*) from public.bookmark_issues), 0::bigint, 'another owner reads no entries');

-- A later successful refresh clears the log
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000a"}';
select api.refresh_bookmark((select id from public.bookmarks where url = 'https://a.test/flaky'));
reset role;
select pg_temp.answer('https://a.test/flaky', 200, '<html><head><meta property="og:image" content="/c.png"></head></html>');
select public.fill_details();
select is_empty($$select * from pg_temp.issues('https://a.test/flaky')$$, 'a successful fetch clears the log');

select * from finish();
rollback;
