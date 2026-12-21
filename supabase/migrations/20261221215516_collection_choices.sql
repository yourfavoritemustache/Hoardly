-- For scripts that pick where a Bookmark goes, such as an iPhone shortcut: every Collection, in sidebar order, labelled
-- with its Group and the Collections above it, each Collection with its icon ("My Collections › 🎨 Design › Logos").
-- Groups hold no Bookmarks, so none is a row of its own. Hidden Groups are included.
create function api.collection_choices() returns table (id bigint, label text)
language sql stable as $$
	with recursive tree as (
		select c.id, g.name || ' › ' || concat_ws(' ', nullif(c.icon, ''), c.name) as label,
			array[g.position, g.id, c.position, c.id]::bigint[] as path
		from public.collections c
		join public.groups g on g.id = c.group_id
		union all
		select c.id, t.label || ' › ' || concat_ws(' ', nullif(c.icon, ''), c.name), t.path || array[c.position, c.id]::bigint[]
		from public.collections c
		join tree t on c.parent_id = t.id
	)
	select tree.id, tree.label from tree order by tree.path
$$;
