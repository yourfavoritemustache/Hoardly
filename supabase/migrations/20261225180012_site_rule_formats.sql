-- Each user's own Site rule formats. Settings shows every Site with a rule, its formats, the pieces they can hold and a
-- preview from a fixed example. A Site the user never changed has no formats stored, so it follows site_formats.

-- {site: {title, description}}, only the Sites the user changed; written by save_site_rule, which checks the formats
alter table public.settings add column site_formats jsonb not null default '{}' check (jsonb_typeof(site_formats) = 'object');

-- The Sites with a rule, in the order Settings lists them. pieces: what site_details (youtube_details for YouTube) finds;
-- example: a value for each. page_title and page_description: the example page's own text, for a format that comes out empty.
create function public.site_rules()
returns table (site text, name text, pieces text[], example jsonb, page_title text, page_description text)
language sql immutable as $$
	values
		('instagram', 'Instagram', array['name', 'handle'], '{"name": "Jane Doe", "handle": "@jane.doe"}'::jsonb,
			'Jane Doe on Instagram: "Fresh bread"', '12 likes, 3 comments - jane.doe on December 1, 2026: "Fresh bread"'),
		('facebook', 'Facebook', array['handle'], '{"handle": "@jane.doe"}',
			'1.2K views · 34 reactions | Fresh bread', 'Fresh bread'),
		('linkedin', 'LinkedIn', array['name'], '{"name": "Jane Doe"}',
			'I baked bread today. | Jane Doe', 'I baked bread today.'),
		('github', 'GitHub', array['repo', 'username'], '{"repo": "Bread recipes", "username": "jane-doe"}',
			'GitHub - jane-doe/bread-recipes: Recipes for fresh bread', 'Recipes for fresh bread - jane-doe/bread-recipes'),
		('youtube', 'YouTube', array['title', 'channel'], '{"title": "How to bake bread", "channel": "Jane Bakes"}',
			'How to bake bread', 'Fresh bread in five steps.')
$$;

-- The formats this user's Bookmarks of a Site get: their own, else the shipped ones.
create function public.owner_formats(owner uuid, site text, out title text, out description text)
language sql stable as $$
	select coalesce(s.site_formats -> owner_formats.site ->> 'title', f.title),
		coalesce(s.site_formats -> owner_formats.site ->> 'description', f.description)
	from public.site_formats(owner_formats.site) f
	left join public.settings s on s.owner_id = owner_formats.owner
$$;

-- A format the user typed, on one line; refused when it holds a {piece} the Site doesn't have.
create function public.clean_format(site text, format text) returns text
language plpgsql immutable as $$
declare
	rule record;
	unknown text;
begin
	select * into rule from public.site_rules() r where r.site = clean_format.site;
	if not found then
		raise exception 'unknown Site: %', site using errcode = '22023';
	end if;
	format := btrim(regexp_replace(coalesce(format, ''), '[\s[:cntrl:]]+', ' ', 'g'));
	if length(format) > 500 then
		raise exception 'A format can have up to 500 characters' using errcode = '22023';
	end if;
	select m[1] into unknown from regexp_matches(format, '\{([^{}]*)\}', 'g') m where m[1] <> all (rule.pieces) limit 1;
	if found then
		raise exception '{%} is not a piece of %. Its pieces: {%}', unknown, rule.name, array_to_string(rule.pieces, '}, {')
			using errcode = '22023';
	end if;
	return format;
end
$$;
revoke execute on function public.site_rules, public.owner_formats, public.clean_format from public, anon;
grant execute on function public.site_rules, public.owner_formats, public.clean_format, public.site_formats, public.fill_format
	to authenticated;

-- The Site rules page: [{site, name, title, description, changed, pieces}], every Site with a rule. title and
-- description are the user's formats; changed is false while they are the shipped ones.
create function api.get_site_rules() returns jsonb
language sql stable as $$
	select jsonb_agg(jsonb_build_object(
		'site', r.site, 'name', r.name, 'pieces', r.pieces, 'title', f.title, 'description', f.description,
		'changed', exists (select from public.settings s where s.site_formats ? r.site)
	) order by r.n)
	from public.site_rules() with ordinality r (site, name, pieces, example, page_title, page_description, n),
		lateral public.owner_formats((select auth.uid()), r.site) f
