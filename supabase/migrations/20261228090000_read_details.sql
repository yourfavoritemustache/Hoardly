-- Page details as soon as the page has answered. An app asks for a waiting Bookmark again and again (get_bookmark), and
-- each time the answer is read if it is there. The every-minute job does the rest: retries, and Bookmarks no app asks for.

-- As in facebook_login.sql, plus: only_id reads the answer to that Bookmark's fetch alone, and sends no due retries.
-- A Bookmark locked by another run, or by a change being saved, is left for the next one, so no answer is read twice.
drop function public.fill_details();
create function public.fill_details(only_id bigint default null) returns void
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
		where b.needs_details and (only_id is null or b.id = only_id)
		for update of b skip locked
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

	if only_id is not null then
		return;
	end if;
	update public.bookmarks b set
		(details_request, details_api) = (select a.request, a.api from public.ask_details(b.url) a),
		details_retry_at = null
	where b.needs_details and b.details_request is null and b.details_retry_at <= now();
end
$$;
revoke execute on function public.fill_details from public, anon, authenticated;

-- Reads the answer to the page fetch of the signed-in user's Bookmark, if it is there. Security definer, because the
-- signed-in role can't read pg_net's answers. A page that breaks the reading leaves the Bookmark waiting, with a warning
-- in the Postgres log, so that the Bookmark can still be opened.
create function public.read_details(id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
	if exists (
		select from public.bookmarks b
		where b.id = read_details.id and b.owner_id = (select auth.uid()) and b.needs_details and b.details_request is not null
	) then
		perform public.fill_details(read_details.id);
	end if;
exception when others then
	raise warning 'Reading the page details of Bookmark % failed: %', read_details.id, sqlerrm;
end
$$;
revoke execute on function public.read_details from public, anon;
grant execute on function public.read_details to authenticated;

-- As in tags.sql, plus: a Bookmark waiting for its details gets them first, if its page has answered. Row level
-- security picks the Bookmark, so one the user can't see is not read.
create or replace function api.get_bookmark(id bigint) returns setof public.bookmark_rows
language sql volatile as $$
	select public.read_details(b.id) from public.bookmarks b where b.id = get_bookmark.id and b.needs_details;
	select * from public.bookmark_rows b where b.id = get_bookmark.id;
$$;
