begin;
create extension if not exists pgtap with schema extensions;
select plan(32);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'a@test.local');
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000a"}';

create function pg_temp.bm(url text) returns public.bookmarks
language sql as $$ select * from public.bookmarks b where b.url = bm.url $$;
-- Saves these URLs as the signed-in user
create function pg_temp.save(variadic urls text[]) returns void
language plpgsql as $$
begin
	set local role authenticated;
	perform api.save_bookmarks((select jsonb_agg(jsonb_build_object('url', u)) from unnest(urls) u));
	reset role;
end
$$;
-- The request in flight for the Bookmark with this URL
create function pg_temp.asked(url text) returns table (url text, headers jsonb)
language sql as $$
	select q.url, q.headers from net.http_request_queue q where q.id = (pg_temp.bm(asked.url)).details_request
$$;
-- pg_net answers that request, and the job reads the answer; no status is a network error
create function pg_temp.answered(url text, status int, body text, type text default 'application/json; charset=UTF-8') returns void
language sql as $$
	insert into net._http_response (id, status_code, content_type, content, timed_out, error_msg)
	select (pg_temp.bm(answered.url)).details_request, status, type, body, false, case when status is null then 'Couldn''t connect' end;
	select public.fill_details();
$$;
create function pg_temp.page(title text) returns text
language sql as $$ select '<html><head><title>' || title || '</title></head></html>' $$;
-- The Data API's answer for one video, with thumbnails of these sizes
create function pg_temp.video(title text, channel text, variadic sizes text[]) returns text
language sql as $$
	select jsonb_build_object('kind', 'youtube#videoListResponse', 'items', jsonb_build_array(jsonb_build_object(
		'id', 'any', 'snippet', jsonb_build_object('title', title, 'channelTitle', channel, 'description', 'Links and chapters',
			'thumbnails', (select jsonb_object_agg(s, jsonb_build_object('url', 'https://i.ytimg.com/vi/x/' || s || '.jpg')) from unnest(sizes) s)
		))))::text
$$;

-- With no key, a video's page is fetched like any other
select pg_temp.save('https://www.youtube.com/watch?v=NoKey_00000');
select results_eq(
	$$select url, headers from pg_temp.asked('https://www.youtube.com/watch?v=NoKey_00000')$$,
	$$values ('https://www.youtube.com/watch?v=NoKey_00000', '{}'::jsonb)$$,
	'with no key set, the page itself is fetched'
);
select pg_temp.answered('https://www.youtube.com/watch?v=NoKey_00000', 200, pg_temp.page('A video - YouTube'), 'text/html');
select results_eq(
	$$select title, description, note, needs_details from pg_temp.bm('https://www.youtube.com/watch?v=NoKey_00000')$$,
	$$values ('A video - YouTube', '', '', false)$$,
	'and gives the generic result'
);

select vault.create_secret('yt_secret', 'youtube_api_key');

-- A video asks the Data API
select pg_temp.save('https://www.youtube.com/watch?v=Q86qzJ1K1Ss');
select results_eq(
	$$select url, headers from pg_temp.asked('https://www.youtube.com/watch?v=Q86qzJ1K1Ss')$$,
	$$values ('https://www.googleapis.com/youtube/v3/videos?part=snippet&id=Q86qzJ1K1Ss', '{"X-Goog-Api-Key": "yt_secret"}'::jsonb)$$,
	'a video asks the Data API, the key in a header and not in the URL'
);
select pg_temp.answered('https://www.youtube.com/watch?v=Q86qzJ1K1Ss', 200, pg_temp.video(
	'Stanford CME295 Transformers & LLMs | Autumn 2025 | Lecture 9 - Recap & Current Trends', 'Stanford Online', 'default', 'medium', 'high', 'maxres'));
