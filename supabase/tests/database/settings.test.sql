begin;
create extension if not exists pgtap with schema extensions;
select plan(28);

insert into auth.users (id, email) values
	('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
	('00000000-0000-0000-0000-00000000000b', 'b@test.local');

set local role authenticated;
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000a"}';

-- Settings
select results_eq(
	$$select view, sort, last_collection, collection_id, theme, buttons, spaces, reminder_email, tags_sort, search_by_relevance
	from api.get_settings()$$,
	$$values ('list', 'newest', true, null::bigint, null::text, '{preview,edit,remove}'::text[], '{}'::jsonb, true, 'name', true)$$,
	'get_settings makes the settings with their defaults'
);
select is((select count(*) from public.settings), 1::bigint, 'once');

create temp table c as select id from api.save_collection('{"name": "Work"}');
select results_eq(
	format(
		'select view, sort, last_collection, collection_id, theme, buttons, reminder_email, tags_sort, search_by_relevance
		from api.update_settings(%L)',
		jsonb_build_object(
			'view', 'grid', 'sort', 'manual', 'last_collection', false, 'collection_id', (select id from c),
			'theme', 'night', 'buttons', '{edit,important}'::text[], 'reminder_email', false,
			'tags_sort', 'count', 'search_by_relevance', false
		)
	),
	$$select 'grid', 'manual', false, id, 'night', '{edit,important}'::text[], false, 'count', false from c$$,
	'update_settings changes view, sort, default Collection, theme, buttons, Reminder emails, Tags sort and relevance'
);
select results_eq(
	$$select view, theme, reminder_email, tags_sort, search_by_relevance from api.update_settings('{"sort": "name"}')$$,
	$$values ('grid', 'night', false, 'count', false)$$,
	'and keeps the settings it is not given'
);
select is(
	(select view_settings from api.save_collection('{"name": "Fresh"}')),
	'{"view": "grid"}',
	'a new Collection takes the default view'
);

select api.update_settings('{"spaces": {"trash": {"view": "grid", "sort": "oldest"}, "all": {"hide": ["list_tags"]}}}');
select is(
	(select spaces from api.update_settings('{"spaces": {"trash": {"view": "moodboard"}}}')),
	'{"trash": {"view": "moodboard", "sort": "oldest"}, "all": {"hide": ["list_tags"]}}',
	'each space is merged into the stored one'
);

select throws_ok($$select api.update_settings('{"view": "table"}')$$, '23514', null, 'an unknown view is refused');
select throws_ok($$select api.update_settings('{"sort": "random"}')$$, '23514', null, 'an unknown sort is refused');
select throws_ok($$select api.update_settings('{"theme": "sunset"}')$$, '23514', null, 'an unknown theme is refused');
select throws_ok($$select api.update_settings('{"buttons": ["launch"]}')$$, '23514', null, 'an unknown button is refused');
select throws_ok($$select api.update_settings('{"tags_sort": "random"}')$$, '23514', null, 'an unknown Tags sort is refused');
select throws_ok($$select api.update_settings('{"spaces": {"favorites": {}}}')$$, '23514', null, 'an unknown space is refused');
select throws_ok($$select api.update_settings('{"spaces": {"trash": {"sort": "random"}}}')$$, '23514', null, 'a space refuses an unknown sort');

select api.delete_collections(array(select id from c));
select is((select collection_id from api.get_settings()), null, 'deleting the default Collection makes Unsorted the default');

-- A Collection's own view, sort and show-field toggles
truncate c;
insert into c select id from api.save_collection('{"name": "Reading", "view_settings": {"view": "headlines"}}');
select is(
	(select view_settings from api.update_collection((select id from c), '{"view_settings": {"sort": "domain", "hide": ["grid_excerpt"]}}')),
	'{"view": "headlines", "sort": "domain", "hide": ["grid_excerpt"]}',
	'a Collection keeps its view, sort and hidden fields'
);
select throws_ok(
	format('select api.update_collection(%s, %L)', (select id from c), '{"view_settings": {"sort": "random"}}'),
	'23514', null, 'a Collection refuses an unknown sort'
);

-- Sorts
select api.save_bookmarks(jsonb_build_array(
	jsonb_build_object('url', 'https://b.test/1', 'title', 'banana', 'collection_id', (select id from c)),
	jsonb_build_object('url', 'https://c.test/2', 'title', 'Apple', 'collection_id', (select id from c)),
	jsonb_build_object('url', 'https://a.test/3', 'title', 'cherry', 'collection_id', (select id from c))
));
-- One transaction, so the same created_at: ties go to the highest id
create temp table s as select (select id::text from c) as id;
select results_eq($$select title from api.list_bookmarks((select id from s), sort => 'newest')$$, $$values ('cherry'), ('Apple'), ('banana')$$, 'newest');
select results_eq($$select title from api.list_bookmarks((select id from s), sort => 'oldest')$$, $$values ('banana'), ('Apple'), ('cherry')$$, 'oldest');
select results_eq($$select title from api.list_bookmarks((select id from s), sort => 'name')$$, $$values ('Apple'), ('banana'), ('cherry')$$, 'name, ignoring case');
select results_eq($$select title from api.list_bookmarks((select id from s), sort => 'domain')$$, $$values ('cherry'), ('banana'), ('Apple')$$, 'domain');
select results_eq($$select title from api.list_bookmarks((select id from s), sort => 'manual')$$, $$values ('cherry'), ('Apple'), ('banana')$$, 'manual starts newest first');

select api.reorder_bookmark((select id from public.bookmarks where title = 'cherry'), 2);
select api.save_bookmarks('[{"url": "https://d.test/4", "title": "date"}]');
select api.reorder_bookmark((select id from public.bookmarks where title = 'date'), 0);
select results_eq(
	$$select title, position from api.list_bookmarks((select id from s), sort => 'manual')$$,
	$$values ('Apple', 0::float8), ('banana', 1::float8), ('cherry', 2::float8)$$,
	'reorder_bookmark moves a Bookmark among its Collection''s only'
);
select api.save_bookmarks(jsonb_build_array(jsonb_build_object('url', 'https://e.test/5', 'title', 'elder', 'collection_id', (select id from c))));
select results_eq(
	$$select title from api.list_bookmarks((select id from s), sort => 'manual')$$,
	$$values ('elder'), ('Apple'), ('banana'), ('cherry')$$,
	'a new Bookmark comes first'
);

select api.delete_bookmarks(jsonb_build_object('ids', (select jsonb_agg(id) from public.bookmarks where title in ('Apple', 'cherry'))));
-- One transaction, so the same deleted_at: cherry is moved to a minute later
update public.bookmarks set deleted_at = deleted_at + interval '1 minute' where title = 'cherry';
select results_eq($$select title from api.list_bookmarks('trash', sort => 'deleted')$$, $$values ('cherry'), ('Apple')$$, 'deleted: most recently deleted first');
select lives_ok($$select api.update_settings('{"spaces": {"trash": {"sort": "deleted"}}}')$$, 'Trash can sort by deletion');
select throws_ok($$select api.update_settings('{"spaces": {"all": {"sort": "deleted"}}}')$$, '23514', null, 'other spaces cannot');

-- Another owner
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000b"}';
select results_eq($$select view, theme from api.get_settings()$$, $$values ('list', null::text)$$, 'another owner has their own settings');
select throws_ok(
	format('select api.update_settings(%L)', jsonb_build_object('collection_id', (select id from c))),
	'23503', null, 'and cannot default to another owner''s Collection'
);

select * from finish();
rollback;
