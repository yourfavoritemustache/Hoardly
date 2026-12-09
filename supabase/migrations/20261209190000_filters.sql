-- Filters: the filter panel's choices are search operators, so they combine with words, with each other and with the space.

-- Whether a Bookmark is a Duplicate: a copy of an older Bookmark with the same URL (files are never Duplicates).
create function public.is_duplicate(b public.bookmarks) returns boolean
language sql stable as $$
	select b.type <> 'file' and exists (
		select from public.bookmarks o
		where o.owner_id = b.owner_id and o.url_key = b.url_key and o.deleted_at is null and o.type <> 'file'
			and (o.created_at, o.id) < (b.created_at, b.id)
	)
$$;

-- As in search.sql, plus filters: ❤️, notag:true, note:true, reminder:true, duplicate:true, type:<type> and
-- created:<YYYY-MM>, unquoted and optionally negated. A filter term has "filter": true; every term carries the key.
create or replace function public.parse_search(search text) returns jsonb
language sql immutable as $$
	with tokens as (
		select coalesce(m[1], m[3]) = '-' as negated, coalesce(m[2], m[4]) as token, m[2] is not null as quoted, n
		from regexp_matches(coalesce(search, ''), '(-?)"([^"]*)"?|(-?)(\S+)', 'g') with ordinality r (m, n)
	),
	terms as (
		select negated, n, not quoted and not negated and token ~* '^match:or$' as is_or,
			not quoted and token ~ '^(❤️|(notag|note|reminder|duplicate):true|type:[a-z]+|created:\d{4}-\d{2})$' as filter,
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

-- Dropped first: create or replace cannot change a function's result columns.
drop function public.search_hits(public.bookmarks, jsonb);

-- As in search.sql, plus whether the term is a filter; a filter weighs 1 when the Bookmark passes it.
-- shortcut: created:<month> (and bookmark_filters' months) read created_at in the database's time zone (UTC); pass the user's zone if months look off by a day
create function public.search_hits(b public.bookmarks, q jsonb) returns table (negated boolean, filter boolean, weight int)
language sql stable as $$
	select (t ->> 'not')::boolean, (t ->> 'filter')::boolean,
		case when (t ->> 'filter')::boolean then (case
			when t ->> 'text' = '❤️' then b.favorite
			when t ->> 'text' = 'notag:true' then cardinality(tags) = 0
			when t ->> 'text' = 'note:true' then b.note <> ''
			when t ->> 'text' = 'reminder:true' then b.remind_at is not null
			when t ->> 'text' = 'duplicate:true' then public.is_duplicate(b)
			when t ->> 'text' like 'type:%' then b.type = substr(t ->> 'text', 6)
			else to_char(b.created_at, 'YYYY-MM') = substr(t ->> 'text', 9)
		end)::int
		when (t ->> 'tag')::boolean then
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

-- As in search.sql, but filters always all apply, like exclusions: match:OR picks among words and Tags only.
create or replace function public.search_matches(b public.bookmarks, q jsonb) returns boolean
language sql stable as $$
	select coalesce(bool_and(weight = 0) filter (where negated), true)
		and coalesce(bool_and(weight > 0) filter (where filter and not negated), true)
		and coalesce(case when (q ->> 'or')::boolean
			then bool_or(weight > 0) filter (where not negated and not filter)
			else bool_and(weight > 0) filter (where not negated and not filter)
		end, true)
	from public.search_hits(b, q)
$$;

revoke execute on function public.is_duplicate, public.search_hits from public, anon;
grant execute on function public.is_duplicate, public.search_hits to authenticated;

-- The Bookmarks in a space: 'unsorted', 'all', 'trash', 'favorites', 'duplicates' or a Collection id, that match search.
-- Only 'trash' holds Bookmarks in Trash. 'duplicates' holds every copy but the original (see is_duplicate).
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
			when 'duplicates' then public.is_duplicate(b)
			else b.collection_id = collection
		end
		and (jsonb_array_length(q -> 'terms') = 0 or public.search_matches(b, q));
end
$$;

-- The filter panel's counts over the Bookmarks in a space that match search (see space_bookmarks):
-- {favorites, notag, note, reminder, duplicates, types: [{type, count}], months: [{month: 'YYYY-MM', count}]}.
-- Types run most used first, months newest first. Tags are counted by list_tags.
create function api.bookmark_filters(space text, search text default '') returns jsonb
language sql stable as $$
	with found as (select b from public.space_bookmarks(space, search) b)
	select jsonb_build_object(
		'favorites', count(*) filter (where (b).favorite),
		'notag', count(*) filter (where not exists (select from public.bookmark_tags bt where bt.bookmark_id = (b).id)),
		'note', count(*) filter (where (b).note <> ''),
		'reminder', count(*) filter (where (b).remind_at is not null),
		'duplicates', count(*) filter (where public.is_duplicate(b)),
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
