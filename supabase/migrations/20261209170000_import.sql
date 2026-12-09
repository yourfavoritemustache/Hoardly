-- Saves one or many Bookmarks at once, without waiting for page details: title defaults to the URL and needs_details is set.
-- items: a JSON array of objects with the table's column names, and tags (an array of names); url is required.
-- import_mode (Import): skips an item whose URL a Bookmark already has (see url_exists), an earlier item included,
-- sets no needs_details, and keeps the item's created_at and updated_at (updated_at defaults to created_at).
-- Otherwise a Duplicate is saved like any Bookmark, dated now.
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
			created_at, updated_at
		)
		values (
			coalesce(nullif(i.title, ''), i.url), coalesce(i.description, ''), i.url, i.cover_url, i.favicon_url,
			coalesce(i.note, ''), coalesce(i.favorite, false), coalesce(i.type, 'link'), i.collection_id, i.remind_at,
			not import_mode,
			case when import_mode then coalesce(i.created_at, now()) else now() end,
			case when import_mode then coalesce(i.updated_at, i.created_at, now()) else now() end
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
