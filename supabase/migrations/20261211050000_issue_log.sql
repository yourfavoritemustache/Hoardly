-- Issue log: problems the page fetch hit on a Bookmark, with their reasons. fill_details writes an entry for each
-- failed fetch (retries included, with when the next one is due) and clears the Bookmark's entries when a fetch succeeds.
-- The owner reads them through bookmark_rows and list_bookmarks; nobody but the job writes or deletes them.
create table public.bookmark_issues (
	id bigint generated always as identity primary key,
	bookmark_id bigint not null references public.bookmarks on delete cascade,
	reason text not null,
	-- When the fetch is tried again; null when it is not
	retry_at timestamptz,
	created_at timestamptz not null default now()
);
select public.add_owner_rule('public.bookmark_issues');
create index on public.bookmark_issues (bookmark_id);
revoke insert, update, delete on public.bookmark_issues from authenticated;

-- The Bookmark's entries, newest first: [{reason, retry_at, created_at}]
create function public.issue_list(bookmark_id bigint) returns jsonb
language sql stable as $$
	select coalesce(jsonb_agg(
		jsonb_build_object('reason', i.reason, 'retry_at', i.retry_at, 'created_at', i.created_at)
		order by i.created_at desc, i.id desc
	), '[]')
	from public.bookmark_issues i where i.bookmark_id = issue_list.bookmark_id
$$;
revoke execute on function public.issue_list from public, anon;
grant execute on function public.issue_list to authenticated;

-- An entry for the job, which runs with no signed-in user: owner_id comes from the Bookmark.
create function public.log_issue(bookmark_id bigint, reason text, retry_at timestamptz default null) returns void
language sql as $$
	insert into public.bookmark_issues (bookmark_id, owner_id, reason, retry_at)
	select b.id, b.owner_id, log_issue.reason, log_issue.retry_at from public.bookmarks b where b.id = log_issue.bookmark_id
$$;
revoke execute on function public.log_issue from public, anon, authenticated;

-- As in extension.sql, plus the issue log.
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
		select b.id, b.url, r.status_code, r.timed_out, r.error_msg, r.content_type, r.content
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
				cover_url = coalesce(b.cover_url, p.cover_url),
				favicon_url = coalesce(b.favicon_url, p.favicon_url),
				type = case when b.type = 'link' then coalesce(p.type, 'link') else b.type end,
				images = public.merge_images(b.images, p.images)
			where b.id = x.id
			returning b.cover_url into cover;
			if coalesce(x.content_type, 'text/html') !~* '^\s*(text/html|application/xhtml|image/|video/|audio/|application/pdf)' then
				perform public.log_issue(x.id, format('Answered with %s, not a page Hoardly can read', split_part(x.content_type, ';', 1)));
			-- Video, audio and PDFs have no cover to find
			elsif cover is null and coalesce(x.content_type, 'text/html') ~* 'html' then
				perform public.log_issue(x.id, 'Page read, but no image found for the cover');
			end if;
		else
			perform public.log_issue(x.id, format('Page answered %s', x.status_code) || case
				when x.status_code in (404, 410) then ' (dead link)'
				when x.status_code in (401, 403) then ' (blocked)'
				else ''
			end);
		end if;
		update public.bookmarks b set needs_details = false, details_request = null, details_retry_at = null
		where b.id = x.id;
	end loop;

	update public.bookmarks b set details_request = net.http_get(b.url, timeout_milliseconds => 20000), details_retry_at = null
	where b.needs_details and b.details_request is null and b.details_retry_at <= now();
end
$$;

-- As in files.sql, plus issues.
create or replace view public.bookmark_rows with (security_invoker = true) as
	select b.id, b.title, b.description, b.url, b.domain, b.cover_url, b.favicon_url, b.note, b.favorite, b.type,
		b.position, b.created_at, b.updated_at, b.collection_id, b.deleted_at, b.remind_at, b.needs_details, b.owner_id,
		public.tag_names(b.id) as tags, b.images, b.file_path, b.file_name, b.file_size, public.issue_list(b.id) as issues
	from public.bookmarks b;

-- Dropped first: create or replace cannot change a function's result columns.
drop function api.list_bookmarks(text, text, text, int, int);

-- As in list_files.sql, plus issues (the list shows a warning sign and the latest reason).
create function api.list_bookmarks(space text, search text default '', sort text default null, page int default 0, per_page int default 50)
returns table (
	id bigint, title text, description text, url text, domain text, cover_url text, favicon_url text, note text,
	favorite boolean, type text, "position" double precision, created_at timestamptz, updated_at timestamptz,
	collection_id bigint, deleted_at timestamptz, remind_at timestamptz, needs_details boolean, tags text[], count bigint,
	file_path text, file_name text, issues jsonb
)
language plpgsql stable as $$
declare
	q jsonb := public.parse_search(search);
begin
	sort := coalesce(sort, case when jsonb_array_length(q -> 'terms') > 0 then 'relevance' else 'newest' end);
	if sort not in ('newest', 'oldest', 'name', 'domain', 'manual', 'deleted', 'relevance') then
		raise exception 'unknown sort: %', sort using errcode = '22023';
	end if;
	per_page := least(greatest(coalesce(per_page, 50), 1), 200);
	return query
		select b.id, b.title, b.description, b.url, b.domain, b.cover_url, b.favicon_url, b.note,
			b.favorite, b.type, b.position, b.created_at, b.updated_at,
			b.collection_id, b.deleted_at, b.remind_at, b.needs_details, public.tag_names(b.id), count(*) over (),
			b.file_path, b.file_name, public.issue_list(b.id)
		from public.space_bookmarks(space, search) b
		order by
			case when sort = 'relevance' then public.search_score(b, q) end desc,
			case when sort = 'name' then lower(b.title) end,
			case when sort = 'domain' then b.domain end,
			case when sort = 'manual' then b.position end asc nulls first,
			case when sort = 'deleted' then b.deleted_at end desc nulls last,
			case when sort = 'oldest' then b.created_at end,
			case when sort <> 'oldest' then b.created_at end desc,
			case when sort = 'oldest' then b.id end,
			b.id desc
		limit per_page offset greatest(coalesce(page, 0), 0) * per_page;
end
$$;
