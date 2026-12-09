-- Views, sorts and settings. A space is shown in one of four views and sorted one of five ways.
-- A Collection keeps its own in collections.view_settings: {view, sort, hide}; Unsorted, All and Trash keep theirs in
-- settings.spaces. hide lists the fields hidden from cards, each as '<view>_<field>', so every view has its own.

-- One row per owner, made by get_settings. view and sort apply wherever a space has none of its own.
create table public.settings (
	id bigint generated always as identity primary key,
	view text not null default 'list' check (view in ('list', 'headlines', 'grid', 'moodboard')),
	sort text not null default 'newest' check (sort in ('newest', 'oldest', 'name', 'domain', 'manual')),
	-- Where new Bookmarks go: the Collection used last, else collection_id (null = Unsorted)
	last_collection boolean not null default true,
	collection_id bigint,
	-- null follows the device's light or dark mode
	theme text check (theme in ('light', 'night')),
	-- Buttons shown when hovering a Bookmark, in order
	buttons text[] not null default '{preview,edit,remove}' check (
		buttons <@ '{select,current_tab,new_tab,preview,web,copy,important,tags,edit,remove}'
	),
	-- {unsorted, all, trash}: each {view, sort, hide}, like collections.view_settings
	spaces jsonb not null default '{}' check (
		jsonb_typeof(spaces) = 'object' and spaces - '{unsorted,all,trash}'::text[] = '{}'
		and not jsonb_path_exists(spaces, '$.*.view ? (!(@ == "list" || @ == "headlines" || @ == "grid" || @ == "moodboard"))')
		and not jsonb_path_exists(spaces, '$.*.sort ? (!(@ == "newest" || @ == "oldest" || @ == "name" || @ == "domain" || @ == "manual"))')
	)
);
select public.add_owner_rule('public.settings');
alter table public.settings
	add unique (owner_id),
	add foreign key (collection_id, owner_id) references public.collections (id, owner_id) on delete set null (collection_id);
create index on public.settings (collection_id);

-- Stored views take Hoardly's names
update public.collections set view_settings = view_settings || jsonb_build_object(
	'view', case view_settings ->> 'view' when 'simple' then 'headlines' when 'masonry' then 'moodboard' else view_settings ->> 'view' end
) where view_settings ? 'view';
-- Drops any view outside the four, so the check below holds
update public.collections set view_settings = view_settings - 'view'
where view_settings ->> 'view' not in ('list', 'headlines', 'grid', 'moodboard');
alter table public.collections add check (
	jsonb_typeof(view_settings) = 'object'
	and coalesce(view_settings ->> 'view', 'list') in ('list', 'headlines', 'grid', 'moodboard')
	and coalesce(view_settings ->> 'sort', 'newest') in ('newest', 'oldest', 'name', 'domain', 'manual')
);

-- As in collections.sql, but a Collection created without a view takes the default one.
create or replace function api.save_collection(item jsonb) returns setof public.collection_rows
language plpgsql as $$
declare
	i public.collections := jsonb_populate_record(null::public.collections, item);
	cid bigint;
begin
	insert into public.collections (name, parent_id, group_id, icon, expanded, view_settings)
	values (
		i.name, i.parent_id,
		case when i.parent_id is null then coalesce(i.group_id, public.default_group()) end,
		i.icon, coalesce(i.expanded, false),
		jsonb_strip_nulls(jsonb_build_object('view', (select s.view from public.settings s))) || coalesce(i.view_settings, '{}')
	)
	returning id into cid;
	perform public.place_collection(cid, i.position);
	return query select * from public.collection_rows r where r.id = cid;
end
$$;

-- Manual order: Bookmarks run by position, those never placed (null) first, newest first.
-- Moves a Bookmark to index `at` among the Bookmarks of its space (its Collection, or Unsorted; Trash apart) in manual
-- order (null or past the end = last) and numbers them 0, 1, 2…
create function api.reorder_bookmark(id bigint, at int) returns void
language plpgsql as $$
declare
	me public.bookmarks;
	others int;
