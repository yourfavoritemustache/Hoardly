-- File uploads. The client uploads a file with supabase-js to the private bucket `files`, at <owner id>/<random name>,
-- then saves it with save_bookmarks as a file Bookmark: type file, no url, file_path, file_name and file_size.
-- Deleting a file Bookmark forever deletes the stored file through the Storage API (delete_file), which needs the Vault
-- secrets project_url (e.g. https://<ref>.supabase.co) and service_role_key.

-- Raindrop's file types: images, videos, audio, epub, pdf, Markdown and text. Storage refuses others and files over 50 MB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('files', 'files', false, 52428800, array[
	'image/jpeg', 'image/gif', 'image/png', 'image/webp', 'image/heic',
	'video/mp4', 'video/quicktime', 'video/x-ms-wmv', 'video/webm',
	'audio/mpeg', 'audio/wav', 'audio/aiff', 'audio/flac',
	'application/epub+zip', 'application/pdf', 'text/markdown', 'text/plain'
]);

-- Owner rule for stored files: each user reads and uploads only in their own folder, and with TOTP on, only once
-- signed in fully. No update. The owner deletes only a file no Bookmark holds (an upload whose save failed); a
-- Bookmark's file goes with it through delete_file.
create policy files_read on storage.objects for select to authenticated using (
	bucket_id = 'files' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.signed_in_fully())
);
create policy files_upload on storage.objects for insert to authenticated with check (
	bucket_id = 'files' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.signed_in_fully())
);

-- A Bookmark has a url, or is an uploaded file with none. The path is a plain name in the owner's folder, so the
-- Storage request in delete_file cannot reach another owner's file; unique, so deleting one Bookmark frees no other's.
alter table public.bookmarks
	alter column url drop not null,
	add column file_path text unique,
	add column file_name text,
	add column file_size bigint,
	add constraint bookmarks_url_or_file check (
		file_path is null and url is not null
		or file_path is not null and url is null and type = 'file' and file_name is not null and file_size is not null
			and file_path ~ ('^' || owner_id::text || '/[A-Za-z0-9_-]+$')
	);

-- Stored files, continued (needs file_path): the owner deletes only a file no Bookmark holds
create policy files_delete on storage.objects for delete to authenticated using (
	bucket_id = 'files' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.signed_in_fully())
	and not exists (select from public.bookmarks b where b.file_path = objects.name)
);

create or replace view public.bookmark_rows with (security_invoker = true) as
	select b.id, b.title, b.description, b.url, b.domain, b.cover_url, b.favicon_url, b.note, b.favorite, b.type,
		b.position, b.created_at, b.updated_at, b.collection_id, b.deleted_at, b.remind_at, b.needs_details, b.owner_id,
		public.tag_names(b.id) as tags, b.images, b.file_path, b.file_name, b.file_size
	from public.bookmarks b;

-- As in import.sql, plus file Bookmarks: file_path, file_name and file_size, with no url; the title defaults to the file
-- name. A file has no page, so it never needs details (request_details clears the flag).
create or replace function api.save_bookmarks(items jsonb, import_mode boolean default false) returns setof public.bookmark_rows
language plpgsql as $$
declare
	item jsonb;
	i public.bookmarks;
	bid bigint;
	ids bigint[] := '{}';
begin
	import_mode := coalesce(import_mode, false);
	for item in select value from jsonb_array_elements(items) loop
		i := jsonb_populate_record(null::public.bookmarks, item);
		continue when import_mode and coalesce(i.type, 'link') <> 'file' and public.url_exists(i.url);
		insert into public.bookmarks (
			title, description, url, cover_url, favicon_url, note, favorite, type, collection_id, remind_at, needs_details,
			created_at, updated_at, file_path, file_name, file_size
		)
		values (
			coalesce(nullif(i.title, ''), i.file_name, i.url), coalesce(i.description, ''), i.url, i.cover_url, i.favicon_url,
			coalesce(i.note, ''), coalesce(i.favorite, false), coalesce(i.type, 'link'), i.collection_id, i.remind_at,
			not import_mode,
			case when import_mode then coalesce(i.created_at, now()) else now() end,
			case when import_mode then coalesce(i.updated_at, i.created_at, now()) else now() end,
			i.file_path, i.file_name, i.file_size
		)
		returning id into bid;
		if item ? 'tags' then
			perform public.set_tags(bid, item -> 'tags');
		end if;
		ids := ids || bid;
	end loop;
	return query select * from public.bookmark_rows r where r.id = any(ids) order by r.id;
end
$$;

-- Deletes the stored file of a file Bookmark deleted forever. The request goes out once the transaction commits; without
-- the Vault secrets the delete fails, so no file is left behind.
create function public.delete_file() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
	project_url text := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url');
	key text := (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key');
begin
	if project_url is null or key is null then
		raise exception 'deleting a file needs the Vault secrets project_url and service_role_key' using errcode = '55000';
	end if;
	perform net.http_delete(
		rtrim(project_url, '/') || '/storage/v1/object/files/' || old.file_path,
		headers => jsonb_build_object('apikey', key, 'Authorization', 'Bearer ' || key)
	);
	return old;
end
$$;
revoke execute on function public.delete_file from public, anon, authenticated;
create trigger delete_file after delete on public.bookmarks
	for each row when (old.file_path is not null) execute function public.delete_file();

-- A file has no url: escape it as empty, so export lists it with an empty link
create or replace function public.html_escape(s text) returns text
language sql immutable as $$
	select replace(replace(replace(replace(coalesce(s, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;')
$$;

-- As in filters.sql, but a file's missing url matches nothing instead of voiding the term's weight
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
