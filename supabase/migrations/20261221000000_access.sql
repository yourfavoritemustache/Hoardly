-- Access: when a Bookmark was last opened (its link, the Android reader or its edit view) and how many times.
-- Saving is no access. Existing Bookmarks start never accessed. Neither column is patchable, nor bumps updated_at.
alter table public.bookmarks
	add column accessed_at timestamptz,
	add column access_count int not null default 0;

-- One access, at a given time: the Android app sends accesses made offline later, with the time they happened.
-- A time ahead of the server's counts as now; an older one than the last keeps the last.
create function api.record_access(id bigint, at timestamptz default now()) returns void
language sql as $$
	update public.bookmarks b
	set accessed_at = greatest(b.accessed_at, least(coalesce(record_access.at, now()), now())), access_count = b.access_count + 1
	where b.id = record_access.id
$$;

-- As in issue_log.sql, plus accessed_at and access_count.
create or replace view public.bookmark_rows with (security_invoker = true) as
	select b.id, b.title, b.description, b.url, b.domain, b.cover_url, b.favicon_url, b.note, b.favorite, b.type,
		b.position, b.created_at, b.updated_at, b.collection_id, b.deleted_at, b.remind_at, b.needs_details, b.owner_id,
		public.tag_names(b.id) as tags, b.images, b.file_path, b.file_name, b.file_size, public.issue_list(b.id) as issues,
		b.accessed_at, b.access_count
	from public.bookmarks b;

-- Dropped first: create or replace cannot change a function's result columns.
drop function api.list_bookmarks(text, text, text, int, int);