begin
	select * into me from public.bookmarks b where b.id = reorder_bookmark.id;
	if not found then
		return;
	end if;
	select count(*) into others from public.bookmarks b
	where b.id <> me.id and b.collection_id is not distinct from me.collection_id and (b.deleted_at is null) = (me.deleted_at is null);
	at := least(greatest(coalesce(at, others), 0), others);

	update public.bookmarks b set position = s.i + (s.i >= at)::int
	from (
		select b2.id, (row_number() over (order by b2.position asc nulls first, b2.created_at desc, b2.id desc) - 1)::int as i
		from public.bookmarks b2
		where b2.id <> me.id and b2.collection_id is not distinct from me.collection_id
			and (b2.deleted_at is null) = (me.deleted_at is null)
	) s
	where b.id = s.id;
	update public.bookmarks b set position = at where b.id = me.id;
end
$$;

drop function api.list_bookmarks(text, text, text, int, int);

-- As in search.sql, with every sort: newest | oldest | name (title A–Z) | domain (A–Z) | manual (see reorder_bookmark)
-- | relevance. Ties go newest first.
create function api.list_bookmarks(space text, search text default '', sort text default null, page int default 0, per_page int default 50)
returns table (
	id bigint, title text, description text, url text, domain text, cover_url text, favicon_url text, note text,
	favorite boolean, type text, "position" double precision, created_at timestamptz, updated_at timestamptz,
	collection_id bigint, deleted_at timestamptz, remind_at timestamptz, needs_details boolean, tags text[], count bigint
)
language plpgsql stable as $$
declare
	q jsonb := public.parse_search(search);
begin
	sort := coalesce(sort, case when jsonb_array_length(q -> 'terms') > 0 then 'relevance' else 'newest' end);
	if sort not in ('newest', 'oldest', 'name', 'domain', 'manual', 'relevance') then
		raise exception 'unknown sort: %', sort using errcode = '22023';
	end if;
	per_page := least(greatest(coalesce(per_page, 50), 1), 200);
	return query
		select b.id, b.title, b.description, b.url, b.domain, b.cover_url, b.favicon_url, b.note,
			b.favorite, b.type, b.position, b.created_at, b.updated_at,
			b.collection_id, b.deleted_at, b.remind_at, b.needs_details, public.tag_names(b.id), count(*) over ()
		from public.space_bookmarks(space, search) b
		order by
			case when sort = 'relevance' then public.search_score(b, q) end desc,
			case when sort = 'name' then lower(b.title) end,
			case when sort = 'domain' then b.domain end,
			case when sort = 'manual' then b.position end asc nulls first,
			case when sort = 'oldest' then b.created_at end,
			case when sort <> 'oldest' then b.created_at end desc,
			case when sort = 'oldest' then b.id end,
			b.id desc
		limit per_page offset greatest(coalesce(page, 0), 0) * per_page;
end
$$;

drop function api.get_settings();

-- The owner's settings (see public.settings), made with the defaults when there are none, and groups: the Groups in
-- order, each with its top-level Collection ids in order. Makes the first Group when there is none.
create function api.get_settings()
returns table (
	groups jsonb, view text, sort text, last_collection boolean, collection_id bigint, theme text, buttons text[], spaces jsonb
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
		), s.view, s.sort, s.last_collection, s.collection_id, s.theme, s.buttons, s.spaces
		from public.settings s;
end
$$;

-- Changes the settings named in patch (column names of public.settings). Each space in patch.spaces is merged into the
-- stored one, so {"spaces": {"trash": {"view": "grid"}}} keeps Trash's sort. Returns get_settings.
create function api.update_settings(patch jsonb)
returns table (
	groups jsonb, view text, sort text, last_collection boolean, collection_id bigint, theme text, buttons text[], spaces jsonb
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
		theme = want.theme, buttons = want.buttons,
		spaces = was.spaces || coalesce(
			(select jsonb_object_agg(e.key, coalesce(was.spaces -> e.key, '{}') || e.value) from jsonb_each(patch -> 'spaces') e),
			'{}'
		)
	where s.id = was.id;
	return query select * from api.get_settings();
end
$$;
