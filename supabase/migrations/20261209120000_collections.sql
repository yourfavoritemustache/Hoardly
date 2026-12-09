-- A Group heads top-level Collections in the sidebar and holds no Bookmarks. The owner always has at least one (see default_group).
create table public.groups (
	id bigint generated always as identity primary key,
	name text not null check (name <> ''),
	position int not null default 0,
	collapsed boolean not null default false,
	hidden boolean not null default false
);
select public.add_owner_rule('public.groups');
alter table public.groups add unique (id, owner_id);

-- A Collection nests under parent_id to any depth. A top-level Collection sits in a Group; a nested one in none.
-- position is its index among its siblings: the Collections with the same parent, or in the same Group at the top level.
create table public.collections (
	id bigint generated always as identity primary key,
	name text not null check (name <> ''),
	parent_id bigint,
	group_id bigint,
	position int not null default 0,
	-- An emoji from the app's icon set
	icon text,
	expanded boolean not null default false,
	-- View, sort and show-field toggles
	view_settings jsonb not null default '{}',
	created_at timestamptz not null default now(),
	check ((parent_id is null) = (group_id is not null))
);
select public.add_owner_rule('public.collections');
-- Foreign keys carry owner_id, so no row points at another owner's rows.
-- Deleting a Group fails while it holds a Collection; deleting a Collection deletes its children.
alter table public.collections
	add unique (id, owner_id),
	add foreign key (parent_id, owner_id) references public.collections (id, owner_id) on delete cascade,
	add foreign key (group_id, owner_id) references public.groups (id, owner_id);
create index on public.collections (parent_id);
create index on public.collections (group_id);

-- Clears collection_id values that name no Collection, so the foreign key below holds
update public.bookmarks set collection_id = null where collection_id is not null;
-- A Bookmark whose Collection is gone is in Unsorted, and restores from Trash to Unsorted
alter table public.bookmarks
	add foreign key (collection_id, owner_id) references public.collections (id, owner_id) on delete set null (collection_id);
create index on public.bookmarks (collection_id);

-- A Collection with count: its own Bookmarks outside Trash, not its children's.
create view public.collection_rows with (security_invoker = true) as
	select c.*, (select count(*) from public.bookmarks b where b.collection_id = c.id and b.deleted_at is null) as count
	from public.collections c;
revoke all on public.collection_rows from anon, authenticated;
grant select on public.collection_rows to authenticated;

-- The owner's first Group, made as "My Collections" when they have none.
create function public.default_group() returns bigint
language plpgsql as $$
declare
	gid bigint;
begin
	select g.id into gid from public.groups g order by g.position, g.id limit 1;
	if gid is null then
		insert into public.groups (name) values ('My Collections') returning id into gid;
	end if;
	return gid;
end
$$;

-- Moves a Collection to index `at` among its siblings (null or past the end = last) and numbers them 0, 1, 2…
create function public.place_collection(cid bigint, at int) returns void
language plpgsql as $$
declare
	me public.collections;
	siblings int;
begin
	select * into me from public.collections c where c.id = cid;
	select count(*) into siblings from public.collections c
	where c.id <> cid and c.parent_id is not distinct from me.parent_id and c.group_id is not distinct from me.group_id;
	at := least(greatest(coalesce(at, siblings), 0), siblings);

	update public.collections c set position = s.i + (s.i >= at)::int
	from (
		select c2.id, (row_number() over (order by c2.position, c2.id) - 1)::int as i from public.collections c2
		where c2.id <> cid and c2.parent_id is not distinct from me.parent_id and c2.group_id is not distinct from me.group_id
	) s
	where c.id = s.id;
	update public.collections c set position = at where c.id = cid;
end
$$;
revoke execute on function public.default_group, public.place_collection from public, anon;
grant execute on function public.default_group, public.place_collection to authenticated;

-- Every Collection with its count, in sibling order.
create function api.list_collections() returns setof public.collection_rows
language sql stable as $$
	select * from public.collection_rows r order by r.position, r.id
$$;

-- Creates a Collection from item (table column names; name is required). A top-level one with no group_id joins the
-- first Group. position is its index among its siblings; without one it goes last.
create function api.save_collection(item jsonb) returns setof public.collection_rows
language plpgsql as $$
declare
	i public.collections := jsonb_populate_record(null::public.collections, item);
	cid bigint;
begin
	insert into public.collections (name, parent_id, group_id, icon, expanded, view_settings)
	values (
		i.name, i.parent_id,
		case when i.parent_id is null then coalesce(i.group_id, public.default_group()) end,
		i.icon, coalesce(i.expanded, false), coalesce(i.view_settings, '{}')
	)
	returning id into cid;
	perform public.place_collection(cid, i.position);
	return query select * from public.collection_rows r where r.id = cid;
end
$$;