-- As in issue_log.sql, plus accessed_at and access_count.
create function api.list_bookmarks(space text, search text default '', sort text default null, page int default 0, per_page int default 50)
returns table (
	id bigint, title text, description text, url text, domain text, cover_url text, favicon_url text, note text,
	favorite boolean, type text, "position" double precision, created_at timestamptz, updated_at timestamptz,
	collection_id bigint, deleted_at timestamptz, remind_at timestamptz, needs_details boolean, tags text[], count bigint,
	file_path text, file_name text, issues jsonb, accessed_at timestamptz, access_count int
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
			b.collection_id, b.deleted_at, b.remind_at, b.needs_details, public.tag_names(b.id), count(*) over (),
			b.file_path, b.file_name, public.issue_list(b.id), b.accessed_at, b.access_count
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

-- As in filters.sql, plus accessed:never and accessed:<N or >N with a unit (h hours, d days, w weeks, m months,
-- y years): accessed within the last N, or last accessed longer ago than N.
create or replace function public.parse_search(search text) returns jsonb
language sql immutable as $$
	with tokens as (
		select coalesce(m[1], m[3]) = '-' as negated, coalesce(m[2], m[4]) as token, m[2] is not null as quoted, n
		from regexp_matches(coalesce(search, ''), '(-?)"([^"]*)"?|(-?)(\S+)', 'g') with ordinality r (m, n)
	),
	terms as (
		select negated, n, not quoted and not negated and token ~* '^match:or$' as is_or,
			not quoted and token ~ '^(❤️|(notag|note|reminder|duplicate):true|type:[a-z]+|created:\d{4}-\d{2}|accessed:(never|[<>]\d{1,6}[hdwmy]))$' as filter,
			token ~ '^#.' as tag,
			case when token ~ '^#.' then substr(token, 2) else btrim(token) end as text
		from tokens
	)
	select jsonb_build_object(
		'or', coalesce(bool_or(is_or), false),
		'terms', coalesce(
			jsonb_agg(jsonb_build_object('text', text, 'tag', tag, 'not', negated, 'filter', filter) order by n)
				filter (where not is_or and text <> ''),
			'[]'
		)
	)
	from terms
$$;

-- accessed:<N> as an interval: '<7d' is 7 days
create function public.access_interval(term text) returns interval
language sql immutable as $$
	select make_interval(
		years => case when right(term, 1) = 'y' then n else 0 end,
		months => case when right(term, 1) = 'm' then n else 0 end,
		weeks => case when right(term, 1) = 'w' then n else 0 end,
		days => case when right(term, 1) = 'd' then n else 0 end,
		hours => case when right(term, 1) = 'h' then n else 0 end
	)
	from (select substring(term from '\d+')::int as n) x
$$;

-- As in files.sql, plus accessed: (a Bookmark never accessed passes neither <N nor >N)
create or replace function public.search_hits(b public.bookmarks, q jsonb) returns table (negated boolean, filter boolean, weight int)
language sql stable as $$
	select (t ->> 'not')::boolean, (t ->> 'filter')::boolean,
		case when (t ->> 'filter')::boolean then (case
			when t ->> 'text' = '❤️' then b.favorite
			when t ->> 'text' = 'notag:true' then cardinality(tags) = 0
			when t ->> 'text' = 'note:true' then b.note <> ''
			when t ->> 'text' = 'reminder:true' then b.remind_at is not null
			when t ->> 'text' = 'duplicate:true' then public.is_duplicate(b)
			when t ->> 'text' like 'type:%' then b.type = substr(t ->> 'text', 6)
			when t ->> 'text' = 'accessed:never' then b.accessed_at is null
			when t ->> 'text' like 'accessed:<%' then coalesce(b.accessed_at > now() - public.access_interval(t ->> 'text'), false)
			when t ->> 'text' like 'accessed:>%' then coalesce(b.accessed_at <= now() - public.access_interval(t ->> 'text'), false)
			else to_char(b.created_at, 'YYYY-MM') = substr(t ->> 'text', 9)
		end)::int
		when (t ->> 'tag')::boolean then
			3 * (exists (select from unnest(tags) n where lower(n) = lower(t ->> 'text')))::int
		else
			4 * (strpos(lower(b.title), lower(t ->> 'text')) > 0)::int
			+ 3 * (strpos(lower(array_to_string(tags, E'\n')), lower(t ->> 'text')) > 0)::int
			+ 2 * (strpos(lower(coalesce(b.description, '')), lower(t ->> 'text')) > 0)::int
			+ (strpos(lower(coalesce(b.url, '')), lower(t ->> 'text')) > 0)::int
			+ (strpos(lower(coalesce(b.note, '')), lower(t ->> 'text')) > 0)::int
		end
	from jsonb_array_elements(q -> 'terms') t, (select public.tag_names(b.id) as tags) bt
$$;

revoke execute on function public.access_interval from public, anon;
grant execute on function public.access_interval to authenticated;

-- As in filters.sql, plus accessed: {never, day (<24h), week (<7d), month_ago (>30d)}, the search suggestions' counts.
create or replace function api.bookmark_filters(space text, search text default '') returns jsonb
language sql stable as $$
	with found as (select b from public.space_bookmarks(space, search) b)
	select jsonb_build_object(
		'favorites', count(*) filter (where (b).favorite),
		'notag', count(*) filter (where not exists (select from public.bookmark_tags bt where bt.bookmark_id = (b).id)),
		'note', count(*) filter (where (b).note <> ''),
		'reminder', count(*) filter (where (b).remind_at is not null),
		'duplicates', count(*) filter (where public.is_duplicate(b)),
		'accessed', jsonb_build_object(
			'never', count(*) filter (where (b).accessed_at is null),
			'day', count(*) filter (where (b).accessed_at > now() - interval '24 hours'),
			'week', count(*) filter (where (b).accessed_at > now() - interval '7 days'),
			'month_ago', count(*) filter (where (b).accessed_at <= now() - interval '30 days')
		),
		'types', (
			select coalesce(jsonb_agg(jsonb_build_object('type', type, 'count', n) order by n desc, type), '[]')
			from (select (b).type, count(*) n from found group by 1) x
		),
		'months', (
			select coalesce(jsonb_agg(jsonb_build_object('month', month, 'count', n) order by month desc), '[]')
			from (select to_char((b).created_at, 'YYYY-MM') as month, count(*) n from found group by 1) x
		)
	)
	from found
$$;