select results_eq(
	$$select title, description, note, cover_url, type, images, needs_details, details_request
		from pg_temp.bm('https://www.youtube.com/watch?v=Q86qzJ1K1Ss')$$,
	$$values ('Stanford CME295 Transformers & LLMs | Autumn 2025 | Lecture 9 - Recap & Current Trends', 'Stanford Online', '',
		'https://i.ytimg.com/vi/x/maxres.jpg', 'video', '{https://i.ytimg.com/vi/x/maxres.jpg}'::text[], false, null::bigint)$$,
	'it gives the title, the channel as description and the largest thumbnail as cover; the Note stays empty'
);
select isnt((pg_temp.bm('https://www.youtube.com/watch?v=Q86qzJ1K1Ss')).favicon_url, null, 'and YouTube''s icon');

-- The link forms
create temp table links (url text, video text);
insert into links values
	('https://youtube.com/watch?v=aaaaaaaaaa1&t=42s', 'aaaaaaaaaa1'),
	('https://m.youtube.com/watch?app=desktop&v=aaaaaaaaaa2#x', 'aaaaaaaaaa2'),
	('https://www.youtube.com/watch?v=aaaaaaaaaa3&list=PL123', 'aaaaaaaaaa3'),
	('https://youtu.be/aaaaaaaaaa4?si=abc', 'aaaaaaaaaa4'),
	('https://www.youtube.com/shorts/aaaaaaaaaa5?feature=share', 'aaaaaaaaaa5'),
	('http://M.YouTube.com/shorts/-aaaaaaaa_6/', '-aaaaaaaa_6'),
	('https://www.youtube.com/@stanfordonline', null),
	('https://www.youtube.com/channel/UCBa5G_ESCn8Yd4vw5U-gIcg', null),
	('https://www.youtube.com/playlist?list=PL123', null),
	('https://www.youtube.com/watch', null),
	('https://www.youtube.com/watch?v=short', null),
	('https://www.youtube.com/', null),
	('https://youtu.be/', null),
	('https://notyoutube.com/watch?v=aaaaaaaaaa7', null),
	('https://example.com/?u=https://youtu.be/aaaaaaaaaa8', null);
select pg_temp.save(variadic (select array_agg(url) from links));
select is(
	(select a.url from pg_temp.asked(l.url) a),
	coalesce('https://www.googleapis.com/youtube/v3/videos?part=snippet&id=' || l.video, l.url),
	l.url || case when l.video is null then ' fetches its page' else ' asks the Data API' end
) from links l;
select is(
	(select count(*) from links l, pg_temp.asked(l.url) a where l.video is null and a.headers <> '{}'),
	0::bigint, 'the key goes to the Data API only'
);

-- An unknown video, or a key the API refuses: the page, with what the app read of it first
create function pg_temp.fallback(url text, status int, body text) returns text[]
language plpgsql as $$
declare
	then_asked text;
begin
	perform api.save_bookmarks(jsonb_build_array(jsonb_build_object('url', fallback.url)));
	perform pg_temp.answered(fallback.url, fallback.status, fallback.body);
	then_asked := (select a.url from pg_temp.asked(fallback.url) a);
	perform pg_temp.answered(fallback.url, 200, pg_temp.page(' - YouTube'), 'text/html');
	return (select array[then_asked, b.title, b.note, b.needs_details::text] from pg_temp.bm(fallback.url) b);
end
$$;
select is(
	pg_temp.fallback('https://youtu.be/unknown0001', 200, '{"kind": "youtube#videoListResponse", "items": []}'),
	array['https://youtu.be/unknown0001', '- YouTube', '', 'false'],
	'a video the API doesn''t know gets the generic result, and is done'
);
select is(
	pg_temp.fallback('https://youtu.be/refused0001', 403, '{"error": {"code": 403, "message": "Permission denied"}}'),
	array['https://youtu.be/refused0001', '- YouTube', '', 'false'],
	'so does one the API refuses'
);
select is(
	pg_temp.fallback('https://youtu.be/garbled0001', 200, 'not json'),
	array['https://youtu.be/garbled0001', '- YouTube', '', 'false'],
	'so does an answer that is not JSON'
);

