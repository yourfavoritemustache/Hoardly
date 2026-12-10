-- As in export.sql, but the CSV's favorite reads true or false (concat_ws wrote a boolean as t or f).
create or replace function api.export_bookmarks(selection jsonb, format text) returns text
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
					public.csv_field(b.cover_url), b.favorite::text) || E'\n',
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
