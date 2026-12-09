-- A Tag is unique per owner ignoring case; the first spelling saved is kept.
create table public.tags (
	id bigint generated always as identity primary key,
	name text not null check (name <> '')
);
select public.add_owner_rule('public.tags');
create unique index on public.tags (owner_id, lower(name));
alter table public.tags add unique (id, owner_id);

-- Which Bookmarks carry which Tags. Foreign keys carry owner_id, so no link crosses owners.
create table public.bookmark_tags (
	id bigint generated always as identity primary key,
	bookmark_id bigint not null,
	tag_id bigint not null,
	unique (bookmark_id, tag_id)
);
select public.add_owner_rule('public.bookmark_tags');
alter table public.bookmarks add unique (id, owner_id);
alter table public.bookmark_tags
	add foreign key (bookmark_id, owner_id) references public.bookmarks (id, owner_id) on delete cascade,
	add foreign key (tag_id, owner_id) references public.tags (id, owner_id) on delete cascade;
create index on public.bookmark_tags (tag_id);

-- A Tag no Bookmark outside Trash carries is deleted, from the Bookmarks in Trash too, so it takes a new spelling
-- if it comes back. Runs when a Tag is taken off a Bookmark and when a Bookmark goes to Trash.
-- shortcut: checks all the owner's Tags each time; limit it to the Tags touched if tagging gets slow
create function public.drop_unused_tags() returns trigger
language plpgsql as $$
begin
	delete from public.tags t
	where not exists (
		select from public.bookmark_tags bt join public.bookmarks b on b.id = bt.bookmark_id
		where bt.tag_id = t.id and b.deleted_at is null
	);
	return null;
end
$$;
create trigger drop_unused_tags after delete on public.bookmark_tags
	for each statement execute function public.drop_unused_tags();
create trigger drop_unused_tags after update of deleted_at on public.bookmarks
	for each statement execute function public.drop_unused_tags();

-- A Bookmark's Tag names, by name ignoring case.
create function public.tag_names(bookmark_id bigint) returns text[]
language sql stable as $$
	select coalesce(array_agg(t.name order by lower(t.name), t.name), '{}')
	from public.bookmark_tags bt join public.tags t on t.id = bt.tag_id
	where bt.bookmark_id = tag_names.bookmark_id
$$;

-- The ids of the Tags named, trimmed and matched ignoring case; makes the missing ones in the spelling given.
create function public.save_tags(names text[]) returns bigint[]
language plpgsql as $$
declare
	wanted text[] := array(
		select trim(n.name) from unnest(names) with ordinality n (name, i) where trim(n.name) <> '' order by n.i
	);
begin
	insert into public.tags (name)
	select w.name from unnest(wanted) with ordinality w (name, i) order by w.i
	on conflict (owner_id, lower(name)) do nothing;
	return array(select t.id from public.tags t where lower(t.name) in (select lower(w) from unnest(wanted) w));
end
$$;

-- Gives the Bookmark exactly the Tags named (a JSON array of strings).
-- Links come before unlinking, so drop_unused_tags never sees a Tag kept here without its Bookmark.
create function public.set_tags(bid bigint, names jsonb) returns void
language plpgsql as $$
declare
	ids bigint[] := public.save_tags(array(select jsonb_array_elements_text(coalesce(names, '[]'))));
begin
	insert into public.bookmark_tags (bookmark_id, tag_id)
	select bid, i from unnest(ids) i
	on conflict do nothing;
	delete from public.bookmark_tags bt where bt.bookmark_id = bid and bt.tag_id <> all(ids);
end
$$;
revoke execute on function public.drop_unused_tags, public.tag_names, public.save_tags, public.set_tags from public, anon;
grant execute on function public.tag_names, public.save_tags, public.set_tags to authenticated;

-- A Bookmark with its Tag names.
create view public.bookmark_rows with (security_invoker = true) as
	select b.*, public.tag_names(b.id) as tags from public.bookmarks b;
revoke all on public.bookmark_rows from anon, authenticated;
grant select on public.bookmark_rows to authenticated;

-- These return Bookmarks with their tags (bookmark_rows); dropped because their return type changes.
drop function api.save_bookmarks(jsonb), api.get_bookmark(bigint), api.update_bookmark(bigint, jsonb),
	api.restore_bookmarks(jsonb), api.list_bookmarks(text, text, text, int, int);

-- Saves one or many Bookmarks at once, without waiting for page details: title defaults to the URL and needs_details is set.
-- items: a JSON array of objects with the table's column names, and tags (an array of names); url is required.
create function api.save_bookmarks(items jsonb) returns setof public.bookmark_rows
language plpgsql as $$
declare
	item jsonb;
	i public.bookmarks;
	bid bigint;
	ids bigint[] := '{}';
