-- Bulk actions: move and favorite many Bookmarks at once. Bulk Tags (add_tags, clear_tags) and delete
-- (delete_bookmarks) already take a selection.

-- Sets collection_id and favorite, where patch names them, on the selected Bookmarks (see selected_bookmarks).
-- A move (collection_id; null is Unsorted) also takes Bookmarks out of Trash. Returns how many changed.
create function api.update_bookmarks(selection jsonb, patch jsonb) returns bigint
language plpgsql as $$
declare
	changed bigint;
begin
	if not (patch ? 'collection_id' or patch ? 'favorite') then
		raise exception 'patch needs collection_id or favorite' using errcode = '22023';
	end if;
	with chosen as (
		update public.bookmarks b set
			collection_id = case when patch ? 'collection_id' then (patch ->> 'collection_id')::bigint else b.collection_id end,
			favorite = coalesce((patch ->> 'favorite')::boolean, b.favorite),
			deleted_at = case when patch ? 'collection_id' then null else b.deleted_at end,
			updated_at = now()
		from public.selected_bookmarks(selection) s
		where b.id = s.id
		returning 1
	)
	select count(*) into changed from chosen;
	return changed;
end
$$;
