-- Login pages. Facebook answers Supabase with its login page in place of most posts by people and Pages, public ones
-- too; the page names the post, and Facebook's embed of the post (plugins/post.php) gives its author, text and photo.
-- A login page in place of another page never gives a Bookmark its title and description.

-- The request in flight (details_request) asks for Facebook's embed of the post, not the page
alter table public.bookmarks add column details_embed boolean not null default false;

-- Whether the URL is the login page of a Site whose pages can ask for a login.
create function public.login_url(url text) returns boolean
language sql immutable as $$
	select coalesce(
		url ~* '^https?://([^/?#]+\.)?(facebook|instagram|linkedin|github)\.com/(login|accounts/login|uas/login|authwall)([/?#.]|$)', false
	)
$$;

-- Whether the HTML is a login page in place of the page asked for: it says so in its canonical link or og:url.
create function public.login_page(url text, html text) returns boolean
language sql immutable as $$
	select not public.login_url(url) and (
		public.login_url(public.meta_lines(left(html, 2000000), 'og:url'))
		or exists (
			select from regexp_matches(left(html, 2000000), '<link\s[^>]*>', 'gi') m
			where lower(public.html_attr(m[1], 'rel')) = 'canonical' and public.login_url(public.html_attr(m[1], 'href'))
		)
	)
$$;

-- The URL of Facebook's embed of the post its login page stands for; null when the page names nothing on Facebook.
-- The page gives the post's URL percent-encoded, as the embed's URL takes it.
create function public.facebook_embed_url(html text) returns text
language sql immutable as $$
	select 'https://www.facebook.com/plugins/post.php?href=' ||
		(regexp_match(html, '/login/?\?next=(https%3A%2F%2F(?:\w+\.)?facebook\.com%2F[\w%.~-]+)', 'i'))[1]
$$;

-- Facebook's embed of a post as a page with the meta tags of a post's own page, for page_details and site_details; null
-- when the embed holds no post (deleted, or not public). Values stay encoded as they are in the embed.
create function public.facebook_embed_page(html text) returns text
language plpgsql immutable as $$
declare
	path text := (regexp_match(html, 'role="feed"><a href="(/[^"]*)"'))[1];
	author text := (regexp_match(html, 'aria-label="([^"]*)" role="img"'))[1];
	photo text := (regexp_match(html, '<a href="[^"]*/photo[^"]*"[^>]*><img [^>]*src="([^"]*)"'))[1];
	message text := split_part(html, 'data-testid="post_message"', 2);
begin
	if path is null then
		return null;
	end if;
	-- From the end of the element's own tag to its closing one, or to "See more"
	message := substr(message, strpos(message, '>') + 1);
	message := split_part(split_part(message, '</div></div>', 1), '<span class="text_exposed_link"', 1);
	-- A long text is whole, with "..." where it is cut until opened
	message := replace(message, '<span class="text_exposed_hide">...</span>', '');
	message := regexp_replace(message, '<br\s*/?>', '&#10;', 'gi');
	message := replace(message, '</p>', '&#10;&#10;');
	message := replace(regexp_replace(message, '<[^>]*>', '', 'g'), '"', '&quot;');
	return '<meta property="og:url" content="https://www.facebook.com' || path || '">'
		|| coalesce('<meta property="og:title" content="' || author || '">', '')
		|| '<meta property="og:description" content="' || message || '">'
		|| coalesce('<meta property="og:image" content="' || photo || '">', '')
		|| '<link rel="icon" href="https://www.facebook.com/favicon.ico">';
end
$$;
revoke execute on function public.login_url, public.login_page, public.facebook_embed_url, public.facebook_embed_page
	from public, anon, authenticated;

-- As in youtube.sql, plus: a new request is never for the embed, which fill_details asks for itself.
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
			new.details_embed := false;
		else
			new.needs_details := false;
		end if;
	end if;
	return new;
end
$$;

-- As in site_rule_formats.sql, plus login pages: one in place of a Facebook post is followed by a fetch of the post's
-- embed, read on a later run; any other, or an embed with no post, fills nothing but the favicon.
create or replace function public.fill_details() returns void
language plpgsql as $$
declare
	x record;
	p record;
	s record;
	source text;
	-- The HTML to read the details from
	page text;
	embed_url text;
	-- Whether the answer is a login page in place of the page, or an embed that holds no post
	login boolean;
	-- Whether the answer is of a type Hoardly can read
	readable boolean;
	reason text;
	retry timestamptz;
	cover text;
begin
	for x in
		select b.id, b.owner_id, b.url, b.replace_cover, b.details_api, b.details_embed,
			r.status_code, r.timed_out, r.error_msg, r.content_type, r.content
		from public.bookmarks b join net._http_response r on r.id = b.details_request
		where b.needs_details
	loop
		source := case when x.details_api then 'YouTube''s API' when x.details_embed then 'Facebook''s embed' else 'Page' end;
		if x.timed_out or x.status_code is null or x.status_code = 429 or x.status_code >= 500 then
			update public.bookmarks b set
				details_request = null,
				details_embed = false,
				details_attempts = b.details_attempts + 1,
				needs_details = b.details_attempts < 3,
				details_retry_at = now() + (array['5 minutes', '1 hour', '24 hours']::interval[])[b.details_attempts + 1]
			where b.id = x.id
			returning b.details_retry_at into retry;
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
			page := x.content;
			login := false;
			if x.details_embed then
				page := public.facebook_embed_page(x.content);
				login := page is null;
			elsif not x.details_api then
				login := coalesce(public.login_page(x.url, x.content), false);
				embed_url := case
					when login and (public.site_page(x.url)).site = 'facebook' then public.facebook_embed_url(x.content)
				end;
				if embed_url is not null then
					update public.bookmarks b set
						details_request = net.http_get(embed_url, timeout_milliseconds => 20000), details_embed = true
					where b.id = x.id;
					continue;
				end if;
			end if;
			readable := x.details_api
				or coalesce(x.content_type, 'text/html') ~* '^\s*(text/html|application/xhtml|image/|video/|audio/|application/pdf)';
			-- An answer Hoardly can't read is no success: it keeps the earlier entries
			if readable then
				delete from public.bookmark_issues i where i.bookmark_id = x.id;
			end if;
			-- The API's answer is no page: p has its details already, and the page's rule finds nothing
			select * into s from public.site_details(x.owner_id, x.url, case when not x.details_api then page end);
			if not x.details_api then
				select * into p from public.page_details(x.url, x.content_type, coalesce(page, x.content));
				-- In place of a post, Facebook also answers with an empty page that has only the Site's name
				if login or (s.matched is not true and p.title = 'Facebook' and (public.site_page(x.url)).site = 'facebook') then
					p.title := null;
					p.description := null;
					p.cover_url := null;
					p.images := '{}';
				end if;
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
			elsif login then
				perform public.log_issue(x.id, 'Page asks to log in, so its details can''t be read');
			-- Video, audio and PDFs have no cover to find; Refresh image logs a page with none though the old one stays
			elsif (cover is null or (x.replace_cover and p.cover_url is null)) and coalesce(x.content_type, 'text/html') ~* 'html' then
				perform public.log_issue(x.id, 'Page read, but no image found for the cover');
			end if;
		else
			perform public.log_issue(x.id, format('%s answered %s', source, x.status_code) || case
				when x.details_embed then ''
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
