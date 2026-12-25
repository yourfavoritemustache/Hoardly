-- YouTube's Site rule. YouTube blocks the page fetch from Supabase, so a video's title, channel and thumbnail come from
-- the YouTube Data API. Needs the Vault secret youtube_api_key: without it, or when the API gives no video, the page is
-- fetched like any other.

-- The request in flight (details_request) asks the Data API, not the page
alter table public.bookmarks add column details_api boolean not null default false;

-- The id of the YouTube video a URL leads to; null for channels, playlists and any other page.
-- The apps know the same URLs (src/data/helpers/bookmarks/siteRules.js).
create function public.youtube_video(url text) returns text
language sql immutable as $$
	select (regexp_match(url, '^https?://(?:(?:www\.|m\.)?youtube\.com(?::\d+)?/(?:shorts/|watch/?\?(?:[^#]*&)?v=)|(?:www\.)?youtu\.be(?::\d+)?/)([a-z0-9_-]{11})(?:[/?&#]|$)', 'i'))[1]
$$;

-- As in site_rules.sql, plus YouTube.
create or replace function public.site_formats(site text, out title text, out description text)
language sql immutable as $$
	select f.title, f.description
	from (values
		('instagram', '{handle}', '{name} {handle}'),
		('facebook', '{handle}', '{handle}'),
		('linkedin', '{name}', '{name}'),
		('github', '{repo}', '{username}'),
		('youtube', '{title}', '{channel}')
	) f (site, title, description)
	where f.site = site_formats.site
$$;

-- A video's details from the Data API's answer, in the columns of page_details; all null when it holds no video.
create function public.youtube_details(
	answer text,
	out title text, out description text, out cover_url text, out favicon_url text, out type text, out images text[]
)
language plpgsql immutable as $$
declare
	video jsonb := case when pg_input_is_valid(answer, 'jsonb') then answer::jsonb #> '{items,0,snippet}' end;
	formats record;
	pieces jsonb;
begin
	if video ->> 'title' is null then
		return;
	end if;
	pieces := jsonb_build_object('title', video ->> 'title', 'channel', video ->> 'channelTitle');
	select * into formats from public.site_formats('youtube');
	title := public.fill_format(formats.title, pieces);
	description := public.fill_format(formats.description, pieces);
	-- The largest there is; old and low-resolution videos lack the first two
	cover_url := coalesce(
		video #>> '{thumbnails,maxres,url}', video #>> '{thumbnails,standard,url}', video #>> '{thumbnails,high,url}',
		video #>> '{thumbnails,medium,url}', video #>> '{thumbnails,default,url}'
	);
	favicon_url := 'https://www.youtube.com/favicon.ico';
	type := 'video';
	images := array_remove(array[cover_url], null);
end
$$;

-- Asks pg_net for what gives the URL's details: the Data API for a YouTube video when there is a key, else the page.
-- The key goes in a header: a URL can end up in an error message, and so in the Issue log.
create function public.ask_details(url text, out request bigint, out api boolean)
language plpgsql as $$
declare
	video text := public.youtube_video(url);
	key text;
begin
	if video is not null then
		key := (select nullif(btrim(decrypted_secret, E' \t\r\n'), '') from vault.decrypted_secrets where name = 'youtube_api_key');
	end if;
	api := key is not null;
	request := case
		when api then net.http_get(
			'https://www.googleapis.com/youtube/v3/videos?part=snippet&id=' || video,
			headers => jsonb_build_object('X-Goog-Api-Key', key), timeout_milliseconds => 20000
		)
		else net.http_get(url, timeout_milliseconds => 20000)
	end;
end
$$;
revoke execute on function public.youtube_video, public.youtube_details, public.ask_details from public, anon, authenticated;

-- As in site_rules.sql, but through ask_details, and another URL asks again if details are still due: an answer to the
-- old one is not for it. Security definer, because the signed-in role can't read the Vault.
create or replace function public.request_details() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
	if tg_op = 'UPDATE' and new.url is distinct from old.url then
		new.page_title := null;
		new.page_description := null;
		new.details_request := null;
		new.details_retry_at := null;
		new.details_attempts := 0;
	end if;
	if new.needs_details and new.details_request is null and new.details_retry_at is null then
		if new.url ~* '^https?://' then
			select a.request, a.api into new.details_request, new.details_api from public.ask_details(new.url) a;
		else
			new.needs_details := false;
		end if;
	end if;
	return new;
end
$$;

