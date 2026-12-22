-- A Collection's icon is an emoji or an image of the icon set, `<set>:<name>` ("flat-color-icons:folder").
-- collection_choices puts only an emoji in its labels: an image's name says nothing to a reader.
comment on column public.collections.icon is 'An emoji, or `<set>:<name>` from the icon set (src/data/modules/iconIndex.js)';

create or replace function api.collection_choices() returns table (id bigint, label text)
language sql stable as $$
	with recursive named as (
		select c.id, c.parent_id, c.group_id, c.position,
			concat_ws(' ', case when c.icon not like '%:%' then nullif(c.icon, '') end, c.name) as label
		from public.collections c
	), tree as (
		select n.id, g.name || ' › ' || n.label as label, array[g.position, g.id, n.position, n.id]::bigint[] as path
		from named n
		join public.groups g on g.id = n.group_id
		union all
		select n.id, t.label || ' › ' || n.label, t.path || array[n.position, n.id]::bigint[]
		from named n
		join tree t on n.parent_id = t.id
	)
	select tree.id, tree.label from tree order by tree.path
$$;
