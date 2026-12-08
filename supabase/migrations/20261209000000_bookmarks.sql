-- A Bookmark: one saved web page. collection_id null = Unsorted; deleted_at set = in Trash.
create table public.bookmarks (
	id bigint generated always as identity primary key,
	title text not null,
	description text not null default '',
	url text not null check (url <> ''),
	-- Lowercased host without www.
	domain text generated always as (lower(substring(url from '^[a-zA-Z][a-zA-Z0-9+.-]*://(?:www\.)?([^/:?#]+)'))) stored,
	cover_url text,
	favicon_url text,
	note text not null default '' check (char_length(note) <= 10000),
	favorite boolean not null default false,
	type text not null default 'link' check (type in ('link', 'article', 'image', 'video', 'document', 'audio', 'file')),
	position double precision,
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now(),
	-- shortcut: no foreign key yet, as there is no Collections table; add it with that table
	collection_id bigint,
	deleted_at timestamptz,
	remind_at timestamptz,
	-- Page details (title, cover, favicon, type) still to be fetched
	needs_details boolean not null default false
);
select public.add_owner_rule('public.bookmarks');
create index on public.bookmarks (owner_id, created_at);

-- Saves one or many Bookmarks at once, without waiting for page details: title defaults to the URL and needs_details is set.
-- items: a JSON array of objects with the table's column names; url is required.
create function api.save_bookmarks(items jsonb) returns setof public.bookmarks
language sql as $$
	insert into public.bookmarks (title, description, url, cover_url, favicon_url, note, favorite, type, collection_id, remind_at, needs_details)
	select coalesce(nullif(i.title, ''), i.url), coalesce(i.description, ''), i.url, i.cover_url, i.favicon_url,
		coalesce(i.note, ''), coalesce(i.favorite, false), coalesce(i.type, 'link'), i.collection_id, i.remind_at, true
	from jsonb_populate_recordset(null::public.bookmarks, items) i
	returning *
$$;

-- One page of Bookmarks in a space: 'unsorted', 'all', 'favorites' or a Collection id. Trash is left out.
-- sort: newest | oldest. page starts at 0; per_page is 50 by default and at most 200. count is the total over all pages.
create function api.list_bookmarks(space text, search text default '', sort text default 'newest', page int default 0, per_page int default 50)
returns table (
	id bigint, title text, description text, url text, domain text, cover_url text, favicon_url text, note text,
	favorite boolean, type text, "position" double precision, created_at timestamptz, updated_at timestamptz,
	collection_id bigint, deleted_at timestamptz, remind_at timestamptz, needs_details boolean, count bigint
)
language plpgsql stable as $$
declare
	-- Cast outside the query: the planner may fold a cast inside CASE even when its branch is never taken
	collection bigint := case when space ~ '^[0-9]+$' then space::bigint end;
begin
	if collection is null and space not in ('unsorted', 'all', 'favorites') then
		raise exception 'unknown space: %', space using errcode = '22023';
	end if;
	if sort not in ('newest', 'oldest') then
		raise exception 'unknown sort: %', sort using errcode = '22023';
	end if;
	per_page := least(greatest(coalesce(per_page, 50), 1), 200);
	-- shortcut: search is ignored; parse it here once the search syntax is built
	return query
		select b.id, b.title, b.description, b.url, b.domain, b.cover_url, b.favicon_url, b.note,
			b.favorite, b.type, b.position, b.created_at, b.updated_at,
			b.collection_id, b.deleted_at, b.remind_at, b.needs_details, count(*) over ()
		from public.bookmarks b
		where b.deleted_at is null and case space
			when 'unsorted' then b.collection_id is null
			when 'all' then true
			when 'favorites' then b.favorite
			else b.collection_id = collection
		end
		order by
			case when sort = 'oldest' then b.created_at end,
			case when sort = 'newest' then b.created_at end desc,
			case when sort = 'oldest' then b.id end,
			b.id desc
		limit per_page offset greatest(coalesce(page, 0), 0) * per_page;
end
$$;

create function api.get_bookmark(id bigint) returns setof public.bookmarks
language sql stable as $$
	select * from public.bookmarks b where b.id = get_bookmark.id
$$;

-- Changes the fields named in patch (table column names); id, owner, domain and dates are not patchable.
create function api.update_bookmark(id bigint, patch jsonb) returns setof public.bookmarks
language sql as $$
	update public.bookmarks b
	set (title, description, url, cover_url, favicon_url, note, favorite, type, collection_id, remind_at) = (
			select p.title, p.description, p.url, p.cover_url, p.favicon_url, p.note, p.favorite, p.type, p.collection_id, p.remind_at
			from jsonb_populate_record(b, patch) p
		),
		updated_at = now()
	where b.id = update_bookmark.id
	returning b.*
$$;
