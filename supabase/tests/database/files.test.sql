begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

-- The bucket
select results_eq(
	$$select public, file_size_limit from storage.buckets where id = 'files'$$,
	$$values (false, 52428800::bigint)$$,
	'the files bucket is private and takes up to 50 MB a file'
);
select ok(
	(select 'application/pdf' = any(allowed_mime_types) and 'text/markdown' = any(allowed_mime_types)
		and not 'text/html' = any(allowed_mime_types) from storage.buckets where id = 'files'),
	'the files bucket takes Raindrop''s file types only'
);

insert into auth.users (id, email) values
	('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
	('00000000-0000-0000-0000-00000000000b', 'b@test.local');

set local role authenticated;
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000a"}';

-- Saving
create temp table saved as select * from api.save_bookmarks(jsonb_build_array(
	jsonb_build_object('type', 'file', 'file_path', '00000000-0000-0000-0000-00000000000a/one',
		'file_name', 'Report.pdf', 'file_size', 3),
	jsonb_build_object('type', 'file', 'file_path', '00000000-0000-0000-0000-00000000000a/two',
		'file_name', 'Report.pdf', 'file_size', 3),
	jsonb_build_object('url', 'https://a.test/1', 'title', 'Link')
));
select results_eq(
	$$select title, url, domain, type, needs_details, file_name, file_size from saved where file_path like '%/one'$$,
	$$values ('Report.pdf', null::text, null::text, 'file', false, 'Report.pdf', 3::bigint)$$,
	'a file Bookmark has no url, is titled by its file name and needs no page details'
);
select results_eq(
	$$select count(*) from api.list_bookmarks('all')$$, $$values (3::bigint)$$, 'files are listed like any Bookmark'
);
select is_empty($$select * from api.list_bookmarks('duplicates')$$, 'files are never Duplicates');
select results_eq(
	$$select count(*) from api.list_bookmarks('all', 'report')$$, $$values (2::bigint)$$, 'a search finds files by name'
);
select ok(
	api.export_bookmarks('{"space": "all"}', 'html') like '%<A HREF="" ADD_DATE=%>Report.pdf</A>%',
	'export lists a file with an empty link'
);

-- File rules
select throws_ok(
	$$select api.save_bookmarks('[{"type": "file", "file_path": "00000000-0000-0000-0000-00000000000b/x",
		"file_name": "a.pdf", "file_size": 1}]')$$,
	'23514', null, 'a file path in another owner''s folder is refused'
);
select throws_ok(
	$$select api.save_bookmarks('[{"type": "file", "file_path": "00000000-0000-0000-0000-00000000000a/../b",
		"file_name": "a.pdf", "file_size": 1}]')$$,
	'23514', null, 'a file path is a plain name in the owner''s folder'
);
select throws_ok(
	$$select api.save_bookmarks('[{"type": "file", "url": "https://a.test/f", "file_size": 1, "file_name": "a.pdf",
		"file_path": "00000000-0000-0000-0000-00000000000a/three"}]')$$,
	'23514', null, 'an uploaded file has no url'
);
select throws_ok(
	$$select api.save_bookmarks('[{"type": "link", "file_size": 1, "file_name": "a.pdf",
		"file_path": "00000000-0000-0000-0000-00000000000a/three"}]')$$,
	'23514', null, 'an uploaded file is of type file'
);
select throws_ok(
	$$select api.save_bookmarks('[{"type": "file", "file_path": "00000000-0000-0000-0000-00000000000a/one",
		"file_name": "a.pdf", "file_size": 1}]')$$,
	'23505', null, 'two Bookmarks never share a stored file'
);
select throws_ok(
	format('select api.update_bookmark(%s, %L)', (select id from saved where file_path like '%/one'), '{"url": "https://a.test/x"}'),
	'23514', null, 'a file Bookmark cannot take a url'
);

-- Deleting forever deletes the stored file
create function pg_temp.id(path text) returns jsonb
language sql as $$ select jsonb_build_object('ids', jsonb_build_array(id)) from saved where file_path like '%/' || path $$;
select api.delete_bookmarks(pg_temp.id('one'));
select throws_ok(
	$$select api.delete_bookmarks(pg_temp.id('one'))$$,
	'55000', null, 'without the Vault secrets a file is not deleted forever, so no stored file is left behind'
);
select isnt_empty($$select * from api.list_bookmarks('trash')$$, 'the file stays in Trash');

reset role;
select vault.create_secret('http://storage.test/', 'project_url');
select vault.create_secret('sb_secret_test', 'secret_key');
create function pg_temp.deletes() returns table (url text, key text, bearer boolean)
language sql as $$
	select q.url, q.headers ->> 'apikey', q.headers ? 'Authorization'
	from net.http_request_queue q where q.method = 'DELETE' order by q.id
$$;
set local role authenticated;

select api.delete_bookmarks(pg_temp.id('one'));
select api.delete_bookmarks(pg_temp.id('two'));
select api.delete_bookmarks(jsonb_build_object('ids', (select jsonb_agg(id) from saved where url is not null)));
select api.empty_trash();
reset role;
select results_eq(
	$$select * from pg_temp.deletes()$$,
	$$values
		('http://storage.test/storage/v1/object/files/00000000-0000-0000-0000-00000000000a/one', 'sb_secret_test', false),
		('http://storage.test/storage/v1/object/files/00000000-0000-0000-0000-00000000000a/two', 'sb_secret_test', false)$$,
	'delete forever and empty Trash ask Storage to delete each file, and only files, with the secret key as apikey'
);
select is_empty($$select * from public.bookmarks$$, 'the Bookmarks are gone');

-- Another owner's bucket folder stays theirs: covered end to end in adapter.supabase.test.js
select ok(
	(select count(*) = 3 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'files_%'),
	'stored files have the owner rule'
);

select * from finish();
rollback;
