-- As in collection_management.sql, but the update names the owner: requests over HTTP refuse an UPDATE without WHERE.
create or replace function api.update_collections(patch jsonb) returns bigint
language plpgsql as $$
declare
	n bigint;
begin
	if patch ? 'order_by' and patch ->> 'order_by' is distinct from 'name' then
		raise exception 'order_by can only be name' using errcode = '22023';
	end if;

	update public.collections c
	set expanded = coalesce((patch ->> 'expanded')::boolean, c.expanded),
		view_settings = c.view_settings || coalesce(patch -> 'view_settings', '{}')
	where c.owner_id = (select auth.uid());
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