-- Temporary failures are retried like page fetches, from the API again
select pg_temp.save('https://youtu.be/flaky000001');
select pg_temp.answered('https://youtu.be/flaky000001', 503, '');
select results_eq(
	$$select needs_details, details_attempts, details_request, details_retry_at from pg_temp.bm('https://youtu.be/flaky000001')$$,
	$$values (true, 1::smallint, null::bigint, now() + interval '5 minutes')$$,
	'a 5xx from the API is retried after 5 minutes'
);
update public.bookmarks set details_retry_at = now() where url = 'https://youtu.be/flaky000001';
select public.fill_details();
select is(
	(select url from pg_temp.asked('https://youtu.be/flaky000001')),
	'https://www.googleapis.com/youtube/v3/videos?part=snippet&id=flaky000001', 'the retry asks the API again'
);
select pg_temp.answered('https://youtu.be/flaky000001', null, null);
select is(
	(select array_agg(i.reason order by i.id) from public.bookmark_issues i where i.bookmark_id = (pg_temp.bm('https://youtu.be/flaky000001')).id),
	array['YouTube''s API answered 503 (server error)', 'Network error: Couldn''t connect'],
	'the Issue log says what failed, without the key'
);

-- What the user typed stays, also on Refresh image, which takes the thumbnail
select api.save_bookmarks('[{"url": "https://youtu.be/typed000001", "title": "Mine", "description": "My words", "cover_url": "https://a.test/my.png"}]');
select pg_temp.answered('https://youtu.be/typed000001', 200, pg_temp.video('Theirs', 'Channel', 'default', 'high'));
select results_eq(
	$$select title, description, cover_url from pg_temp.bm('https://youtu.be/typed000001')$$,
	$$values ('Mine', 'My words', 'https://a.test/my.png')$$,
	'a title, description and cover the user gave are kept'
);
select api.refresh_bookmark((pg_temp.bm('https://youtu.be/typed000001')).id, image_only => true);
select pg_temp.answered('https://youtu.be/typed000001', 200, pg_temp.video('Theirs', 'Channel', 'default', 'high'));
select results_eq(
	$$select title, description, cover_url, needs_details from pg_temp.bm('https://youtu.be/typed000001')$$,
	$$values ('Mine', 'My words', 'https://i.ytimg.com/vi/x/high.jpg', false)$$,
	'Refresh image takes the thumbnail only'
);

-- Another URL while an answer is due: the old one's answer is not for it
select pg_temp.save('https://youtu.be/edited00001', 'https://a.test/edited');
create temp table due as select b.id, b.details_request from public.bookmarks b where b.url in ('https://youtu.be/edited00001', 'https://a.test/edited');
select api.update_bookmark((pg_temp.bm('https://youtu.be/edited00001')).id, '{"url": "https://a.test/other"}');
select api.update_bookmark((pg_temp.bm('https://a.test/edited')).id, '{"url": "https://youtu.be/edited00002"}');
insert into net._http_response (id, status_code, content_type, content, timed_out)
	select details_request, 200, 'application/json', pg_temp.video('Old', 'Old', 'high'), false from due;
select public.fill_details();
select results_eq(
	$$select b.title, b.description, b.needs_details, a.url from due join public.bookmarks b on b.id = due.id, pg_temp.asked(b.url) a order by b.url$$,
	$$values ('https://youtu.be/edited00001', '', true, 'https://a.test/other'),
		('https://a.test/edited', '', true, 'https://www.googleapis.com/youtube/v3/videos?part=snippet&id=edited00002')$$,
	'a Bookmark whose URL changes while it waits asks again for the new one'
);
select api.update_bookmark((pg_temp.bm('https://a.test/other')).id, '{"url": "mailto:a@b.test"}');
select is((select b.needs_details from public.bookmarks b join due on due.id = b.id where b.url like 'mailto:%'), false, 'and one changed to a URL that is no page stops waiting');

select ok(
	not has_function_privilege('authenticated', 'public.ask_details(text)', 'execute'),
	'the signed-in role cannot run the function that reads the key'
);

select * from finish();
rollback;