-- As in site_rules.sql, plus the Data API's answers. One with no video (unknown, private, key refused, quota used up) is
-- followed by a fetch of the page, read on a later run.
create or replace function public.fill_details() returns void
language plpgsql as $$
declare
	x record;
	p record;
	s record;
	source text;
	-- Whether the answer is of a type Hoardly can read
	readable boolean;
	reason text;
	retry timestamptz;
	cover text;
begin
	for x in
		select b.id, b.url, b.replace_cover, b.details_api, r.status_code, r.timed_out, r.error_msg, r.content_type, r.content
		from public.bookmarks b join net._http_response r on r.id = b.details_request
		where b.needs_details
	loop
		if x.timed_out or x.status_code is null or x.status_code = 429 or x.status_code >= 500 then
			update public.bookmarks b set
				details_request = null,
				details_attempts = b.details_attempts + 1,
				needs_details = b.details_attempts < 3,
				details_retry_at = now() + (array['5 minutes', '1 hour', '24 hours']::interval[])[b.details_attempts + 1]
			where b.id = x.id
			returning b.details_retry_at into retry;
			source := case when x.details_api then 'YouTube''s API' else 'Page' end;
			reason := case
				when x.timed_out then 'Timed out after 20 s'
				when x.status_code is null then 'Network error: ' || coalesce(x.error_msg, 'no answer')
				when x.status_code = 429 then source || ' answered 429 (rate-limited)'
				else format('%s answered %s (server error)', source, x.status_code)
			end;
			perform public.log_issue(x.id, reason || case when retry is null then ', gave up after 3 retries' else '' end, retry);
			if retry is null then
				perform public.use_page_text(x.id);
			end if;
			continue;
		end if;
		if x.details_api then
			select * into p from public.youtube_details(case when x.status_code between 200 and 299 then x.content end);
			if p.title is null then
				update public.bookmarks b set
					details_request = net.http_get(b.url, timeout_milliseconds => 20000), details_api = false
				where b.id = x.id;
				continue;
			end if;
		end if;
		if x.status_code between 200 and 299 then
			readable := x.details_api
				or coalesce(x.content_type, 'text/html') ~* '^\s*(text/html|application/xhtml|image/|video/|audio/|application/pdf)';
			-- An answer Hoardly can't read is no success: it keeps the earlier entries
			if readable then
				delete from public.bookmark_issues i where i.bookmark_id = x.id;
			end if;
			-- The API's answer is no page: p has its details already, and the page's rule finds nothing
			select * into s from public.site_details(x.url, case when not x.details_api then x.content end);
			if not x.details_api then
				select * into p from public.page_details(x.url, x.content_type, x.content);
				-- True when all its columns are null
				if s is null then
					perform public.use_page_text(x.id);
				end if;
			end if;
			update public.bookmarks b set
				title = case when b.title in ('', b.url) then coalesce(s.title, p.title, b.title) else b.title end,
				description = case when b.description = '' then coalesce(s.description, p.description, '') else b.description end,
				note = case when b.note = '' and not b.replace_cover then coalesce(s.note, '') else b.note end,
				cover_url = case when b.replace_cover then coalesce(p.cover_url, b.cover_url) else coalesce(b.cover_url, p.cover_url) end,
				favicon_url = coalesce(b.favicon_url, p.favicon_url),
				type = case when b.type = 'link' then coalesce(p.type, 'link') else b.type end,
				images = public.merge_images(b.images, p.images)
			where b.id = x.id
			returning b.cover_url into cover;
			if not readable then
				perform public.log_issue(x.id, format('Answered with %s, not a page Hoardly can read', split_part(x.content_type, ';', 1)));
			-- Video, audio and PDFs have no cover to find; Refresh image logs a page with none though the old one stays
			elsif (cover is null or (x.replace_cover and p.cover_url is null)) and coalesce(x.content_type, 'text/html') ~* 'html' then
				perform public.log_issue(x.id, 'Page read, but no image found for the cover');
			end if;
		else
			perform public.log_issue(x.id, format('Page answered %s', x.status_code) || case
				when x.status_code in (404, 410) then ' (dead link)'
				when x.status_code in (401, 403) then ' (blocked)'
				else ''
			end);
			perform public.use_page_text(x.id);
		end if;
		update public.bookmarks b set needs_details = false, details_request = null, details_retry_at = null, replace_cover = false
		where b.id = x.id;
	end loop;

	update public.bookmarks b set
		(details_request, details_api) = (select a.request, a.api from public.ask_details(b.url) a),
		details_retry_at = null
	where b.needs_details and b.details_request is null and b.details_retry_at <= now();
end
$$;
