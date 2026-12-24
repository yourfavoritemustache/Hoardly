-- As in access.sql, plus sort 'random': a new order on every call, so pages of it overlap; take one page.
-- Volatile, as random() is.
create or replace function api.list_bookmarks(space text, search text default '', sort text default null, page int default 0, per_page int default 50)
returns table (
	id bigint, title text, description text, url text, domain text, cover_url text, favicon_url text, note text,
	favorite boolean, type text, "position" double precision, created_at timestamptz, updated_at timestamptz,
	collection_id bigint, deleted_at timestamptz, remind_at timestamptz, needs_details boolean, tags text[], count bigint,
	file_path text, file_name text, issues jsonb, accessed_at timestamptz, access_count int
)
language plpgsql volatile as $$
declare
	q jsonb := public.parse_search(search);
begin
	sort := coalesce(sort, case when jsonb_array_length(q -> 'terms') > 0 then 'relevance' else 'newest' end);
	if sort not in ('newest', 'oldest', 'name', 'domain', 'manual', 'deleted', 'relevance', 'random') then
		raise exception 'unknown sort: %', sort using errcode = '22023';
	end if;
	per_page := least(greatest(coalesce(per_page, 50), 1), 200);
	return query
		select b.id, b.title, b.description, b.url, b.domain, b.cover_url, b.favicon_url, b.note,
			b.favorite, b.type, b.position, b.created_at, b.updated_at,
			b.collection_id, b.deleted_at, b.remind_at, b.needs_details, public.tag_names(b.id), count(*) over (),
			b.file_path, b.file_name, public.issue_list(b.id), b.accessed_at, b.access_count
		from public.space_bookmarks(space, search) b
		order by
			case when sort = 'random' then random() end,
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
