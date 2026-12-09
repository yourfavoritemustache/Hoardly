begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

insert into auth.users (id, email) values
	('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
	('00000000-0000-0000-0000-00000000000b', 'b@test.local');

set local role authenticated;
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000a"}';

create temp table b (url text, id bigint);
insert into b select url, id from api.save_bookmarks('[
	{"url": "https://a.test/1", "tags": ["Python", " SQL ", ""]},
	{"url": "https://a.test/2", "tags": ["python", "Web"]},
	{"url": "https://a.test/3", "tags": ["web", "WEB"]}
]');

-- Bookmarks return their Tags
select results_eq(
	$$select b.url, tags from b join api.list_bookmarks('all') using (id) order by b.url$$,
	$$values ('https://a.test/1', array['Python', 'SQL']), ('https://a.test/2', array['Python', 'Web']), ('https://a.test/3', array['Web'])$$,
	'Bookmarks return their Tags, trimmed, one per Tag ignoring case, first spelling kept'
);
select is(
	(select tags from api.get_bookmark((select id from b where url = 'https://a.test/1'))),
	array['Python', 'SQL'],
	'get_bookmark returns Tags'
);

-- list_tags
select results_eq(
	$$select name, count from api.list_tags('all')$$,
	$$values ('Python', 2::bigint), ('Web', 2::bigint), ('SQL', 1::bigint)$$,
	'list_tags sorts by count, then name'
);
select results_eq(
	$$select name from api.list_tags('all', 'name')$$,
	$$values ('Python'), ('SQL'), ('Web')$$,
	'list_tags sorts by name'
);
select throws_ok($$select api.list_tags('all', 'size')$$, '22023', null, 'list_tags refuses an unknown sort');

-- Changing Tags in the edit panel
select is(
	(select tags from api.update_bookmark((select id from b where url = 'https://a.test/1'), '{"tags": ["PYTHON", "Go"]}')),
	array['Go', 'Python'],
	'update_bookmark replaces the Tags, keeping the first spelling'
);
select is(
	(select tags from api.update_bookmark((select id from b where url = 'https://a.test/1'), '{"title": "Kept"}')),
	array['Go', 'Python'],
	'a patch without tags leaves them'
);
select is_empty($$select from api.list_tags('all') where name = 'SQL'$$, 'a Tag no Bookmark uses is gone');
select is(
	(select tags from api.update_bookmark((select id from b where url = 'https://a.test/1'), '{"tags": ["sql"]}')),
	array['sql'],
	'a Tag that came back takes its new spelling'
);

-- Trash
select api.delete_bookmarks(jsonb_build_object('ids', (select jsonb_agg(id) from b where url = 'https://a.test/1')));
select is_empty($$select from api.list_tags('all') where name = 'sql'$$, 'a Tag used only in Trash is not listed');
select results_eq(
	$$select tags from api.restore_bookmarks(jsonb_build_object('ids', (select jsonb_agg(id) from b where url = 'https://a.test/1')))$$,
	$$values (array['sql'])$$,
	'a Bookmark restored from Trash keeps its Tags'
);

-- rename_tag
select is(api.rename_tag('PYTHON', 'Py'), 'Py', 'rename_tag finds the Tag ignoring case');
select results_eq(
	$$select name, count from api.list_tags('all', 'name')$$,
	$$values ('Py', 1::bigint), ('sql', 1::bigint), ('Web', 2::bigint)$$,
	'a renamed Tag keeps its Bookmarks'
);
select is(api.rename_tag('py', 'web'), 'Web', 'renaming onto an existing Tag merges into it');
select results_eq(
	$$select name, count from api.list_tags('all', 'name')$$,
	$$values ('sql', 1::bigint), ('Web', 2::bigint)$$,
	'the merged Tag holds both Tags'' Bookmarks, once each'
);

-- delete_tags
select is(api.delete_tags(array['WEB', 'nope']), 1::bigint, 'delete_tags deletes by name ignoring case, and counts');
select results_eq(
	$$select b.url, tags from b join api.list_bookmarks('all') using (id) order by b.url$$,
	$$values ('https://a.test/1', array['sql']), ('https://a.test/2', array[]::text[]), ('https://a.test/3', array[]::text[])$$,
	'a deleted Tag leaves its Bookmarks'
);

select api.delete_bookmarks(jsonb_build_object('ids', (select jsonb_agg(id) from b where url = 'https://a.test/1')));
select api.empty_trash();
select is_empty($$select from public.tags$$, 'a Tag whose last Bookmark is deleted forever is gone');

-- Another owner sees none of it
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000b"}';
select is_empty($$select from api.list_tags('all')$$, 'another owner sees no Tags');

select * from finish();
rollback;
