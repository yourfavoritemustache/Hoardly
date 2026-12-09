-- Merges the Collections in ids into `to`: their Bookmarks (Trash included) and their child Collections move into it,
-- the children last among its children, then the merged Collections are deleted. `to` is skipped in ids, and cannot be
-- nested in one of them. Returns how many Collections were deleted.
create function api.merge_collections(ids bigint[], "to" bigint) returns bigint
language plpgsql as $$
declare
	target bigint := "to";
	child bigint;
	n bigint;
begin
	ids := array_remove(ids, target);
	if not exists (select 1 from public.collections c where c.id = target) then
		raise exception 'no Collection to merge into' using errcode = '22023';
	end if;
	if target in (
		with recursive tree as (
			select c.id from public.collections c where c.id = any(ids)
			union select c.id from public.collections c join tree t on c.parent_id = t.id
		)
		select tree.id from tree
	) then
		raise exception 'a Collection cannot merge into one nested in it' using errcode = '22023';
	end if;

	update public.bookmarks b set collection_id = target, updated_at = now() where b.collection_id = any(ids);
	for child in
		select c.id from public.collections c
		where c.parent_id = any(ids) and c.id <> all(ids)
		order by array_position(ids, c.parent_id), c.position, c.id
	loop
		update public.collections c set parent_id = target, group_id = null where c.id = child;
		perform public.place_collection(child, null);
	end loop;

	delete from public.collections c where c.id = any(ids);
	get diagnostics n = row_count;
	return n;
end
$$;

-- Deletes every Collection that holds no Bookmark outside Trash, itself or in the Collections nested in it. Their
-- Bookmarks in Trash restore to Unsorted. Returns how many Collections were deleted.
create function api.remove_empty_collections() returns bigint
language plpgsql as $$
declare
	n bigint;
begin
	with recursive kept as (
		select b.collection_id as id from public.bookmarks b where b.deleted_at is null and b.collection_id is not null
		union select c.parent_id from public.collections c join kept k on c.id = k.id where c.parent_id is not null
	)
	delete from public.collections c where c.id not in (select kept.id from kept);
	get diagnostics n = row_count;
	return n;
end
$$;

-- Changes every Collection: expanded, and view_settings merged into each stored one. order_by 'name' also renumbers each
-- set of siblings, and the Groups, by name ignoring case. Returns how many Collections there are.
create function api.update_collections(patch jsonb) returns bigint
language plpgsql as $$
declare
	n bigint;
begin
	if patch ? 'order_by' and patch ->> 'order_by' is distinct from 'name' then
		raise exception 'order_by can only be name' using errcode = '22023';
	end if;

	update public.collections c
	set expanded = coalesce((patch ->> 'expanded')::boolean, c.expanded),
		view_settings = c.view_settings || coalesce(patch -> 'view_settings', '{}');
	get diagnostics n = row_count;

	if patch ->> 'order_by' = 'name' then
		update public.collections c set position = s.i
		from (
			select c2.id, (row_number() over (partition by c2.parent_id, c2.group_id order by lower(c2.name), c2.id) - 1)::int as i
			from public.collections c2
		) s
		where c.id = s.id;
		update public.groups g set position = s.i
		from (select g2.id, (row_number() over (order by lower(g2.name), g2.id) - 1)::int as i from public.groups g2) s
		where g.id = s.id;
	end if;
	return n;
end
$$;