$$;

-- Saves the user's formats of a Site, for new Bookmarks and Reparse; the shipped ones count as no change. An empty
-- format, or one with no piece, gives the page's own text. Returns get_site_rules.
create function api.save_site_rule(site text, title text, description text) returns jsonb
language plpgsql as $$
begin
	title := public.clean_format(site, title);
	description := public.clean_format(site, description);
	perform api.get_settings();
	update public.settings s set site_formats = case
		when exists (
			select from public.site_formats(save_site_rule.site) f
			where f.title = save_site_rule.title and f.description = save_site_rule.description
		) then s.site_formats - save_site_rule.site
		else s.site_formats || jsonb_build_object(
			save_site_rule.site, jsonb_build_object('title', save_site_rule.title, 'description', save_site_rule.description)
		)
	end
	where s.owner_id = (select auth.uid());
	return api.get_site_rules();
end
$$;

-- Brings back the shipped formats of a Site. Returns get_site_rules.
create function api.reset_site_rule(site text) returns jsonb
language plpgsql as $$
begin
	update public.settings s set site_formats = s.site_formats - reset_site_rule.site where s.owner_id = (select auth.uid());
	return api.get_site_rules();
end
$$;

-- {title, description} the Site's example gets with these formats, saved or not.
create function api.preview_site_rule(site text, title text, description text) returns jsonb
language sql stable as $$
	select jsonb_build_object(
		'title', coalesce(public.fill_format(f.title, r.example), r.page_title),
		'description', coalesce(public.fill_format(f.description, r.example), r.page_description)
	)
	from (values (
		public.clean_format(preview_site_rule.site, preview_site_rule.title),
		public.clean_format(preview_site_rule.site, preview_site_rule.description)
	)) f (title, description)
	left join public.site_rules() r on r.site = preview_site_rule.site
$$;

drop function public.site_details(text, text);
drop function public.youtube_details(text);

-- As in site_rules.sql, with the formats of owner: what the page's Site rule gives; all null for a page with no rule.
-- matched: the page has a Note or any piece, whether the formats use it or not. note is the post's own text (GitHub: the
-- About).
-- The page's og:url must be a page of the same Site with a rule: a login page in place of the post has another one.
create function public.site_details(
	owner uuid, url text, html text, out title text, out description text, out note text, out matched boolean
)
language plpgsql stable as $$
declare
	saved record;
	page record;
	formats record;
	pieces jsonb;
	og_title text;
	og_description text;
	handle_path text;
	handle text;
	repo text;
	m text[];
