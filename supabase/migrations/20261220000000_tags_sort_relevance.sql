-- Tags sort and search by relevance, shared by every device of the owner.
-- tags_sort: name | count (most Bookmarks first). search_by_relevance: searches sort by relevance at first.
alter table public.settings
	add column tags_sort text not null default 'name' check (tags_sort in ('name', 'count')),
	add column search_by_relevance boolean not null default true;

drop function api.update_settings(jsonb);
drop function api.get_settings();

-- As in reminder_email.sql, with tags_sort and search_by_relevance
create function api.get_settings()
returns table (
	groups jsonb, view text, sort text, last_collection boolean, collection_id bigint, theme text, buttons text[], spaces jsonb,
	reminder_email boolean, tags_sort text, search_by_relevance boolean
)
language plpgsql as $$
begin
	perform public.default_group();
	insert into public.settings default values on conflict (owner_id) do nothing;
	return query
		select (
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
			from public.groups g
		), s.view, s.sort, s.last_collection, s.collection_id, s.theme, s.buttons, s.spaces, s.reminder_email,
		s.tags_sort, s.search_by_relevance
		from public.settings s;
end
$$;

-- As in reminder_email.sql, with tags_sort and search_by_relevance
create function api.update_settings(patch jsonb)
returns table (
	groups jsonb, view text, sort text, last_collection boolean, collection_id bigint, theme text, buttons text[], spaces jsonb,
	reminder_email boolean, tags_sort text, search_by_relevance boolean
)
language plpgsql as $$
declare
	was public.settings;
	want public.settings;
begin
	perform api.get_settings();
	select * into was from public.settings;
	want := jsonb_populate_record(was, patch - 'spaces');
	update public.settings s
	set view = want.view, sort = want.sort, last_collection = want.last_collection, collection_id = want.collection_id,
		theme = want.theme, buttons = want.buttons, reminder_email = want.reminder_email,
		tags_sort = want.tags_sort, search_by_relevance = want.search_by_relevance,
		spaces = was.spaces || coalesce(
			(select jsonb_object_agg(e.key, coalesce(was.spaces -> e.key, '{}') || e.value) from jsonb_each(patch -> 'spaces') e),
			'{}'
		)
	where s.id = was.id;
	return query select * from api.get_settings();
end
$$;