begin
	for item in select value from jsonb_array_elements(items) loop
		i := jsonb_populate_record(null::public.bookmarks, item);
		insert into public.bookmarks (title, description, url, cover_url, favicon_url, note, favorite, type, collection_id, remind_at, needs_details)
		values (
			coalesce(nullif(i.title, ''), i.url), coalesce(i.description, ''), i.url, i.cover_url, i.favicon_url,
			coalesce(i.note, ''), coalesce(i.favorite, false), coalesce(i.type, 'link'), i.collection_id, i.remind_at, true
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

-- One page of Bookmarks in a space (see space_bookmarks).
-- sort: newest | oldest. page starts at 0; per_page is 50 by default and at most 200. count is the total over all pages.
create function api.list_bookmarks(space text, search text default '', sort text default 'newest', page int default 0, per_page int default 50)
returns table (
	id bigint, title text, description text, url text, domain text, cover_url text, favicon_url text, note text,
	favorite boolean, type text, "position" double precision, created_at timestamptz, updated_at timestamptz,
	collection_id bigint, deleted_at timestamptz, remind_at timestamptz, needs_details boolean, tags text[], count bigint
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
			b.collection_id, b.deleted_at, b.remind_at, b.needs_details, public.tag_names(b.id), count(*) over ()
		from public.space_bookmarks(space, search) b
		order by
			case when sort = 'oldest' then b.created_at end,
			case when sort = 'newest' then b.created_at end desc,
			case when sort = 'oldest' then b.id end,
			b.id desc
		limit per_page offset greatest(coalesce(page, 0), 0) * per_page;
end
$$;

create function api.get_bookmark(id bigint) returns setof public.bookmark_rows
language sql stable as $$
	select * from public.bookmark_rows b where b.id = get_bookmark.id
$$;

-- Changes the fields named in patch (table column names, and tags: the full list of names);
-- id, owner, domain and dates are not patchable.
create function api.update_bookmark(id bigint, patch jsonb) returns setof public.bookmark_rows
language plpgsql as $$
begin
	update public.bookmarks b
	set (title, description, url, cover_url, favicon_url, note, favorite, type, collection_id, remind_at) = (
			select p.title, p.description, p.url, p.cover_url, p.favicon_url, p.note, p.favorite, p.type, p.collection_id, p.remind_at
			from jsonb_populate_record(b, patch) p
		),
		updated_at = now()
	where b.id = update_bookmark.id;
	if found and patch ? 'tags' then
		perform public.set_tags(update_bookmark.id, patch -> 'tags');
	end if;
	return query select * from public.bookmark_rows r where r.id = update_bookmark.id;
end
$$;

-- Takes the selected Bookmarks out of Trash, back to their Collection (Unsorted when they had none).
create function api.restore_bookmarks(selection jsonb) returns setof public.bookmark_rows
language plpgsql as $$
declare
	ids bigint[];
begin
	with restored as (
		update public.bookmarks b set deleted_at = null, updated_at = now()
		from public.selected_bookmarks(selection) s
		where b.id = s.id and b.deleted_at is not null
		returning b.id
	)
	select array_agg(restored.id) into ids from restored;
	return query select * from public.bookmark_rows r where r.id = any(ids);
end
$$;

-- The Tags of the Bookmarks in a space (see space_bookmarks), with how many of them carry each.
-- sort: count (most used first) | name.
create function api.list_tags(space text, sort text default 'count') returns table (name text, count bigint)
language plpgsql stable as $$
begin
	if sort not in ('count', 'name') then
		raise exception 'unknown sort: %', sort using errcode = '22023';
	end if;
	return query
		select t.name, count(*)
		from public.space_bookmarks(space) b
		join public.bookmark_tags bt on bt.bookmark_id = b.id
		join public.tags t on t.id = bt.tag_id
		group by t.id, t.name
		order by case when sort = 'count' then count(*) end desc, lower(t.name), t.name;
end
$$;

-- Renames the Tag found by old (ignoring case) to new. When another Tag is already called new, the Tag merges into it:
-- its Bookmarks move to the other Tag, which keeps its spelling. Returns the resulting Tag's name; null when old is no Tag.
create function api.rename_tag(old text, new text) returns text
language plpgsql as $$
declare
	src public.tags;
	dst public.tags;
begin
	select * into src from public.tags t where lower(t.name) = lower(trim(old));
	if not found then
		return null;
	end if;
	select * into dst from public.tags t where lower(t.name) = lower(trim(new)) and t.id <> src.id;
	if not found then
		update public.tags t set name = trim(new) where t.id = src.id;
		return trim(new);
	end if;
	insert into public.bookmark_tags (bookmark_id, tag_id)
	select bt.bookmark_id, dst.id from public.bookmark_tags bt where bt.tag_id = src.id
	on conflict do nothing;
	delete from public.tags t where t.id = src.id;
	return dst.name;
end
$$;

-- Adds the Tags named to the selected Bookmarks (see selected_bookmarks), keeping the Tags they have.
-- Returns how many Bookmarks were tagged.
create function api.add_tags(selection jsonb, names text[]) returns bigint
language plpgsql as $$
declare
	ids bigint[] := public.save_tags(names);
	tagged bigint;
begin
	with chosen as (
		update public.bookmarks b set updated_at = now()
		from public.selected_bookmarks(selection) s
		where b.id = s.id
		returning b.id
	),
	linked as (
		insert into public.bookmark_tags (bookmark_id, tag_id)
		select c.id, i from chosen c, unnest(ids) i
		on conflict do nothing
	)
	select count(*) into tagged from chosen;
	return tagged;
end
$$;

-- Takes every Tag off the selected Bookmarks (see selected_bookmarks). Returns how many Bookmarks were cleared.
create function api.clear_tags(selection jsonb) returns bigint
language plpgsql as $$
declare
	cleared bigint;
begin
	with chosen as (
		update public.bookmarks b set updated_at = now()
		from public.selected_bookmarks(selection) s
		where b.id = s.id
		returning b.id
	),
	unlinked as (
		delete from public.bookmark_tags bt using chosen c where bt.bookmark_id = c.id
	)
	select count(*) into cleared from chosen;
	return cleared;
end
$$;

-- Deletes the Tags named (ignoring case) from every Bookmark. Returns how many Tags were deleted.
create function api.delete_tags(names text[]) returns bigint
language sql as $$
	with gone as (delete from public.tags t where lower(t.name) in (select lower(trim(n)) from unnest(names) n) returning 1)
	select count(*) from gone
$$;
