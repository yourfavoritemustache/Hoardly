begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, email) values
	('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
	('00000000-0000-0000-0000-00000000000b', 'b@test.local');

select is(
	public.parse_search('❤️ -note:true type:video created:2026-11 "type:video" note:false'),
	'{"or": false, "terms": [
		{"text": "❤️", "tag": false, "not": false, "filter": true},
		{"text": "note:true", "tag": false, "not": true, "filter": true},
		{"text": "type:video", "tag": false, "not": false, "filter": true},
		{"text": "created:2026-11", "tag": false, "not": false, "filter": true},
		{"text": "type:video", "tag": false, "not": false, "filter": false},
		{"text": "note:false", "tag": false, "not": false, "filter": false}
	]}',
	'parse_search reads unquoted filters, negated too; a quoted one or an unknown value is a phrase or word'
);

set local role authenticated;
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000a"}';

create temp table c as select id from api.save_collection('{"name": "Zoo"}');
select api.save_bookmarks(jsonb_build_array(
	'{"url": "https://a.test/1", "title": "Fav python", "favorite": true, "tags": ["Code"]}'::jsonb,
	'{"url": "https://a.test/2", "title": "Noted", "note": "remember", "remind_at": "2027-01-01T00:00:00Z"}'::jsonb,
	'{"url": "https://a.test/3", "title": "Video python", "type": "video", "favorite": true}'::jsonb,
	'{"url": "https://a.test/1#copy", "title": "Copy"}'::jsonb,
	jsonb_build_object('url', 'https://zoo.test', 'title', 'Zoo fav', 'favorite', true, 'collection_id', (select id from c))
));
update public.bookmarks set created_at = '2026-11-15T12:00:00Z' where title in ('Noted', 'Zoo fav');

create function pg_temp.found(search text, space text default 'all') returns setof text
language sql as $$ select title from api.list_bookmarks(space, search, 'oldest') $$;

-- Each filter narrows the list
select results_eq($$select pg_temp.found('❤️')$$, $$values ('Zoo fav'), ('Fav python'), ('Video python')$$, '❤️ keeps Favorites');
select results_eq($$select pg_temp.found('notag:true')$$, $$values ('Noted'), ('Zoo fav'), ('Video python'), ('Copy')$$,
	'notag:true keeps Bookmarks without Tags');
select results_eq($$select pg_temp.found('note:true')$$, $$values ('Noted')$$, 'note:true keeps Bookmarks with a Note');
select results_eq($$select pg_temp.found('reminder:true')$$, $$values ('Noted')$$, 'reminder:true keeps Bookmarks with a Reminder');
select results_eq($$select pg_temp.found('duplicate:true')$$, $$values ('Copy')$$, 'duplicate:true keeps Duplicates');
select results_eq($$select pg_temp.found('type:video')$$, $$values ('Video python')$$, 'type: keeps one content type');
select results_eq($$select pg_temp.found('created:2026-11') order by 1$$, $$values ('Noted'), ('Zoo fav')$$, 'created: keeps one month');

-- Filters combine with search, each other and the space
select results_eq($$select pg_temp.found('python ❤️ -type:video')$$, $$values ('Fav python')$$, 'filters combine with words and negate');
select results_eq($$select pg_temp.found('python noted ❤️ match:OR')$$, $$values ('Fav python'), ('Video python')$$,
	'under match:OR a filter still narrows');
select results_eq($$select pg_temp.found('❤️', (select id::text from c))$$, $$values ('Zoo fav')$$, 'a filter applies within a Collection');

-- Counts follow the space and the search
select is(
	api.bookmark_filters('all'),
	jsonb_build_object('favorites', 3, 'notag', 4, 'note', 1, 'reminder', 1, 'duplicates', 1,
		'accessed', '{"never": 5, "day": 0, "week": 0, "month_ago": 0}'::jsonb,
		'types', '[{"type": "link", "count": 4}, {"type": "video", "count": 1}]'::jsonb,
		'months', jsonb_build_array(jsonb_build_object('month', to_char(now(), 'YYYY-MM'), 'count', 3), '{"month": "2026-11", "count": 2}'::jsonb)),
	'bookmark_filters counts each filter over the space'
);
select is(
	api.bookmark_filters('all', 'python'),
	jsonb_build_object('favorites', 2, 'notag', 1, 'note', 0, 'reminder', 0, 'duplicates', 0,
		'accessed', '{"never": 2, "day": 0, "week": 0, "month_ago": 0}'::jsonb,
		'types', '[{"type": "link", "count": 1}, {"type": "video", "count": 1}]'::jsonb,
		'months', jsonb_build_array(jsonb_build_object('month', to_char(now(), 'YYYY-MM'), 'count', 2))),
	'bookmark_filters counts only the Bookmarks found'
);

-- Another owner counts nothing of a's
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000b"}';
select is(api.bookmark_filters('all') ->> 'favorites', '0', 'bookmark_filters sees only the owner''s Bookmarks');

select * from finish();
rollback;
