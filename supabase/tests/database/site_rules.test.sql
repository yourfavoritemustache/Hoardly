begin;
create extension if not exists pgtap with schema extensions;
select plan(39);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'a@test.local');
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000a"}';

-- A page's HTML with these og: tags, a null one left out; values are given as they stand in the HTML
create function pg_temp.page(url text, title text, description text default null) returns text
language sql as $$
	select '<html><head><title>Generic</title>'
		|| coalesce('<meta property="og:title" content="' || page.title || '" />', '')
		|| coalesce('<meta property="og:description" content="' || page.description || '" />', '')
		|| coalesce('<meta property="og:url" content="' || page.url || '" />', '') || '</head></html>'
$$;
-- pg_net answers the fetch in flight for the Bookmark with this URL, and the job reads the answer
create function pg_temp.fetched(url text, html text) returns void
language sql as $$
	insert into net._http_response (id, status_code, content_type, content, timed_out)
	select b.details_request, 200, 'text/html; charset=utf-8', fetched.html, false from public.bookmarks b where b.url = fetched.url;
	select public.fill_details();
$$;
-- What a Bookmark saved with this URL gets from the page: {title, description, note}
create function pg_temp.saved(url text, html text) returns text[]
language plpgsql as $$
begin
	perform api.save_bookmarks(jsonb_build_array(jsonb_build_object('url', saved.url)));
	perform pg_temp.fetched(saved.url, saved.html);
	return (select array[b.title, b.description, b.note] from public.bookmarks b where b.url = saved.url);
end
$$;

-- Instagram
select is(
	pg_temp.saved('https://www.instagram.com/p/AAA/?igsh=x', pg_temp.page(
		'https://www.instagram.com/jane.doe/p/AAA/', 'Jane Doe on Instagram: &quot;Fresh &quot;bread&quot; &#x1f35e;&#10;&#10;1. Flour  &amp; water&#xa;2. Wait&quot;',
		'1,234 likes, 56 comments - jane.doe on December 1, 2026: &quot;Fresh &quot;bread&quot;&quot;. ')),
	array['@jane.doe', 'Jane Doe @jane.doe', E'Fresh "bread" 🍞\n\n1. Flour & water\n2. Wait'],
	'an Instagram post gives its handle, its name and handle, and the caption with its line breaks'
);
select is(
	pg_temp.saved('https://instagram.com/reel/CCC', replace(pg_temp.page(
		'https://www.instagram.com/jane.doe/reel/CCC/', E'Jane Doe on Instagram: “Line 1\r\nLine 2 > 1”'), '/>', '>')),
	array['@jane.doe', 'Jane Doe @jane.doe', E'Line 1\nLine 2 > 1'],
	'an Instagram reel does too, also with typographic quotes; line breaks and > may stand unencoded'
);
select is(
	pg_temp.saved('https://www.instagram.com/p/DDD/', pg_temp.page(
		'https://www.instagram.com/jane.doe/p/DDD/', 'Instagram', '12 likes, 3 comments - jane.doe on December 1, 2026: &quot;Hi&#10;there&quot;. ')),
	array['@jane.doe', '@jane.doe', E'Hi\nthere'],
	'a missing name is dropped with its separator; the caption comes from the description without its counts'
);
select is(
	pg_temp.saved('https://www.instagram.com/p/EEE/', pg_temp.page(
		'https://www.instagram.com/p/EEE/', 'Jane Doe on Instagram: &quot;Hi&quot;', '12 likes')),
	array['Jane Doe on Instagram: "Hi"', 'Jane Doe', 'Hi'],
	'with no handle, the empty title gets the generic value'
);
select is(
	pg_temp.saved('https://www.instagram.com/jane.doe/', pg_temp.page(
		'https://www.instagram.com/jane.doe/', 'Jane Doe (@jane.doe) • Instagram photos and videos', '10K followers')),
	array['Jane Doe (@jane.doe) • Instagram photos and videos', '10K followers', ''],
	'an Instagram profile gets the generic result'
);