-- Changes the fields named in patch (table column names); view_settings is merged into the stored one.
-- Nesting a top-level Collection takes it out of its Group. Moving a nested one to the top level puts it in the
-- patch's group_id, or the first Group. A move or a position puts it at that index among its new siblings (none = last).
create function api.update_collection(id bigint, patch jsonb) returns setof public.collection_rows
language plpgsql as $$
declare
	cid bigint := id;
	was public.collections;
	want public.collections;
begin
	select * into was from public.collections c where c.id = cid;
	if not found then
		return;
	end if;
	want := jsonb_populate_record(was, patch);

	if want.parent_id in (
		with recursive tree as (
			select cid as id
			union select c.id from public.collections c join tree t on c.parent_id = t.id
		)
		select tree.id from tree
	) then
		raise exception 'a Collection cannot nest inside itself' using errcode = '22023';
	end if;

	if want.parent_id is not null then
		want.group_id := null;
	elsif want.group_id is null then
		want.group_id := public.default_group();
	end if;

	update public.collections c
	set name = want.name, parent_id = want.parent_id, group_id = want.group_id, icon = want.icon, expanded = want.expanded,
		view_settings = was.view_settings || coalesce(patch -> 'view_settings', '{}')
	where c.id = cid;

	if want.parent_id is distinct from was.parent_id or want.group_id is distinct from was.group_id or patch ? 'position' then
		perform public.place_collection(cid, (patch ->> 'position')::int);
	end if;
	return query select * from public.collection_rows r where r.id = cid;
end
$$;

-- Deletes the Collections and every Collection nested in them, and sends all their Bookmarks to Trash.
-- Returns how many Collections were deleted.
create function api.delete_collections(ids bigint[]) returns bigint
language plpgsql as $$
declare
	gone bigint[];
begin
	with recursive tree as (
		select c.id from public.collections c where c.id = any(ids)
		union select c.id from public.collections c join tree t on c.parent_id = t.id
	)
	select array_agg(tree.id) into gone from tree;

	update public.bookmarks b set deleted_at = now(), updated_at = now()
	where b.collection_id = any(gone) and b.deleted_at is null;
	delete from public.collections c where c.id = any(gone);
	return coalesce(array_length(gone, 1), 0);
end
$$;

-- The owner's settings. groups: the Groups in order, each with its top-level Collection ids in order.
-- Makes the first Group when there is none.
create function api.get_settings() returns table (groups jsonb)
language plpgsql as $$
begin
	perform public.default_group();
	return query
		select jsonb_agg(
			jsonb_build_object(
				'id', g.id, 'name', g.name, 'position', g.position, 'collapsed', g.collapsed, 'hidden', g.hidden,
				'collections', coalesce(
					(select jsonb_agg(c.id order by c.position, c.id) from public.collections c where c.group_id = g.id),
					'[]'
				)
			)
			order by g.position, g.id
		)
		from public.groups g;
end
$$;

-- Replaces the owner's Groups with the list given, in order: [{name, collapsed, hidden, collections}], where collections
-- holds top-level Collection ids in order. Groups match the existing ones by position. A listed Collection moves to the
-- top level of its Group; unlisted ones stay where they are. Old Groups past the end of the list are deleted, which
-- fails while they hold a Collection. The list needs at least one Group.
create function api.set_groups(groups jsonb) returns setof public.groups
language plpgsql as $$
declare
	old bigint[] := array(select g.id from public.groups g order by g.position, g.id);
	g record;
	gid bigint;
begin
	if case when jsonb_typeof(groups) = 'array' then jsonb_array_length(groups) else 0 end = 0 then
		raise exception 'at least one Group is needed' using errcode = '22023';
	end if;

	for g in select e.value, (e.ordinality - 1)::int as i from jsonb_array_elements(groups) with ordinality e loop
		gid := old[g.i + 1];
		if gid is null then
			insert into public.groups (name, position, collapsed, hidden)
			values (
				g.value ->> 'name', g.i,
				coalesce((g.value ->> 'collapsed')::boolean, false), coalesce((g.value ->> 'hidden')::boolean, false)
			)
			returning id into gid;
		else
			update public.groups r
			set name = g.value ->> 'name', position = g.i,
				collapsed = coalesce((g.value ->> 'collapsed')::boolean, r.collapsed),
				hidden = coalesce((g.value ->> 'hidden')::boolean, r.hidden)
			where r.id = gid;
		end if;

		update public.collections c set group_id = gid, parent_id = null, position = (x.ordinality - 1)::int
		from jsonb_array_elements_text(coalesce(g.value -> 'collections', '[]')) with ordinality x
		where c.id = x.value::bigint;
	end loop;

	delete from public.groups r where r.id = any(old[jsonb_array_length(groups) + 1:]);
	return query select * from public.groups r order by r.position, r.id;
end
$$;
