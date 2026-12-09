-- Duplicates: Bookmarks whose URLs match once normalized (url_key). The oldest copy (created_at, then id) is the
-- original; the others are Duplicates. Bookmarks in Trash and files take no part.

-- A URL normalized for matching: host lowercased without www., no fragment, no trailing /, no utm_* parameters,
-- http and https alike (the scheme is dropped). Other URLs only lose their fragment and surrounding spaces.
-- Left executable by everyone: the url_key column computes it on every save.
create function public.url_key(url text) returns text
language plpgsql immutable as $$
declare
	m text[];
	q text;
begin
	url := regexp_replace(btrim(url), '#.*$', '');
	m := regexp_match(url, '^https?://(?:www\.)?([^/?]*)([^?]*)(?:\?(.*))?$', 'i');
	if m is null then
		return url;
	end if;
	q := array_to_string(array(
		select p from unnest(string_to_array(m[3], '&')) with ordinality u (p, n) where p <> '' and p !~* '^utm_' order by n
	), '&');
	return lower(m[1]) || rtrim(m[2], '/') || case when q <> '' then '?' || q else '' end;
end
$$;

alter table public.bookmarks add column url_key text generated always as (public.url_key(url)) stored;
create index on public.bookmarks (owner_id, url_key) where deleted_at is null and type <> 'file';

-- The Bookmarks in a space: 'unsorted', 'all', 'trash', 'favorites', 'duplicates' or a Collection id.
-- Only 'trash' holds Bookmarks in Trash. 'duplicates' holds every copy but the original.
create or replace function public.space_bookmarks(space text, search text default '') returns setof public.bookmarks
language plpgsql stable as $$
declare
	-- Cast outside the query: the planner may fold a cast inside CASE even when its branch is never taken
	collection bigint := case when space ~ '^[0-9]+$' then space::bigint end;
begin
	if collection is null and space not in ('unsorted', 'all', 'trash', 'favorites', 'duplicates') then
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
			when 'duplicates' then b.type <> 'file' and exists (
				select from public.bookmarks o
				where o.owner_id = b.owner_id and o.url_key = b.url_key and o.deleted_at is null and o.type <> 'file'
					and (o.created_at, o.id) < (b.created_at, b.id)
			)
			else b.collection_id = collection
		end;
end
$$;

-- Whether a Bookmark outside Trash, not a file, has this URL once normalized (see url_key).
create function public.url_exists(url text) returns boolean
language sql stable as $$
	select exists (
		select from public.bookmarks b
		where b.owner_id = (select auth.uid()) and b.url_key = public.url_key(url_exists.url)
			and b.deleted_at is null and b.type <> 'file'
	)
$$;
revoke execute on function public.url_exists from public, anon;
grant execute on function public.url_exists to authenticated;

-- The URLs given that a Bookmark already has (see url_exists), as given.
create function api.find_urls(urls text[]) returns setof text
language sql stable as $$
	select u from unnest(urls) u where public.url_exists(u)
$$;

-- Dropped first: create or replace cannot change a function's arguments.
drop function api.save_bookmarks(jsonb);

-- Saves one or many Bookmarks at once, without waiting for page details: title defaults to the URL and needs_details is set.
-- items: a JSON array of objects with the table's column names, and tags (an array of names); url is required.
-- import_mode (Import): skips an item whose URL a Bookmark already has (see url_exists), an earlier item included,
-- and sets no needs_details. Otherwise a Duplicate is saved like any Bookmark.
create function api.save_bookmarks(items jsonb, import_mode boolean default false) returns setof public.bookmark_rows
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
		insert into public.bookmarks (title, description, url, cover_url, favicon_url, note, favorite, type, collection_id, remind_at, needs_details)
		values (
			coalesce(nullif(i.title, ''), i.url), coalesce(i.description, ''), i.url, i.cover_url, i.favicon_url,
			coalesce(i.note, ''), coalesce(i.favorite, false), coalesce(i.type, 'link'), i.collection_id, i.remind_at,
			not import_mode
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