-- Facebook
select is(
	pg_temp.saved('https://www.facebook.com/share/p/FFF/', pg_temp.page(
		'https://www.facebook.com/some.page/posts/a-slug/123/', '1,2 Mio. Aufrufe · 34.567 Reaktionen | Big news | today&#10;Read on&#10;&#10;#news',
		'Big news | today Read...')),
	array['@some.page', '@some.page', E'Big news | today\nRead on\n\n#news'],
	'a Facebook post gives its handle twice and the whole caption, without the counts in any language'
);
select is(
	pg_temp.saved('https://www.facebook.com/some.page/posts/124', pg_temp.page(
		'https://www.facebook.com/some.page/posts/124', '34 reactions | Just&#10;reactions&#10;here', 'Just reactions')),
	array['@some.page', '@some.page', E'Just\nreactions\nhere'],
	'a single count is left out too'
);
select is(
	(pg_temp.saved('https://www.facebook.com/some.page/posts/127', pg_temp.page(
		'https://www.facebook.com/some.page/posts/127', '34 reactions | Hello everybody')))[3],
	'Hello everybody',
	'and with no description to compare with'
);
select is(
	(pg_temp.saved('https://www.facebook.com/some.page/posts/128', pg_temp.page(
		'https://www.facebook.com/some.page/posts/128', '٣٤ ألف مشاهدة · ١٢ تفاعل | Hello&#10;everybody', 'Hello...')))[3],
	E'Hello\neverybody',
	'and counts in Arabic digits'
);
select is(
	pg_temp.saved('https://m.facebook.com/some.page/posts/125', pg_temp.page(
		'https://www.facebook.com/some.page/posts/125', 'Some Page', '10 tips | for you&#10;1. Bake')),
	array['@some.page', '@some.page', E'10 tips | for you\n1. Bake'],
	'with no counts in the title, the caption is the description'
);
select is(
	pg_temp.saved('https://www.facebook.com/reel/126', pg_temp.page(
		'https://www.facebook.com/reel/126/', '5K views · 6 reactions | A reel', 'A reel')),
	array['5K views · 6 reactions | A reel', 'A reel', 'A reel'],
	'a reel whose page names no handle gets the generic title and description, and its Note'
);
select is(
	pg_temp.saved('https://www.facebook.com/share/p/GGG/', pg_temp.page(
		'https://www.facebook.com/login/', 'Log in to Facebook', 'Log in to see posts')),
	array['https://www.facebook.com/share/p/GGG/', '', ''],
	'a login page in place of the post gives nothing: the title stays the URL'
);
select is(
	pg_temp.saved('https://www.facebook.com/some.page', pg_temp.page('https://www.facebook.com/some.page', 'Some Page', 'About us')),
	array['Some Page', 'About us', ''],
	'a Facebook page gets the generic result'
);

-- LinkedIn
create temp table post as select pg_temp.page(
	'https://www.linkedin.com/posts/jane-doe_topic-activity-1-ab', 'I learned a | b today. | Jane Doe', 'I learned a | b today.&#10;&#10;Here is how') as html;
select is(
	pg_temp.saved('https://www.linkedin.com/posts/jane-doe_topic-activity-1-ab?utm_source=share', (select html from post)),
	array['Jane Doe', 'Jane Doe', E'I learned a | b today.\n\nHere is how'],
	'a LinkedIn post gives its author twice and its text'
);
select is(
	pg_temp.saved('https://lnkd.in/abc', (select html from post)),
	array['Jane Doe', 'Jane Doe', E'I learned a | b today.\n\nHere is how'],
	'a lnkd.in link to a post does too, and keeps its URL'
);
select is(
	(pg_temp.saved('https://it.linkedin.com/posts/jane-doe_2', pg_temp.page(
		'https://it.linkedin.com/posts/jane-doe_2', 'Hello | Jane Doe | 12 commenti', 'Hello')))[1],
	'Jane Doe',
	'a comment count after the author is left out'
);
select is(
	pg_temp.saved('https://lnkd.in/ext', pg_temp.page('https://blog.test/a', 'A blog post | Blog', 'Words')),
	array['A blog post | Blog', 'Words', ''],
	'a lnkd.in link to another Site gets the generic result'
);
select is(
	pg_temp.saved('https://www.linkedin.com/in/jane-doe/', pg_temp.page('https://www.linkedin.com/in/jane-doe', 'Jane Doe - Baker | LinkedIn', 'Baker')),
	array['Jane Doe - Baker | LinkedIn', 'Baker', ''],
	'a LinkedIn profile gets the generic result'
);

