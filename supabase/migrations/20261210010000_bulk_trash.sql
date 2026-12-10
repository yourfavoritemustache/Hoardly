-- As in bulk_actions.sql, plus trash: true, which sends the selected Bookmarks to Trash. Bookmarks already in Trash stay
-- there: unlike delete_bookmarks, it never deletes forever.
create or replace function api.update_bookmarks(selection jsonb, patch jsonb) returns bigint
language plpgsql as $$
declare
	changed bigint;
begin
	if not (patch ? 'collection_id' or patch ? 'favorite' or patch ? 'trash') then
		raise exception 'patch needs collection_id, favorite or trash' using errcode = '22023';
	end if;
	if patch ? 'collection_id' and (patch ->> 'trash')::boolean then
		raise exception 'a move cannot also go to Trash' using errcode = '22023';
	end if;
	with chosen as (
		update public.bookmarks b set
			collection_id = case when patch ? 'collection_id' then (patch ->> 'collection_id')::bigint else b.collection_id end,
			favorite = coalesce((patch ->> 'favorite')::boolean, b.favorite),
			deleted_at = case
				when patch ? 'collection_id' then null
				when (patch ->> 'trash')::boolean then coalesce(b.deleted_at, now())
				else b.deleted_at
			end,
			updated_at = now()
		from public.selected_bookmarks(selection) s
		where b.id = s.id
		returning 1
	)
	select count(*) into changed from chosen;
	return changed;
end
$$;
