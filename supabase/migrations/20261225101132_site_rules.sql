-- Site rules: a Bookmark of a post on Instagram, Facebook or LinkedIn, or of a GitHub repo, gets a clean title,
-- description and Note. site_details finds the named pieces ({name}, {handle}, …) in the page, the Site's formats
-- (site_formats) arrange them, and fill_details writes the result in the Bookmark's empty fields.

-- Text from HTML with its character references decoded, white space as it is.
create function public.html_decode(s text) returns text
language plpgsql immutable as $$
declare
	m text[];
	code int;
begin
	for m in select regexp_matches(s, '(&#(?:([0-9]{1,7})|[xX]([0-9a-fA-F]{1,6}));)', 'g') loop
		code := coalesce(m[2]::int, ('x' || lpad(m[3], 8, '0'))::bit(32)::int);
		if code between 1 and 1114111 and code not between 55296 and 57343 then
			s := replace(s, m[1], chr(code));
		end if;
	end loop;
	s := replace(replace(replace(replace(replace(s, '&quot;', '"'), '&apos;', ''''), '&lt;', '<'), '&gt;', '>'), '&nbsp;', ' ');
	return replace(s, '&amp;', '&');
end
$$;

-- Text from HTML: character references decoded, white space collapsed; null when empty.
create or replace function public.html_text(s text) returns text
language sql immutable as $$
	select nullif(btrim(regexp_replace(public.html_decode(s), '\s+', ' ', 'g')), '')
$$;

-- As html_text, but line breaks stay.
create function public.html_lines(s text) returns text
language sql immutable as $$
	select nullif(btrim(regexp_replace(regexp_replace(regexp_replace(
		public.html_decode(s), '\r\n?', E'\n', 'g'), '[ \t\f\v\u00a0]+', ' ', 'g'), ' ?\n ?', E'\n', 'g'), E' \n'), '')
$$;

-- The content of a page's first <meta property|name="key"> that has one, with its line breaks.
create function public.meta_lines(html text, key text) returns text
language sql immutable as $$
	select x.val
	from regexp_matches(html, '<meta\s(?:[^>"'']|"[^"]*"|''[^'']*'')*>', 'gi') with ordinality m (tag, n),
		lateral regexp_match(m.tag[1], '\scontent\s*=\s*(?:"([^"]*)"|''([^'']*)'')', 'i') c,
		lateral public.html_lines(coalesce(c[1], c[2])) x (val)
	where lower(public.html_attr(m.tag[1], '(?:property|name)')) = meta_lines.key and x.val is not null
	order by m.n limit 1
$$;

-- The formats of each Site that has a rule. {piece} stands for what site_details finds in the page.
create function public.site_formats(site text, out title text, out description text)
language sql immutable as $$
	select f.title, f.description
	from (values
		('instagram', '{handle}', '{name} {handle}'),
		('facebook', '{handle}', '{handle}'),
		('linkedin', '{name}', '{name}'),
		('github', '{repo}', '{username}')
	) f (site, title, description)
	where f.site = site_formats.site
$$;

-- A format with its pieces filled in. A missing piece goes with the brackets around it and the separator before it
-- (after it, at the start); null when none of the format's pieces is there.
create function public.fill_format(format text, pieces jsonb) returns text
language plpgsql immutable as $$
declare
	-- Stands for a missing piece
	gap constant text := E'\x01';
	separators constant text := '[-\s|·•–—,:;/]*';
	res text := '';
	part text;
	found_any boolean := false;
begin
	for part in select m[1] from regexp_matches(format, '\{(\w+)\}', 'g') m loop
		if nullif(pieces ->> part, '') is null then
			format := replace(format, '{' || part || '}', gap);
		else
			found_any := true;
		end if;
	end loop;
	if not found_any then
		return null;
	end if;
	format := regexp_replace(format, '[(\[]\s*' || gap || '\s*[)\]]', gap, 'g');
	format := regexp_replace(format, '^(?:\s*' || gap || separators || ')+', '');
	format := regexp_replace(format, separators || gap, '', 'g');
	-- In one pass, so a piece's own text is never read as a format
	for part in select m[1] from regexp_matches(format, '(\{\w+\}|[^{]+|\{)', 'g') m loop
		res := res || case when part ~ '^\{\w+\}$' then pieces ->> btrim(part, '{}') else part end;
	end loop;
	return nullif(btrim(res), '');
end
$$;

-- The Site of a URL whose page has a rule, and the URL's path with its query. site is null for any other page.
-- short: a link that only redirects, so its path says nothing about the page.
-- The apps leave out the page's title and description for the same URLs (src/data/helpers/bookmarks/siteRules.js), but
-- there GitHub's own pages (github.com/topics/ai) are listed out; here site_details tells them by their title.
create function public.site_page(url text, out site text, out path text, out short boolean)
language plpgsql immutable as $$
declare
	host text := lower((regexp_match(url, '^https?://(?:www\.)?([^/?#:@]+)', 'i'))[1]);
	-- The paths of the Site's pages with a rule
	pages text;
begin
	path := coalesce((regexp_match(url, '^https?://[^/?#]+(/[^#]*)', 'i'))[1], '/');
	site := case
		when host ~ '(^|\.)(instagram\.com|instagr\.am)$' then 'instagram'
		when host ~ '(^|\.)(facebook\.com|fb\.watch)$' then 'facebook'
		when host ~ '(^|\.)(linkedin\.com|lnkd\.in)$' then 'linkedin'
		when host = 'github.com' then 'github'
	end;
	short := host in ('lnkd.in', 'fb.watch') or (site = 'facebook' and path ~ '^/share/[^/?]');
	pages := case site
		when 'instagram' then '^/([^/?]+/)?(p|reel|reels|tv)/(?!audio/)[^/?]'
		when 'facebook' then
			'^/(reel/[^/?]|[^/?]+/(posts|videos|photos)/[^/?]|groups/[^/?]+/(posts|permalink)/[^/?]|watch/?\?(.*&)?v=|(permalink|story)\.php\?|photo(\.php)?/?\?(.*&)?fbid=)'
		when 'linkedin' then '^/(posts|feed/update)/[^/?]'
		when 'github' then '^/[^/?]+/[^/?]+/?(\?|$)'
	end;
	if not short and path !~ pages then
		site := null;
	end if;
end
$$;

-- What the page's Site rule gives; all null for a page with no rule. note is the post's own text (GitHub: the About).
-- The page's og:url must be a page of the same Site with a rule: a login page in place of the post has another one.
create function public.site_details(url text, html text, out title text, out description text, out note text)
language plpgsql immutable as $$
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
	select * into formats from public.site_formats(page.site);
	title := public.fill_format(formats.title, pieces);
	description := public.fill_format(formats.description, pieces);
end
$$;
revoke execute on function public.html_decode, public.html_lines, public.meta_lines, public.site_formats,
	public.fill_format, public.site_page, public.site_details from public, anon, authenticated;

-- What an app read of the page when it saved the Bookmark (the extension in the user's own browser, Android from the
-- share), as opposed to what the user typed. Stands in when the server can't read the page: a private repo, a login page.
alter table public.bookmarks
	add column page_title text,
	add column page_description text;

-- As in extension.sql, plus page_title and page_description.
create or replace function api.save_bookmarks(items jsonb, import_mode boolean default false) returns setof public.bookmark_rows
language plpgsql as $$
declare
	item jsonb;
	i public.bookmarks;
	bid bigint;
	ids bigint[] := '{}';
begin
	import_mode := coalesce(import_mode, false);
	for item in select value from jsonb_array_elements(items) loop
		i := jsonb_populate_record(null::public.bookmarks, item);
		continue when import_mode and coalesce(i.type, 'link') <> 'file' and public.url_exists(i.url);
		insert into public.bookmarks (
			title, description, url, cover_url, favicon_url, note, favorite, type, collection_id, remind_at, needs_details,
			created_at, updated_at, file_path, file_name, file_size, images, page_title, page_description
		)
		values (
			coalesce(nullif(i.title, ''), i.file_name, i.url), coalesce(i.description, ''), i.url, i.cover_url, i.favicon_url,
			coalesce(i.note, ''), coalesce(i.favorite, false), coalesce(i.type, 'link'), i.collection_id, i.remind_at,
			not import_mode,
			case when import_mode then coalesce(i.created_at, now()) else now() end,
			case when import_mode then coalesce(i.updated_at, i.created_at, now()) else now() end,
			i.file_path, i.file_name, i.file_size, public.merge_images(i.images, '{}'),
			nullif(i.page_title, ''), nullif(i.page_description, '')
		)
		returning id into bid;
		if item ? 'tags' then
			perform public.set_tags(bid, item -> 'tags');
		end if;
		ids := ids || bid;
	end loop;
	return query select * from public.bookmark_rows r where r.id = any(ids) order by r.id;
end
$$;

-- As in details.sql, plus: another URL is another page, so what an app read of the old one goes.
create or replace function public.request_details() returns trigger
language plpgsql as $$
begin
	if tg_op = 'UPDATE' and new.url is distinct from old.url then
		new.page_title := null;
		new.page_description := null;
	end if;
	if new.needs_details and new.details_request is null and new.details_retry_at is null then
		if new.url ~* '^https?://' then
			new.details_request := net.http_get(new.url, timeout_milliseconds => 20000);
		else
			new.needs_details := false;
		end if;
	end if;
	return new;
end
$$;

-- Fills a Bookmark's empty title and description with what an app read of the page.
create function public.use_page_text(bookmark_id bigint) returns void
language sql as $$
	update public.bookmarks b set
		title = case when b.title in ('', b.url) then coalesce(b.page_title, b.title) else b.title end,
		description = case when b.description = '' then coalesce(b.page_description, '') else b.description end
	where b.id = use_page_text.bookmark_id and (b.page_title is not null or b.page_description is not null)
$$;
revoke execute on function public.use_page_text from public, anon, authenticated;

-- As in refresh_image.sql, plus the Site rule, whose title and description come before the page's own. The Note is
-- filled only when empty, and not by Refresh image.
-- When the rule finds nothing (a login page, a short link to another Site) or the page can't be read, what an app read
-- of the page comes first.
create or replace function public.fill_details() returns void
language plpgsql as $$
declare
	x record;
	p record;
	s record;
	reason text;
	retry timestamptz;
	cover text;
begin
	for x in
		select b.id, b.url, b.replace_cover, r.status_code, r.timed_out, r.error_msg, r.content_type, r.content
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
			reason := case
				when x.timed_out then 'Timed out after 20 s'
				when x.status_code is null then 'Network error: ' || coalesce(x.error_msg, 'no answer')
				when x.status_code = 429 then 'Page answered 429 (rate-limited)'
				else format('Page answered %s (server error)', x.status_code)
			end;
			perform public.log_issue(x.id, reason || case when retry is null then ', gave up after 3 retries' else '' end, retry);
			if retry is null then
				perform public.use_page_text(x.id);
			end if;
			continue;
		end if;
		if x.status_code between 200 and 299 then
			-- An answer Hoardly can't read is no success: it keeps the earlier entries
			if coalesce(x.content_type, 'text/html') ~* '^\s*(text/html|application/xhtml|image/|video/|audio/|application/pdf)' then
				delete from public.bookmark_issues i where i.bookmark_id = x.id;
			end if;
			select * into p from public.page_details(x.url, x.content_type, x.content);
			select * into s from public.site_details(x.url, x.content);
			-- True when all its columns are null
			if s is null then
				perform public.use_page_text(x.id);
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
			if coalesce(x.content_type, 'text/html') !~* '^\s*(text/html|application/xhtml|image/|video/|audio/|application/pdf)' then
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

	update public.bookmarks b set details_request = net.http_get(b.url, timeout_milliseconds => 20000), details_retry_at = null
	where b.needs_details and b.details_request is null and b.details_retry_at <= now();
end
$$;
