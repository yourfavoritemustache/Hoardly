-- Trash sorts by when Bookmarks were deleted, most recent first: the `deleted` sort.

alter table public.settings drop constraint settings_spaces_check;
alter table public.settings add constraint settings_spaces_check check (
	jsonb_typeof(spaces) = 'object' and spaces - '{unsorted,all,trash}'::text[] = '{}'
	and not jsonb_path_exists(spaces, '$.*.view ? (!(@ == "list" || @ == "headlines" || @ == "grid" || @ == "moodboard"))')
	and not jsonb_path_exists(spaces, '$.*.sort ? (!(@ == "newest" || @ == "oldest" || @ == "name" || @ == "domain" || @ == "manual" || @ == "deleted"))')
	-- Only Trash has Bookmarks to sort by deletion
	and spaces #>> '{unsorted,sort}' is distinct from 'deleted' and spaces #>> '{all,sort}' is distinct from 'deleted'
);

-- As in settings.sql, plus deleted: most recently deleted first (Bookmarks outside Trash last).
create or replace function api.list_bookmarks(space text, search text default '', sort text default null, page int default 0, per_page int default 50)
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
	if sort not in ('newest', 'oldest', 'name', 'domain', 'manual', 'deleted', 'relevance') then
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
			case when sort = 'deleted' then b.deleted_at end desc nulls last,
			case when sort = 'oldest' then b.created_at end,
			case when sort <> 'oldest' then b.created_at end desc,
			case when sort = 'oldest' then b.id end,
			b.id desc
		limit per_page offset greatest(coalesce(page, 0), 0) * per_page;
end
$$;
