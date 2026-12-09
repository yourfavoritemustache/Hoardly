-- Trash: deleted Bookmarks keep their collection_id, so restoring returns them to their Collection.
-- shortcut: no Collections table yet; when it lands, give collection_id a foreign key with on delete set null, so a Bookmark whose Collection is gone restores to Unsorted.

-- The Bookmarks in a space: 'unsorted', 'all', 'trash', 'favorites' or a Collection id. Only 'trash' holds Bookmarks in Trash.
create function public.space_bookmarks(space text, search text default '') returns setof public.bookmarks
language plpgsql stable as $$
declare
	-- Cast outside the query: the planner may fold a cast inside CASE even when its branch is never taken
	collection bigint := case when space ~ '^[0-9]+$' then space::bigint end;
begin
	if collection is null and space not in ('unsorted', 'all', 'trash', 'favorites') then
		raise exception 'unknown space: %', space using errcode = '22023';
	end if;
	-- shortcut: search is ignored; parse it here once the search syntax is built
	return query
		select * from public.bookmarks b
		where (b.deleted_at is not null) = (space = 'trash') and case space
			when 'unsorted' then b.collection_id is null
			when 'all' then true
			when 'trash' then true
			when 'favorites' then b.favorite
			else b.collection_id = collection
		end;
end
$$;

-- The Bookmarks a bulk action applies to. selection: {"ids": [...]} or {"space": ..., "search": ...} (select all).
create function public.selected_bookmarks(selection jsonb) returns setof public.bookmarks
language plpgsql stable as $$
begin
	if jsonb_typeof(selection -> 'ids') = 'array' then
		return query select * from public.bookmarks b
			where b.id in (select jsonb_array_elements_text(selection -> 'ids')::bigint);
	elsif selection ? 'space' then
		return query select * from public.space_bookmarks(selection ->> 'space', coalesce(selection ->> 'search', ''));
	else
		raise exception 'selection needs ids or a space' using errcode = '22023';
	end if;
end
$$;
revoke execute on function public.space_bookmarks, public.selected_bookmarks from public, anon;
grant execute on function public.space_bookmarks, public.selected_bookmarks to authenticated;

-- One page of Bookmarks in a space (see space_bookmarks).
-- sort: newest | oldest. page starts at 0; per_page is 50 by default and at most 200. count is the total over all pages.
create or replace function api.list_bookmarks(space text, search text default '', sort text default 'newest', page int default 0, per_page int default 50)
returns table (
	id bigint, title text, description text, url text, domain text, cover_url text, favicon_url text, note text,
	favorite boolean, type text, "position" double precision, created_at timestamptz, updated_at timestamptz,
	collection_id bigint, deleted_at timestamptz, remind_at timestamptz, needs_details boolean, count bigint
)
language plpgsql stable as $$
begin
	if sort not in ('newest', 'oldest') then
		raise exception 'unknown sort: %', sort using errcode = '22023';
	end if;
	per_page := least(greatest(coalesce(per_page, 50), 1), 200);
	return query
		select b.id, b.title, b.description, b.url, b.domain, b.cover_url, b.favicon_url, b.note,
			b.favorite, b.type, b.position, b.created_at, b.updated_at,
			b.collection_id, b.deleted_at, b.remind_at, b.needs_details, count(*) over ()
		from public.space_bookmarks(space, search) b
		order by
			case when sort = 'oldest' then b.created_at end,
			case when sort = 'newest' then b.created_at end desc,
			case when sort = 'oldest' then b.id end,
			b.id desc
		limit per_page offset greatest(coalesce(page, 0), 0) * per_page;
end
$$;

-- Moves the selected Bookmarks to Trash; those already in Trash are deleted forever. Returns how many changed.
create function api.delete_bookmarks(selection jsonb) returns bigint
language sql as $$
	with chosen as (select s.id, s.deleted_at from public.selected_bookmarks(selection) s),
	forever as (
		delete from public.bookmarks b using chosen c
		where b.id = c.id and c.deleted_at is not null
		returning 1
	),
	trashed as (
		update public.bookmarks b set deleted_at = now(), updated_at = now() from chosen c
		where b.id = c.id and c.deleted_at is null
		returning 1
	)
	select (select count(*) from forever) + (select count(*) from trashed)
$$;

-- Takes the selected Bookmarks out of Trash, back to their Collection (Unsorted when they had none).
create function api.restore_bookmarks(selection jsonb) returns setof public.bookmarks
language sql as $$
	update public.bookmarks b set deleted_at = null, updated_at = now()
	from public.selected_bookmarks(selection) s
	where b.id = s.id and b.deleted_at is not null
	returning b.*
$$;

-- Deletes every Bookmark in Trash forever. Returns how many. Nothing else empties Trash.
create function api.empty_trash() returns bigint
language sql as $$
	with gone as (delete from public.bookmarks where deleted_at is not null returning 1)
	select count(*) from gone
$$;
