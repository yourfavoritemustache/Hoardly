-- Export: the owner downloads the whole library, one Collection or a selection as Netscape HTML or CSV.

create function public.html_escape(s text) returns text
language sql immutable as $$
	select replace(replace(replace(replace(s, '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;')
$$;

create function public.csv_field(s text) returns text
language sql immutable as $$
	select '"' || replace(coalesce(s, ''), '"', '""') || '"'
$$;

-- The lines of one folder of a Netscape bookmarks file: its child Collections among folders, then its Bookmarks among
-- ids (parent null: the top-level Collections, then Unsorted). Each line ends with a newline.
create function public.export_folder(parent bigint, ids bigint[], folders bigint[], depth int) returns text
language plpgsql stable as $$
declare
	pad text := repeat('    ', depth);
begin
	return coalesce((
		select string_agg(
			pad || '<DT><H3>' || public.html_escape(c.name) || E'</H3>\n' || pad || E'<DL><p>\n'
				|| public.export_folder(c.id, ids, folders, depth + 1) || pad || E'</DL><p>\n',
			'' order by g.position, c.position, c.id)
		from public.collections c left join public.groups g on g.id = c.group_id
		where c.parent_id is not distinct from parent and c.id = any(folders)
	), '') || coalesce((
		select string_agg(
			pad || '<DT><A HREF="' || public.html_escape(b.url) || '"'
				|| ' ADD_DATE="' || extract(epoch from b.created_at)::bigint || '"'
				|| ' LAST_MODIFIED="' || extract(epoch from b.updated_at)::bigint || '"'
				|| case when cardinality(t.tags) > 0
					then ' TAGS="' || public.html_escape(array_to_string(t.tags, ',')) || '"' else '' end
				|| case when b.cover_url <> '' then ' DATA-COVER="' || public.html_escape(b.cover_url) || '"' else '' end
				|| case when b.favorite then ' DATA-IMPORTANT="true"' else '' end
				|| '>' || public.html_escape(b.title) || E'</A>\n'
				|| case when b.note <> '' then pad || '<DD>' || public.html_escape(b.note) || E'\n' else '' end,
			'' order by b.created_at, b.id)
		from public.bookmarks b, lateral (select public.tag_names(b.id) as tags) t
		where b.id = any(ids) and b.collection_id is not distinct from parent
	), '');
end
$$;

-- The selected Bookmarks (see selected_bookmarks), uploaded files included, as text in format:
-- html: a Netscape bookmarks file (Chrome, Firefox, Raindrop and Hoardly's own import read it) whose folders are the
--   Collections holding them and those Collections' parents; Unsorted Bookmarks sit outside every folder. A Note is
--   the link's <DD>; Tags, cover and Favorite are TAGS, DATA-COVER and DATA-IMPORTANT, as in Raindrop's export.
-- csv: Raindrop's columns, without highlights: id, title, note, excerpt, url, folder (the Collection's path, parents
--   first, joined by ' / '; empty for Unsorted), tags (joined by ', '), created (UTC), cover, favorite.
-- Oldest first.
create function api.export_bookmarks(selection jsonb, format text) returns text
language plpgsql stable as $$
declare
	ids bigint[];
	folders bigint[];
begin
	if format not in ('html', 'csv') then
		raise exception 'unknown format: %', format using errcode = '22023';
	end if;
	select coalesce(array_agg(s.id), '{}') into ids from public.selected_bookmarks(selection) s;

	if format = 'csv' then
		return (
			with recursive paths as (
				select c.id, c.name as path from public.collections c where c.parent_id is null
				union all
				select c.id, p.path || ' / ' || c.name from public.collections c join paths p on c.parent_id = p.id
			)
			select E'id,title,note,excerpt,url,folder,tags,created,cover,favorite\n' || coalesce(string_agg(
				concat_ws(',', b.id, public.csv_field(b.title), public.csv_field(b.note),
					public.csv_field(b.description), public.csv_field(b.url), public.csv_field(p.path),
					public.csv_field(array_to_string(public.tag_names(b.id), ', ')),
					to_char(b.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
					public.csv_field(b.cover_url), b.favorite) || E'\n',
				'' order by b.created_at, b.id), '')
			from public.bookmarks b left join paths p on p.id = b.collection_id
			where b.id = any(ids)
		);
	end if;

	with recursive up as (
		select c.id, c.parent_id from public.collections c
		where c.id in (select b.collection_id from public.bookmarks b where b.id = any(ids))
		union
		select c.id, c.parent_id from public.collections c join up on c.id = up.parent_id
	)
	select coalesce(array_agg(id), '{}') into folders from up;

	return E'<!DOCTYPE NETSCAPE-Bookmark-file-1>\n'
		|| E'<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">\n'
		|| E'<TITLE>Hoardly Bookmarks</TITLE>\n<H1>Hoardly Bookmarks</H1>\n<DL><p>\n'
		|| public.export_folder(null, ids, folders, 1)
		|| E'</DL><p>\n';
end
$$;
revoke execute on function public.html_escape, public.csv_field, public.export_folder from public, anon;
grant execute on function public.html_escape, public.csv_field, public.export_folder to authenticated;