-- GitHub
select is(
	pg_temp.saved('https://github.com/rohitg00/ai-engineering-from-scratch', pg_temp.page(
		'https://github.com/rohitg00/ai-engineering-from-scratch', 'GitHub - rohitg00/ai-engineering-from-scratch: Learn it. Build it. Ship it for others.',
		'Learn it. Build it. Ship it for others. - rohitg00/ai-engineering-from-scratch')),
	array['Ai engineering from scratch', 'rohitg00', 'Learn it. Build it. Ship it for others.'],
	'a GitHub repo gives its name with spaces and a capital, its username and its About'
);
select is(
	pg_temp.saved('https://github.com/a/b?tab=readme-ov-file#top', pg_temp.page('https://github.com/a/b', 'GitHub - a/b', 'Contribute to a/b')),
	array['B', 'a', ''],
	'a repo with no About leaves the Note empty'
);
select is(
	pg_temp.saved('https://github.com/a/b/issues/1', pg_temp.page('https://github.com/a/b/issues/1', 'It breaks · Issue #1 · a/b', 'Steps')),
	array['It breaks · Issue #1 · a/b', 'Steps', ''],
	'a GitHub issue gets the generic result'
);
select is(
	pg_temp.saved('https://github.com/topics/ai', pg_temp.page('https://github.com/topics/ai', 'Build software better', 'Topic')),
	array['Build software better', 'Topic', ''],
	'a GitHub page that only looks like a repo by its URL gets the generic result'
);

-- Other Sites, also when they claim to be one of these
select is(
	pg_temp.saved('https://notgithub.com/a/b', pg_temp.page('https://github.com/a/b', 'GitHub - a/b: About', 'About it')),
	array['GitHub - a/b: About', 'About it', ''],
	'any other Site gets the generic result'
);

-- What the user typed stays
select api.save_bookmarks('[
	{"url": "https://github.com/a/typed", "title": "Mine", "description": "My words", "note": "My note"},
	{"url": "https://github.com/a/noted", "note": "My note"}
]');
select pg_temp.fetched('https://github.com/a/typed', pg_temp.page('https://github.com/a/typed', 'GitHub - a/typed: About'));
select pg_temp.fetched('https://github.com/a/noted', pg_temp.page('https://github.com/a/noted', 'GitHub - a/noted: About'));
select results_eq(
	$$select title, description, note from public.bookmarks where url = 'https://github.com/a/typed'$$,
	$$values ('Mine', 'My words', 'My note')$$,
	'a title, description and Note the user typed are kept'
);
select results_eq(
	$$select title, description, note from public.bookmarks where url = 'https://github.com/a/noted'$$,
	$$values ('Noted', 'a', 'My note')$$,
	'a Note the user typed is kept while the empty fields get the rule'
);

-- Reparse of old Bookmarks: the app empties title and description, then refreshes
select api.save_bookmarks('[
	{"url": "https://github.com/a/old", "title": "Old", "description": "Old", "created_at": "2020-01-01T00:00:00Z"},
	{"url": "https://github.com/a/old-noted", "title": "Old", "note": "Kept"},
	{"url": "https://github.com/a/image", "title": "Old", "description": "Old"}
]', import_mode => true);
select is(
	(select count(*) from public.bookmarks where url like 'https://github.com/a/old%' and (needs_details or details_request is not null)),
	0::bigint, 'an import fetches no page'
);
select api.update_bookmark(b.id, jsonb_build_object('title', b.url, 'description', '')), api.refresh_bookmark(b.id)
	from public.bookmarks b where b.url like 'https://github.com/a/old%';
select pg_temp.fetched('https://github.com/a/old', pg_temp.page('https://github.com/a/old', 'GitHub - a/old: About'));
select pg_temp.fetched('https://github.com/a/old-noted', pg_temp.page('https://github.com/a/old-noted', 'GitHub - a/old-noted: About'));
select results_eq(
	$$select title, description, note from public.bookmarks where url like 'https://github.com/a/old%' order by url$$,
	$$values ('Old', 'a', 'About'), ('Old noted', 'a', 'Kept')$$,
	'Reparse applies the rule to old Bookmarks and keeps a Note that has text'
);
select api.refresh_bookmark((select id from public.bookmarks where url = 'https://github.com/a/image'), image_only => true);
select pg_temp.fetched('https://github.com/a/image', pg_temp.page('https://github.com/a/image', 'GitHub - a/image: About'));
select results_eq(
	$$select title, description, note from public.bookmarks where url = 'https://github.com/a/image'$$,
	$$values ('Old', 'Old', '')$$,
	'Refresh image writes no Note'
);

