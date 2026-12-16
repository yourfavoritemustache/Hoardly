-- Automatic backups. Each night at midnight CET (23:00 UTC; pg_cron runs in UTC) start_backups backs up every owner
-- whose backup is due: the whole library as export_bookmarks gives it, HTML and CSV, stored in the private bucket
-- `backups` at <owner id>/<backup id>.html and .csv. "Back up now" (backup_now) queues one that run_backups, every
-- minute, makes. Only the last 3 are kept. The Storage calls need the Vault secrets project_url and secret_key.
create extension if not exists http with schema extensions;

-- off | daily | weekly | monthly
alter table public.settings add column backup_frequency text not null default 'weekly'
	check (backup_frequency in ('off', 'daily', 'weekly', 'monthly'));

-- running until made; then done with its size (both files, in bytes) or failed with the reason
create table public.backups (
	id bigint generated always as identity primary key,
	created_at timestamptz not null default now(),
	status text not null default 'running' check (status in ('running', 'done', 'failed')),
	size bigint,
	error text
);
select public.add_owner_rule('public.backups');
-- One running backup per owner
create unique index backups_running on public.backups (owner_id) where status = 'running';

insert into storage.buckets (id, name, public) values ('backups', 'backups', false);
-- The owner reads (and signs links to) their own folder only; the database writes and deletes with the secret key
create policy backups_read on storage.objects for select to authenticated using (
	bucket_id = 'backups' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.signed_in_fully())
);

-- One Storage API request on the bucket backups, waited for; raises unless it succeeds. A delete of a file already gone
-- succeeds. Tests replace this function.
create function public.backup_storage(method text, path text, content text default null, content_type text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
	project_url text := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url');
	key text := (select decrypted_secret from vault.decrypted_secrets where name = 'secret_key');
	answer extensions.http_response;
begin
	if project_url is null or key is null then
		raise exception 'backups need the Vault secrets project_url and secret_key' using errcode = '55000';
	end if;
	perform set_config('http.timeout_msec', '60000', true);
	answer := extensions.http(row(
		method, rtrim(project_url, '/') || '/storage/v1/object/backups/' || path,
		array[extensions.http_header('apikey', key), extensions.http_header('x-upsert', 'true')],
		content_type, content
	)::extensions.http_request);
	if answer.status not between 200 and 299 and not (method = 'DELETE' and answer.content like '%not_found%') then
		raise exception 'Storage answered % to % %: %', answer.status, method, path, left(answer.content, 200);
	end if;
end
$$;

-- Makes every running backup: exports the owner's library as the owner (their rows, as their own export would), uploads
-- both files, then keeps the owner's last 3 backups and their latest failure only if it is newer. A failure is
-- recorded with its reason; the next night tries again.
create function public.run_backups() returns void
language plpgsql as $$
declare
	b public.backups;
	old_id bigint;
	claims text := current_setting('request.jwt.claims', true);
	caller text := current_user;
	html text;
	csv text;
begin
	for b in select * from public.backups where status = 'running' order by id for update skip locked loop
		begin
			perform set_config('request.jwt.claims',
				json_build_object('sub', b.owner_id, 'role', 'authenticated', 'aal', 'aal2')::text, true);
			set local role authenticated;
			html := api.export_bookmarks('{"space": "all"}', 'html');
			csv := api.export_bookmarks('{"space": "all"}', 'csv');
			execute format('set local role %I', caller);
			perform public.backup_storage('POST', b.owner_id || '/' || b.id || '.html', html, 'text/html; charset=utf-8');
			perform public.backup_storage('POST', b.owner_id || '/' || b.id || '.csv', csv, 'text/csv; charset=utf-8');
			update public.backups set status = 'done', size = octet_length(html) + octet_length(csv) where id = b.id;
			delete from public.backups where owner_id = b.owner_id and status = 'failed';
		exception when others then
			update public.backups set status = 'failed', error = sqlerrm where id = b.id;
			-- A failed backup keeps no files: the HTML may be up when the CSV fails
			begin
				perform public.backup_storage('DELETE', b.owner_id || '/' || b.id || '.html');
				perform public.backup_storage('DELETE', b.owner_id || '/' || b.id || '.csv');
			exception when others then
				null;
			end;
			delete from public.backups where owner_id = b.owner_id and status = 'failed' and id <> b.id;
		end;
		for old_id in
			select id from public.backups where owner_id = b.owner_id and status = 'done'
			order by created_at desc, id desc offset 3
		loop
			begin
				perform public.backup_storage('DELETE', b.owner_id || '/' || old_id || '.html');
				perform public.backup_storage('DELETE', b.owner_id || '/' || old_id || '.csv');
				delete from public.backups where id = old_id;
			exception when others then
				-- Kept, with its files: the owner's next backup tries the delete again
				null;
			end;
		end loop;
	end loop;
	perform set_config('request.jwt.claims', coalesce(claims, ''), true);
end
$$;

-- Queues a backup for every owner whose frequency is on and whose last one made is older than it (an hour's slack, so
-- yesterday's nightly run counts as a day ago), then makes them. Owners who never opened their settings: weekly.
create function public.start_backups() returns void
language plpgsql as $$
begin
	insert into public.backups (owner_id)
	select u.id from auth.users u left join public.settings s on s.owner_id = u.id
	where coalesce(s.backup_frequency, 'weekly') <> 'off'
		and not exists (
			select from public.backups b where b.owner_id = u.id and (b.status = 'running' or b.status = 'done'
				and b.created_at > now() + interval '1 hour' - case coalesce(s.backup_frequency, 'weekly')
					when 'daily' then interval '1 day' when 'weekly' then interval '7 days' else interval '1 month' end)
		);
	perform public.run_backups();
end
$$;
revoke execute on function public.backup_storage, public.run_backups, public.start_backups
	from public, anon, authenticated;
select cron.schedule('start-backups', '0 23 * * *', 'select public.start_backups()');
select cron.schedule('run-backups', '* * * * *', 'select public.run_backups()');

-- The Backups page: { frequency, items: [{ id, created_at, status, size, error, path }] }, newest first. path is the
-- files' address in the bucket without the extension: add .html or .csv.
create function api.get_backups() returns jsonb
language sql stable as $$
	select jsonb_build_object(
		'frequency', coalesce((select backup_frequency from public.settings), 'weekly'),
		'items', coalesce((
			select jsonb_agg(jsonb_build_object(
				'id', b.id, 'created_at', b.created_at, 'status', b.status, 'size', b.size, 'error', b.error,
				'path', b.owner_id || '/' || b.id
			) order by b.created_at desc, b.id desc)
			from public.backups b
		), '[]')
	)
$$;

-- off stops new backups and keeps those made. Returns get_backups.
create function api.set_backup_frequency(frequency text) returns jsonb
language plpgsql as $$
begin
	perform api.get_settings();
	update public.settings set backup_frequency = frequency where owner_id = (select auth.uid());
	return api.get_backups();
end
$$;

-- Queues a backup, made within a minute; refused while one is running. Returns get_backups.
create function api.backup_now() returns jsonb
language plpgsql as $$
begin
	if exists (select from public.backups where status = 'running') then
		raise exception 'a backup is already running' using errcode = '55000';
	end if;
	begin
		insert into public.backups default values;
	exception when unique_violation then
		raise exception 'a backup is already running' using errcode = '55000';
	end;
	return api.get_backups();
end
$$;
