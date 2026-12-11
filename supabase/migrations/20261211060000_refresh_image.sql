-- Refresh image: the page's cover replaces the Bookmark's, a picked one too, but a page with no image (or a fetch that
-- fails) keeps it. replace_cover marks a Bookmark waiting for such a refresh; fill_details clears it once done.
alter table public.bookmarks add column replace_cover boolean not null default false;

-- Dropped first: the new argument makes it another function.
drop function api.refresh_bookmark(bigint);

-- As in extension.sql, plus image_only.
create function api.refresh_bookmark(id bigint, image_only boolean default false) returns setof public.bookmark_rows
language plpgsql as $$
begin
	update public.bookmarks b
	set needs_details = true, details_request = null, details_attempts = 0, details_retry_at = null, images = '{}',
		replace_cover = refresh_bookmark.image_only, updated_at = now()
	where b.id = refresh_bookmark.id;
	return query select * from public.bookmark_rows r where r.id = refresh_bookmark.id;
end
$$;

-- As in issue_log.sql, plus replace_cover.
create or replace function public.fill_details() returns void
language plpgsql as $$
declare
	x record;
	p record;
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
			continue;
		end if;
		if x.status_code between 200 and 299 then
			-- An answer Hoardly can't read is no success: it keeps the earlier entries
			if coalesce(x.content_type, 'text/html') ~* '^\s*(text/html|application/xhtml|image/|video/|audio/|application/pdf)' then
				delete from public.bookmark_issues i where i.bookmark_id = x.id;
			end if;
			select * into p from public.page_details(x.url, x.content_type, x.content);
			update public.bookmarks b set
				title = case when b.title in ('', b.url) then coalesce(p.title, b.title) else b.title end,
				description = case when b.description = '' then coalesce(p.description, '') else b.description end,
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
		end if;
		update public.bookmarks b set needs_details = false, details_request = null, details_retry_at = null, replace_cover = false
		where b.id = x.id;
	end loop;

	update public.bookmarks b set details_request = net.http_get(b.url, timeout_milliseconds => 20000), details_retry_at = null
	where b.needs_details and b.details_request is null and b.details_retry_at <= now();
end
$$;