begin
	select * into saved from public.site_page(url);
	if saved.site is null or html is null then
		return;
	end if;
	html := left(html, 2000000);
	select * into page from public.site_page(public.meta_lines(html, 'og:url'));
	if page.site is distinct from saved.site or page.short then
		return;
	end if;
	og_title := coalesce(public.meta_lines(html, 'og:title'), '');
	og_description := public.meta_lines(html, 'og:description');

	case page.site
		when 'instagram' then
			-- 'Name on Instagram: "caption"', or 'Name on Instagram' without one
			m := regexp_match(og_title, '^(.*?) [[:alpha:]]+ Instagram: ["“](.*)["”]$');
			note := coalesce(m[2],
				-- '12 likes, 3 comments - handle on December 1, 2026: "caption". '
				(regexp_match(og_description, '^[^"“]*: ["“](.*)["”]\.?$'))[1]);
			handle_path := '^/(?!share/)([\w.]+)/(?:p|reel|reels|tv)/';
			handle := coalesce((regexp_match(page.path, handle_path))[1], (regexp_match(saved.path, handle_path))[1]);
			pieces := jsonb_build_object(
				'name', coalesce(m[1], (regexp_match(og_title, '^(.*) on Instagram$'))[1]), 'handle', '@' || handle);
		when 'facebook' then
			-- 'views · reactions | caption', the counts in any language (Arabic, Persian and Hindi digits too); or one count,
			-- when what follows it starts as the description does, line breaks aside
			m := regexp_match(og_title, '^([^|\n]*[\d٠-٩۰-۹०-९][^|\n]*) \| (.*)$');
			note := case
				when m[1] ~ '[\d٠-٩۰-۹०-९].* · .*[\d٠-٩۰-۹०-९]' or og_description is null
					or starts_with(regexp_replace(m[2], '\s+', ' ', 'g'), left(regexp_replace(og_description, '\s+', ' ', 'g'), 10))
				then m[2]
				else og_description
			end;
			-- A number in its place is an id
			handle_path := '^/(?!share/|\d+/)([\w.-]+)/(?:posts|videos|photos)/';
			handle := coalesce((regexp_match(page.path, handle_path))[1], (regexp_match(saved.path, handle_path))[1]);
			pieces := jsonb_build_object('handle', '@' || handle);
		when 'linkedin' then
			-- 'First sentence | Name', at times with ' | 12 comments' after it, in any language
			m := regexp_match(regexp_replace(og_title, ' \| [\d.,]+ [^\s|]+$', ''), ' \| ([^|\n]+)$');
			note := og_description;
			pieces := jsonb_build_object('name', nullif(m[1], 'LinkedIn'));
		when 'github' then
			-- 'GitHub - user/repo: About'; other pages with such a URL (github.com/topics/ai) have another title
			m := regexp_match(og_title, '^GitHub - ([^/\s]+)/([^:\s]+)(?:: (.*))?$');
			if m is null then
				return;
			end if;
			note := m[3];
			repo := btrim(replace(m[2], '-', ' '));
			pieces := jsonb_build_object('repo', upper(left(repo, 1)) || substr(repo, 2), 'username', m[1]);
	end case;

	note := nullif(btrim(note, E' \n'), '');
	matched := note is not null or exists (select from jsonb_each_text(pieces) e where e.value is not null);
	select * into formats from public.owner_formats(owner, page.site);
	title := public.fill_format(formats.title, pieces);
	description := public.fill_format(formats.description, pieces);
end
$$;

-- As in youtube.sql, with the formats of owner: a video's details from the Data API's answer, in the columns of
-- page_details; all null when it holds no video. A format that comes out empty gives the video's own title, or its
-- description, shortened.
create function public.youtube_details(
	owner uuid, answer text,
	out title text, out description text, out cover_url text, out favicon_url text, out type text, out images text[]
)
language plpgsql stable as $$
declare
	video jsonb := case when pg_input_is_valid(answer, 'jsonb') then answer::jsonb #> '{items,0,snippet}' end;
	own_description text := nullif(btrim(regexp_replace(video ->> 'description', '\s+', ' ', 'g')), '');
	formats record;
	pieces jsonb;
begin
	if video ->> 'title' is null then
		return;
	end if;
	pieces := jsonb_build_object('title', video ->> 'title', 'channel', video ->> 'channelTitle');
	select * into formats from public.owner_formats(owner, 'youtube');
	title := coalesce(public.fill_format(formats.title, pieces), video ->> 'title');
	description := coalesce(public.fill_format(formats.description, pieces), case
		when length(own_description) > 160 then left(own_description, 157) || '...' else own_description
	end);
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
revoke execute on function public.site_details, public.youtube_details from public, anon, authenticated;

-- As in youtube.sql, with the formats of the Bookmark's owner. What an app read of the page comes first only when the rule
-- matched nothing, not when the user's formats are empty.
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
		select b.id, b.owner_id, b.url, b.replace_cover, b.details_api, r.status_code, r.timed_out, r.error_msg, r.content_type, r.content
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
			select * into p from public.youtube_details(x.owner_id, case when x.status_code between 200 and 299 then x.content end);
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
			select * into s from public.site_details(x.owner_id, x.url, case when not x.details_api then x.content end);
			if not x.details_api then
				select * into p from public.page_details(x.url, x.content_type, x.content);
				if s.matched is not true then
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
