begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

select results_eq(
	$$select public from storage.buckets where id = 'backups'$$, $$values (false)$$, 'the backups bucket is private'
);

insert into auth.users (id, email) values
	('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
	('00000000-0000-0000-0000-00000000000b', 'b@test.local'),
	('00000000-0000-0000-0000-00000000000c', 'c@test.local');

set local role authenticated;
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000a"}';
select api.save_bookmarks('[{"url": "https://a.test/1", "title": "Mine", "tags": ["web"], "note": "n"}]');

select is(api.get_backups(), '{"frequency": "weekly", "items": []}', 'weekly by default, no backups yet');
select is(api.set_backup_frequency('daily') ->> 'frequency', 'daily', 'the frequency changes');
select throws_ok($$select api.set_backup_frequency('hourly')$$, '23514', null, 'an unknown frequency is refused');

select is(api.backup_now() #>> '{items,0,status}', 'running', 'Back up now queues a running backup');
select throws_ok($$select api.backup_now()$$, '55000', 'a backup is already running',
	'Back up now is refused while one is running');

-- Without the Vault secrets the backup fails, with its reason
reset role;
select public.run_backups();
set local role authenticated;
select results_eq(
	$$select status, error from public.backups$$,
	$$values ('failed', 'backups need the Vault secrets project_url and secret_key')$$,
	'a failed backup is recorded with its reason'
);
select is(api.get_backups() #>> '{items,0,error}', 'backups need the Vault secrets project_url and secret_key',
	'the page shows the reason');

-- Storage stands in: each request is recorded
reset role;
create temp table calls (method text, path text, content text, content_type text);
grant select on calls to authenticated;
create or replace function public.backup_storage(method text, path text, content text default null, content_type text default null)
returns void language sql as $$ insert into calls values (method, path, content, content_type) $$;

set local role authenticated;
select api.backup_now();
reset role;
select public.run_backups();
set local role authenticated;
select results_eq(
	$$select status, size is not null and size > 0, error from public.backups$$,
	$$values ('done', true, null::text)$$,
	'a backup made: done with its size, the earlier failure gone'
);
select is(
	(select content from calls where path like '%.html'), api.export_bookmarks('{"space": "all"}', 'html'),
	'the HTML file is the whole library''s export'
);
select is(
	(select content from calls where path like '%.csv'), api.export_bookmarks('{"space": "all"}', 'csv'),
	'the CSV file is the whole library''s export'
);
select results_eq(
	$$select method, path, content_type from calls order by path desc$$,
	$$select 'POST', '00000000-0000-0000-0000-00000000000a/' || id || e.ext, e.type from public.backups,
		(values ('.html', 'text/html; charset=utf-8'), ('.csv', 'text/csv; charset=utf-8')) e (ext, type)
		order by 2 desc$$,
	'both files go to the owner''s folder, named by the backup'
);
select is(api.get_backups() #>> '{items,0,path}', '00000000-0000-0000-0000-00000000000a/' || (select id from public.backups),
	'the page gets the files'' address');

-- Retention: three more; the oldest goes, from Storage too
create temp table first as select id from public.backups;
reset role;
truncate calls;
set local role authenticated;
select api.backup_now();
reset role;
select public.run_backups();
set local role authenticated;
select api.backup_now();
reset role;
select public.run_backups();
set local role authenticated;
select api.backup_now();
reset role;
select public.run_backups();
set local role authenticated;
select is((select count(*) from public.backups), 3::bigint, 'only the last 3 backups are kept');
select is_empty($$select from public.backups where id = (select id from first)$$, 'the oldest is the one deleted');
select results_eq(
	$$select method, path from calls where method = 'DELETE' order by path$$,
	$$select 'DELETE', '00000000-0000-0000-0000-00000000000a/' || id || ext from first, (values ('.csv'), ('.html')) e (ext)
		order by 2$$,
	'its files are deleted from Storage'
);

-- Owner only
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000b"}';
select is(api.get_backups() -> 'items', '[]', 'another owner sees none of them');
select api.set_backup_frequency('off');

-- Due check: a backed up today (daily) and b turned backups off; c, weekly by default, never backed up
reset role;
select public.start_backups();
select results_eq(
	$$select u.email::text, count(*) from public.backups b join auth.users u on u.id = b.owner_id group by u.email order by 1$$,
	$$values ('a@test.local', 3::bigint), ('c@test.local', 1::bigint)$$,
	'start_backups backs up only owners whose backup is due'
);
-- A daily backup made yesterday's night is due tonight
update public.backups set created_at = now() - interval '1 day' + interval '5 minutes';
select public.start_backups();
select is(
	(select count(*) from public.backups b join auth.users u on u.id = b.owner_id where u.email = 'a@test.local'
		and b.created_at = now()),
	1::bigint, 'a daily backup is due a day after the last one'
);
select is(
	(select count(*) from public.backups b join auth.users u on u.id = b.owner_id where u.email = 'c@test.local'),
	1::bigint, 'a weekly backup is not due a day later'
);

-- Off stops new ones and keeps those made
set local role authenticated;
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000a"}';
select is(jsonb_array_length(api.set_backup_frequency('off') -> 'items'), 3, 'turning backups off keeps them');

select * from finish();
rollback;
