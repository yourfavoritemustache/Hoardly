-- The Chrome extension saves the page images it read from the tab (save_bookmarks `images`). The page fetch appends
-- its images after the saved ones: unique, at most 20. A refresh clears them, so the fetch fills them from scratch.

-- The saved images, then the fetched ones not already there: no nulls, at most 20
create function public.merge_images(saved text[], fetched text[]) returns text[]
language sql immutable as $$
	select coalesce(array(
		select i from unnest(coalesce(saved, '{}') || coalesce(fetched, '{}')) with ordinality u (i, n)
		where i is not null group by i order by min(n) limit 20
	), '{}')
$$;
revoke execute on function public.merge_images from public, anon;
grant execute on function public.merge_images to authenticated;

-- As in files.sql, plus images.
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
			created_at, updated_at, file_path, file_name, file_size, images
		)
		values (
			coalesce(nullif(i.title, ''), i.file_name, i.url), coalesce(i.description, ''), i.url, i.cover_url, i.favicon_url,
			coalesce(i.note, ''), coalesce(i.favorite, false), coalesce(i.type, 'link'), i.collection_id, i.remind_at,
			not import_mode,
			case when import_mode then coalesce(i.created_at, now()) else now() end,
			case when import_mode then coalesce(i.updated_at, i.created_at, now()) else now() end,
			i.file_path, i.file_name, i.file_size, public.merge_images(i.images, '{}')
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

-- As in details.sql, but images merge.
create or replace function public.fill_details() returns void
language plpgsql as $$
declare
	x record;
	p record;
begin
	for x in
		select b.id, b.url, r.status_code, r.timed_out, r.content_type, r.content
		from public.bookmarks b join net._http_response r on r.id = b.details_request
		where b.needs_details
	loop
		if x.timed_out or x.status_code is null or x.status_code = 429 or x.status_code >= 500 then
			update public.bookmarks b set
				details_request = null,
				details_attempts = b.details_attempts + 1,
				needs_details = b.details_attempts < 3,
				details_retry_at = now() + (array['5 minutes', '1 hour', '24 hours']::interval[])[b.details_attempts + 1]
			where b.id = x.id;
			continue;
		end if;
		if x.status_code between 200 and 299 then
			select * into p from public.page_details(x.url, x.content_type, x.content);
			update public.bookmarks b set
				title = case when b.title in ('', b.url) then coalesce(p.title, b.title) else b.title end,
				description = case when b.description = '' then coalesce(p.description, '') else b.description end,
				cover_url = coalesce(b.cover_url, p.cover_url),
				favicon_url = coalesce(b.favicon_url, p.favicon_url),
				type = case when b.type = 'link' then coalesce(p.type, 'link') else b.type end,
				images = public.merge_images(b.images, p.images)
			where b.id = x.id;
		end if;
		update public.bookmarks b set needs_details = false, details_request = null, details_retry_at = null
		where b.id = x.id;
	end loop;

	update public.bookmarks b set details_request = net.http_get(b.url, timeout_milliseconds => 20000), details_retry_at = null
	where b.needs_details and b.details_request is null and b.details_retry_at <= now();
end
$$;

-- As in details.sql, but the images go too, so the fetch fills them from scratch.
create or replace function api.refresh_bookmark(id bigint) returns setof public.bookmark_rows
language plpgsql as $$
begin
	update public.bookmarks b
	set needs_details = true, details_request = null, details_attempts = 0, details_retry_at = null, images = '{}',
		updated_at = now()
	where b.id = refresh_bookmark.id;
	return query select * from public.bookmark_rows r where r.id = refresh_bookmark.id;
end
$$;

-- The Bookmarks a URL already has (as url_exists finds them), oldest first: the extension's popup opens the original
-- instead of saving a Duplicate.
create function api.find_bookmarks(url text) returns setof bigint
language sql stable as $$
	select b.id from public.bookmarks b
	where b.owner_id = (select auth.uid()) and b.url_key = public.url_key(find_bookmarks.url)
		and b.deleted_at is null and b.type <> 'file'
	order by b.created_at, b.id
$$;
