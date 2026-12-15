begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

insert into auth.users (id, email) values
	('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
	('00000000-0000-0000-0000-00000000000b', 'b@test.local'),
	('00000000-0000-0000-0000-00000000000c', 'c@test.local');

set local role authenticated;
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000a"}';
select api.save_bookmarks(jsonb_build_array(
	jsonb_build_object('url', 'https://a.test/1', 'title', 'Tom & <Jerry>', 'remind_at', '2020-01-01T00:00:00Z',
		'note', repeat('n', 250)),
	jsonb_build_object('url', 'https://a.test/2', 'title', 'Second', 'remind_at', '2020-01-02T00:00:00Z'),
	jsonb_build_object('url', 'https://a.test/future', 'title', 'Future', 'remind_at', '2999-01-01T00:00:00Z'),
	jsonb_build_object('url', 'https://a.test/trashed', 'title', 'Trashed', 'remind_at', '2020-01-01T00:00:00Z')
));
select api.delete_bookmarks(jsonb_build_object('ids',
	(select jsonb_agg(id) from public.bookmarks where title = 'Trashed')));
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000b"}';
select api.save_bookmarks('[{"url": "https://b.test/1", "title": "Only one", "remind_at": "2020-01-01T00:00:00Z"}]');
-- c turned Reminder emails off: the phone notifies them
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000c"}';
select api.update_settings('{"reminder_email": false}');
select api.save_bookmarks(jsonb_build_array(
	jsonb_build_object('url', 'https://c.test/1', 'title', 'Silent', 'remind_at', '2020-01-01T00:00:00Z'),
	jsonb_build_object('url', 'https://c.test/2', 'title', 'Grace', 'remind_at', now() - interval '1 hour')
));
reset role;

-- The requests to Resend, oldest first, with their JSON body
create function pg_temp.sent() returns table (headers jsonb, body jsonb)
language sql as $$
	select q.headers, convert_from(q.body, 'utf8')::jsonb from net.http_request_queue q
	where q.url = 'https://api.resend.com/emails/batch' order by q.id
$$;
create function pg_temp.remind_at(t text) returns timestamptz
language sql as $$ select b.remind_at from public.bookmarks b where b.title = t $$;

-- Without the API key nothing is sent, and emailed Reminders wait for it
select public.send_reminders();
select is((select count(*) from pg_temp.sent()), 0::bigint, 'without the API key nothing is sent');
select isnt(pg_temp.remind_at('Second'), null, 'without the API key emailed Reminders are not cleared');
select is(pg_temp.remind_at('Silent'), null, 'with emails off, a Reminder due over a day ago is cleared without the key');

select vault.create_secret('re_test', 'resend_api_key');
select public.send_reminders();
select is((select count(*) from pg_temp.sent()), 1::bigint, 'one request per run');
select is(
	(select headers ->> 'Authorization' from pg_temp.sent()), 'Bearer re_test', 'the request carries the Vault key'
);
select is(
	(select jsonb_agg(jsonb_build_object('to', e -> 'to', 'subject', e -> 'subject', 'from', e -> 'from'))
		from pg_temp.sent(), jsonb_array_elements(body) e),
	'[{"to": ["a@test.local"], "subject": "2 reminders", "from": "Hoardly <onboarding@resend.dev>"},
		{"to": ["b@test.local"], "subject": "Hoardly reminder: Only one", "from": "Hoardly <onboarding@resend.dev>"}]',
	'one email per owner holding all their due Bookmarks, emails on by default'
);
select is(
	(select count(*) from pg_temp.sent(), jsonb_array_elements(body) e where e -> 'to' ? 'c@test.local'),
	0::bigint,
	'an owner with Reminder emails off gets none'
);
select is(
	(select body -> 1 ->> 'html' from pg_temp.sent()),
	format('<p><a href="https://b.test/1">Only one</a><br><a href="https://hoardly-app.pages.dev/my/0/item/%s/edit">'
		'Open in Hoardly</a></p>', (select id from public.bookmarks where title = 'Only one')),
	'an item links its URL and Hoardly'
);
select is(
	(select body -> 0 ->> 'html' from pg_temp.sent()),
	format('<p><a href="https://a.test/1">Tom &amp; &lt;Jerry&gt;</a><br>'
		'<a href="https://hoardly-app.pages.dev/my/0/item/%s/edit">Open in Hoardly</a><br>%s…</p>'
		'<p><a href="https://a.test/2">Second</a><br>'
		'<a href="https://hoardly-app.pages.dev/my/0/item/%s/edit">Open in Hoardly</a></p>',
		(select id from public.bookmarks where title = 'Tom & <Jerry>'), repeat('n', 200),
		(select id from public.bookmarks where title = 'Second')),
	'items come in Reminder order, escaped, with the first 200 characters of the Note'
);
select results_eq(
	$$select title, remind_at from public.bookmarks where title <> 'Grace' order by title$$,
	$$values ('Future', '2999-01-01T00:00:00Z'::timestamptz), ('Only one', null), ('Second', null),
		('Silent', null), ('Tom & <Jerry>', null), ('Trashed', '2020-01-01T00:00:00Z')$$,
	'due Reminders are cleared, emailed or not; future ones and those in Trash stay'
);
select isnt(
	pg_temp.remind_at('Grace'), null,
	'with emails off, a Reminder due under a day ago waits, so a phone that syncs late still notifies'
);
select is(
	(select reminder_email from public.settings where owner_id = '00000000-0000-0000-0000-00000000000c'),
	false,
	'turning emails off is kept'
);

select public.send_reminders();
select is((select count(*) from pg_temp.sent()), 1::bigint, 'a run with nothing due sends nothing');

-- Restored from Trash, a past Reminder fires late
set local role authenticated;
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000a"}';
select api.restore_bookmarks(jsonb_build_object('ids',
	(select jsonb_agg(id) from api.list_bookmarks('trash'))));
reset role;
select public.send_reminders();
select is(
	(select body -> 0 ->> 'subject' from pg_temp.sent() offset 1), 'Hoardly reminder: Trashed',
	'a Bookmark restored from Trash fires'
);
select is(pg_temp.remind_at('Trashed'), null, 'and is cleared');

-- The jobs and their privileges
select is((select schedule from cron.job where jobname = 'send-reminders'), '* * * * *', 'send_reminders runs every minute');
select is((select schedule from cron.job where jobname = 'clean-cron-history'), '0 3 * * *', 'cron history is cleaned daily');
select ok(
	not has_function_privilege('authenticated', 'public.send_reminders()', 'execute'),
	'the signed-in role cannot run the job'
);

select * from finish();
rollback;