-- The title and description an app read from the page: used only when the server can't read the post itself
create function pg_temp.answered(url text, status int) returns void
language sql as $$
	insert into net._http_response (id, status_code, content_type, content, timed_out)
	select b.details_request, answered.status, 'text/html', 'Not Found', false from public.bookmarks b where b.url = answered.url;
	select public.fill_details();
$$;
create function pg_temp.texts(url text) returns text[]
language sql as $$ select array[b.title, b.description, b.note] from public.bookmarks b where b.url = texts.url $$;
select api.save_bookmarks((
	select jsonb_agg(jsonb_build_object('url', u, 'page_title', 'Read title', 'page_description', 'Read words'))
	from unnest(array['https://github.com/a/public', 'https://github.com/a/private', 'https://www.instagram.com/p/LOGIN/',
		'https://github.com/a/down', 'https://github.com/a/moved']) u
));
select api.save_bookmarks('[
	{"url": "https://github.com/a/mine", "title": "Mine", "description": "My words", "page_title": "Read title", "page_description": "Read words"},
	{"url": "https://lnkd.in/shared", "page_title": "Shared title"}
]');
select pg_temp.fetched('https://github.com/a/public', pg_temp.page('https://github.com/a/public', 'GitHub - a/public: About'));
select is(pg_temp.texts('https://github.com/a/public'), array['Public', 'a', 'About'], 'a page the server can read gets the rule, not the app''s text');
select pg_temp.answered('https://github.com/a/private', 404);
select is(pg_temp.texts('https://github.com/a/private'), array['Read title', 'Read words', ''], 'a private repo, a 404 for the server, gets the app''s text');
select pg_temp.fetched('https://www.instagram.com/p/LOGIN/', pg_temp.page('https://www.instagram.com/accounts/login/', 'Instagram', 'Log in'));
select is(pg_temp.texts('https://www.instagram.com/p/LOGIN/'), array['Read title', 'Read words', ''], 'so does a post behind a login page');
select pg_temp.answered('https://github.com/a/mine', 404);
select is(pg_temp.texts('https://github.com/a/mine'), array['Mine', 'My words', ''], 'what the user typed is kept over it');
select pg_temp.fetched('https://lnkd.in/shared', pg_temp.page('https://blog.test/a', 'A blog post', 'Words'));
select is(pg_temp.texts('https://lnkd.in/shared'), array['Shared title', 'Words', ''], 'a short link to another Site keeps the shared title, and the page fills the rest');

select pg_temp.answered('https://github.com/a/down', 503);
select is((pg_temp.texts('https://github.com/a/down'))[1], 'https://github.com/a/down', 'while a retry is due, the title waits for it');
update public.bookmarks set details_attempts = 3, details_retry_at = now() where url = 'https://github.com/a/down';
select public.fill_details();
select pg_temp.answered('https://github.com/a/down', 503);
select is(pg_temp.texts('https://github.com/a/down'), array['Read title', 'Read words', ''], 'after the last retry it gets the app''s text');

select api.update_bookmark((select id from public.bookmarks where url = 'https://github.com/a/moved'), '{"url": "https://github.com/a/other"}');
select pg_temp.answered('https://github.com/a/other', 404);
select is((pg_temp.texts('https://github.com/a/other'))[2], '', 'the text goes when the Bookmark gets another URL');

-- Formats: a missing piece goes with its separator or brackets, wherever it stands
select results_eq(
	$$select public.fill_format(f, '{"a": "A - {b}", "c": "C"}') from unnest(array[
		'{a} - {b} - {c}', '{b} | {a}', '{a} ({b})', '{c}, {b}', 'By {c}'
	]) f$$,
	$$values ('A - {b} - C'), ('A - {b}'), ('A - {b}'), ('C'), ('By C')$$,
	'a missing piece leaves no separator behind; the pieces'' own text is untouched'
);
select is(public.fill_format('By {b}', '{"a": "A"}'), null, 'a format with none of its pieces is empty');

select ok(
	not has_function_privilege('authenticated', 'public.site_details(uuid, text, text)', 'execute'),
	'the signed-in role cannot run the rules'
);

select * from finish();
rollback;
