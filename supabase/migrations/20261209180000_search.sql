-- Search: one parser for the search string, shared by lists, filters and bulk selection (all go through space_bookmarks).

-- The search string as {"or": bool, "terms": [{"text", "tag", "not"}]}. Operators: word, "phrase", -word, -"phrase",
-- #tag, -#tag, "#tag name" and match:OR (any term instead of all; exclusions still all apply). An unclosed quote runs to the end.
create function public.parse_search(search text) returns jsonb
language sql immutable as $$
	with tokens as (
		select coalesce(m[1], m[3]) = '-' as negated, coalesce(m[2], m[4]) as token, m[2] is not null as quoted, n
		from regexp_matches(coalesce(search, ''), '(-?)"([^"]*)"?|(-?)(\S+)', 'g') with ordinality r (m, n)
	),
	terms as (
		select negated, n, not quoted and not negated and token ~* '^match:or$' as is_or,
			token ~ '^#.' as tag, case when token ~ '^#.' then substr(token, 2) else btrim(token) end as text
		from tokens
	)
	select jsonb_build_object(
		'or', coalesce(bool_or(is_or), false),
		'terms', coalesce(
			jsonb_agg(jsonb_build_object('text', text, 'tag', tag, 'not', negated) order by n) filter (where not is_or and text <> ''),
			'[]'
		)
	)
	from terms
$$;

-- Each positive term's weight in a Bookmark: title 4, Tags 3, description 2, URL 1, Note 1 (0 when it misses).
-- A #tag weighs 3 when the Bookmark carries it.
-- shortcut: substring matching with no index scans the owner's Bookmarks; add pg_trgm indexes if search gets slow
create function public.search_hits(b public.bookmarks, q jsonb) returns table (negated boolean, weight int)
language sql stable as $$
	select (t ->> 'not')::boolean,
		case when (t ->> 'tag')::boolean then
			3 * (exists (select from unnest(tags) n where lower(n) = lower(t ->> 'text')))::int
		else
			4 * (strpos(lower(b.title), lower(t ->> 'text')) > 0)::int
			+ 3 * (strpos(lower(array_to_string(tags, E'\n')), lower(t ->> 'text')) > 0)::int
			+ 2 * (strpos(lower(coalesce(b.description, '')), lower(t ->> 'text')) > 0)::int
			+ (strpos(lower(b.url), lower(t ->> 'text')) > 0)::int
			+ (strpos(lower(coalesce(b.note, '')), lower(t ->> 'text')) > 0)::int
		end
	from jsonb_array_elements(q -> 'terms') t, (select public.tag_names(b.id) as tags) bt
$$;

-- Whether a Bookmark matches a parsed search (see parse_search).
create function public.search_matches(b public.bookmarks, q jsonb) returns boolean
language sql stable as $$
	select coalesce(bool_and(weight = 0) filter (where negated), true)
		and coalesce(case when (q ->> 'or')::boolean
			then bool_or(weight > 0) filter (where not negated)
			else bool_and(weight > 0) filter (where not negated)
		end, true)
	from public.search_hits(b, q)
$$;

-- A Bookmark's relevance to a parsed search: the weights of its positive terms.
create function public.search_score(b public.bookmarks, q jsonb) returns int
language sql stable as $$
	select coalesce(sum(weight), 0)::int from public.search_hits(b, q) where not negated
$$;

revoke execute on function public.search_hits, public.search_matches, public.search_score from public, anon;
grant execute on function public.search_hits, public.search_matches, public.search_score to authenticated;

-- The Bookmarks in a space: 'unsorted', 'all', 'trash', 'favorites', 'duplicates' or a Collection id, that match search.
-- Only 'trash' holds Bookmarks in Trash. 'duplicates' holds every copy but the original.
create or replace function public.space_bookmarks(space text, search text default '') returns setof public.bookmarks
language plpgsql stable as $$
declare
	-- Cast outside the query: the planner may fold a cast inside CASE even when its branch is never taken
	collection bigint := case when space ~ '^[0-9]+$' then space::bigint end;
	q jsonb := public.parse_search(search);
begin
	if collection is null and space not in ('unsorted', 'all', 'trash', 'favorites', 'duplicates') then
		raise exception 'unknown space: %', space using errcode = '22023';
	end if;
	return query
		select * from public.bookmarks b
		where (b.deleted_at is not null) = (space = 'trash') and case space
			when 'unsorted' then b.collection_id is null
			when 'all' then true
			when 'trash' then true
			when 'favorites' then b.favorite
			when 'duplicates' then b.type <> 'file' and exists (
				select from public.bookmarks o
				where o.owner_id = b.owner_id and o.url_key = b.url_key and o.deleted_at is null and o.type <> 'file'
					and (o.created_at, o.id) < (b.created_at, b.id)
			)
			else b.collection_id = collection
		end
		and (jsonb_array_length(q -> 'terms') = 0 or public.search_matches(b, q));
end
$$;

-- Dropped first: create or replace cannot change a function's arguments or remove a default.
drop function api.list_bookmarks(text, text, text, int, int);
drop function api.list_tags(text, text);

-- One page of Bookmarks in a space that match search (see space_bookmarks).
-- sort: newest | oldest | relevance (most relevant first, then newest); relevance by default while searching, else newest.
-- page starts at 0; per_page is 50 by default and at most 200. count is the total over all pages.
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
	if sort not in ('newest', 'oldest', 'relevance') then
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
			case when sort = 'oldest' then b.created_at end,
			case when sort <> 'oldest' then b.created_at end desc,
			case when sort = 'oldest' then b.id end,
			b.id desc
		limit per_page offset greatest(coalesce(page, 0), 0) * per_page;
end
$$;

-- The Tags of the Bookmarks in a space that match search (see space_bookmarks), with how many of them carry each.
-- sort: count (most used first) | name.
create function api.list_tags(space text, sort text default 'count', search text default '') returns table (name text, count bigint)
language plpgsql stable as $$
begin
	if sort not in ('count', 'name') then
		raise exception 'unknown sort: %', sort using errcode = '22023';
	end if;
	return query
		select t.name, count(*)
		from public.space_bookmarks(space, search) b
		join public.bookmark_tags bt on bt.bookmark_id = b.id
		join public.tags t on t.id = bt.tag_id
		group by t.id, t.name
		order by case when sort = 'count' then count(*) end desc, lower(t.name), t.name;
end
$$;
