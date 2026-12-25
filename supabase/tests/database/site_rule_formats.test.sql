begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

insert into auth.users (id, email) values
	('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
	('00000000-0000-0000-0000-00000000000b', 'b@test.local');

create function pg_temp.as_user(letter text) returns void
language sql as $$
	select set_config('request.jwt.claims', format('{"sub": "00000000-0000-0000-0000-00000000000%s"}', letter), true);
$$;
-- The signed-in user's rule for this Site, as the Settings page gets it
create function pg_temp.rule(site text) returns jsonb
language sql as $$ select r from jsonb_array_elements(api.get_site_rules()) r where r ->> 'site' = rule.site $$;
create function pg_temp.formats(site text) returns text[]
language sql as $$ select array[r ->> 'title', r ->> 'description', r ->> 'changed'] from pg_temp.rule(formats.site) r $$;
create function pg_temp.page(url text, title text, description text) returns text
language sql as $$
	select format('<html><head><meta property="og:title" content="%s"><meta property="og:description" content="%s"><meta property="og:url" content="%s"></head></html>',
		page.title, page.description, page.url)
$$;
-- pg_net answers the request in flight for the signed-in user's Bookmark with this URL, and the job reads the answer
create function pg_temp.fetched(url text, html text) returns text[]
language plpgsql as $$
declare
	bid bigint := (select b.id from public.bookmarks b where b.url = fetched.url and b.owner_id = auth.uid());
begin
	insert into net._http_response (id, status_code, content_type, content, timed_out)
	select b.details_request, 200, 'text/html', fetched.html, false from public.bookmarks b where b.id = bid;
	perform public.fill_details();
	return (select array[b.title, b.description, b.note] from public.bookmarks b where b.id = bid);
end
$$;
-- What a Bookmark saved with this URL gets from the page: {title, description, note}
create function pg_temp.saved(url text, html text) returns text[]
language plpgsql as $$
begin
	set local role authenticated;
	perform api.save_bookmarks(jsonb_build_array(jsonb_build_object('url', saved.url)));
	reset role;
	return pg_temp.fetched(saved.url, saved.html);
end
$$;
create function pg_temp.repo(name text) returns text
language sql as $$
	select pg_temp.page('https://github.com/jane/' || name, format('GitHub - jane/%s: About it', name), 'Contribute to ' || name)
$$;

select pg_temp.as_user('a');
select pg_temp.saved('https://github.com/jane/before', pg_temp.repo('before'));
set local role authenticated;

-- The list
select is(
	(select array_agg(r ->> 'name') from jsonb_array_elements(api.get_site_rules()) r),
	array['Instagram', 'Facebook', 'LinkedIn', 'GitHub', 'YouTube'],
	'every Site with a rule is listed'
);
select is(
	pg_temp.rule('github'),
	'{"site": "github", "name": "GitHub", "title": "{repo}", "description": "{username}", "changed": false, "pieces": ["repo", "username"]}',
	'each with its formats, the shipped ones at first, and its pieces'
);

select is(
	(select array_agg(r.site order by r.site) from public.site_rules() r, public.site_formats(r.site) f
		where public.clean_format(r.site, f.title) = f.title and public.clean_format(r.site, f.description) = f.description),
	array['facebook', 'github', 'instagram', 'linkedin', 'youtube'], 'every Site''s shipped formats hold only its own pieces'
);

-- Saving
select api.save_site_rule('github', E'  {username}:\n{repo} ', 'Repo of {username}');
select is(pg_temp.formats('github'), array['{username}: {repo}', 'Repo of {username}', 'true'], 'saved formats are kept, on one line');
select is(pg_temp.formats('youtube'), array['{title}', '{channel}', 'false'], 'the other Sites keep theirs');

-- Unknown pieces
select throws_ok(
	$$select api.save_site_rule('github', '{foo} {repo}', '')$$, '22023',
	'{foo} is not a piece of GitHub. Its pieces: {repo}, {username}', 'an unknown piece in the title is refused, with the reason'
);
select throws_ok($$select api.save_site_rule('github', '{repo}', '{name}')$$, '22023', null, 'so is another Site''s piece in the description');
select throws_ok($$select api.save_site_rule('github', '{user name}', '')$$, '22023', null, 'so is one that is no single word');
select throws_ok($$select api.save_site_rule('github', '{Repo}', '')$$, '22023', null, 'so is one in other letter case');
select throws_ok($$select api.save_site_rule('example', 'x', 'x')$$, '22023', 'unknown Site: example', 'so is a Site with no rule');
select throws_ok($$select api.save_site_rule('github', repeat('x', 501), '')$$, '22023', null, 'so is a format over 500 characters');
select is(pg_temp.formats('github'), array['{username}: {repo}', 'Repo of {username}', 'true'], 'a refused format changes nothing');

-- The preview
select is(
	api.preview_site_rule('github', ' {repo} ({username})', 'Code'),
	'{"title": "Bread recipes (jane-doe)", "description": "Recipes for fresh bread - jane-doe/bread-recipes"}',
	'the preview fills the formats from the example; one with no piece gives the page''s own text'
);
select throws_ok($$select api.preview_site_rule('github', '{foo}', '')$$, '22023', null, 'it refuses an unknown piece too');

reset role;

-- New Bookmarks and Reparse
select is(
	pg_temp.saved('https://github.com/jane/my-repo', pg_temp.repo('my-repo')),
	array['jane: My repo', 'Repo of jane', 'About it'],
	'a new Bookmark gets the changed formats; the Note stays the post''s own text'
);
select is(
	(select array[title, description] from public.bookmarks where url = 'https://github.com/jane/before'),
	array['Before', 'jane'], 'an older Bookmark doesn''t change'
);
select api.update_bookmark(b.id, jsonb_build_object('title', b.url, 'description', '')), api.refresh_bookmark(b.id)
	from public.bookmarks b where b.url = 'https://github.com/jane/before';
select is(
	pg_temp.fetched('https://github.com/jane/before', pg_temp.repo('before')),
	array['jane: Before', 'Repo of jane', 'About it'], 'until it is reparsed'
);

-- Formats that come out empty: the page's own text, also when an app sent what it read and the post has no Note
select api.save_site_rule('github', '', '');
select api.save_bookmarks('[{"url": "https://github.com/jane/bare", "page_title": "Read title", "page_description": "Read words"}]');
select is(
	pg_temp.fetched('https://github.com/jane/bare', pg_temp.page('https://github.com/jane/bare', 'GitHub - jane/bare', 'Contribute to bare')),
	array['GitHub - jane/bare', 'Contribute to bare', ''], 'empty formats give the page''s own text, from every app'
);

-- YouTube, through its Data API
select vault.create_secret('yt_secret', 'youtube_api_key');
create function pg_temp.video(url text) returns text[]
language plpgsql as $$
begin
	return pg_temp.saved(video.url,
		'{"items": [{"snippet": {"title": "How to bake", "channelTitle": "Jane Bakes", "description": "Five steps.\n\nFlour first."}}]}');
end
$$;
select api.save_site_rule('youtube', '{channel} | {title}', '');
select is(
	pg_temp.video('https://youtu.be/aaaaaaaaaa1'), array['Jane Bakes | How to bake', 'Five steps. Flour first.', ''],
	'a YouTube video does too; an empty description format gives the video''s own description'
);
select api.save_site_rule('youtube', '', '{channel}');
select is(
	pg_temp.video('https://youtu.be/aaaaaaaaaa2'), array['How to bake', 'Jane Bakes', ''],
	'and an empty title format the video''s own title'
);

-- What the preview shows is what a page with the example's texts gives
select api.save_site_rule('instagram', 'By {name} - {handle}', '');
select is(
	(pg_temp.saved('https://www.instagram.com/p/AAA/', pg_temp.page('https://www.instagram.com/jane.doe/p/AAA/',
		'Jane Doe on Instagram: &quot;Fresh bread&quot;', '12 likes, 3 comments - jane.doe on December 1, 2026: &quot;Fresh bread&quot;')))[1:2],
	(select array[p ->> 'title', p ->> 'description'] from api.preview_site_rule('instagram', 'By {name} - {handle}', '') p),
	'a save gives what the preview showed'
);

-- Another user
select pg_temp.as_user('b');
select is(
	pg_temp.saved('https://github.com/jane/my-repo', pg_temp.repo('my-repo')),
	array['My repo', 'jane', 'About it'], 'another user''s Bookmarks get the shipped formats'
);
set local role authenticated;
select is(pg_temp.formats('github'), array['{repo}', '{username}', 'false'], 'and their Settings show them');
reset role;

-- Reset, and formats Hoardly ships later
select pg_temp.as_user('a');
set local role authenticated;
select api.reset_site_rule('github');
select is(pg_temp.formats('github'), array['{repo}', '{username}', 'false'], 'a reset brings back the shipped formats');
select api.save_site_rule('github', '{username}', '{repo}');
select is(
	(select r ->> 'changed' from jsonb_array_elements(api.save_site_rule('github', '{repo}', '{username}')) r where r ->> 'site' = 'github'),
	'false', 'saving the shipped formats counts as no change'
);
reset role;
create or replace function public.site_formats(site text, out title text, out description text)
language sql immutable as $$ select 'New {' || r.pieces[1] || '}', '' from public.site_rules() r where r.site = site_formats.site $$;
select is(
	pg_temp.saved('https://github.com/jane/later', pg_temp.repo('later')),
	array['New Later', 'Contribute to later', 'About it'], 'a Site the user didn''t change follows later changes to the shipped formats'
);
select is(pg_temp.formats('instagram'), array['By {name} - {handle}', '', 'true'], 'one the user changed keeps theirs');

select * from finish();
rollback;
