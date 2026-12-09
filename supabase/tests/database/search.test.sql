begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

insert into auth.users (id, email) values
	('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
	('00000000-0000-0000-0000-00000000000b', 'b@test.local');

-- parse_search
select is(public.parse_search(''), '{"or": false, "terms": []}', 'an empty search has no terms');
select is(
	public.parse_search('foo "a b" -bar #t -#U "#x y" -"c d" match:OR'),
	'{"or": true, "terms": [
		{"text": "foo", "tag": false, "not": false, "filter": false},
		{"text": "a b", "tag": false, "not": false, "filter": false},
		{"text": "bar", "tag": false, "not": true, "filter": false},
		{"text": "t", "tag": true, "not": false, "filter": false},
		{"text": "U", "tag": true, "not": true, "filter": false},
		{"text": "x y", "tag": true, "not": false, "filter": false},
		{"text": "c d", "tag": false, "not": true, "filter": false}
	]}',
	'parse_search reads word, "phrase", -word, #tag, -#tag, "#tag name", -"phrase" and match:OR'
);
select is(public.parse_search('"olive oil'), '{"or": false, "terms": [{"text": "olive oil", "tag": false, "not": false, "filter": false}]}', 'an unclosed quote runs to the end');

set local role authenticated;
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000a"}';

create temp table c as select id from api.save_collection('{"name": "Zoo"}');
select api.save_bookmarks(jsonb_build_array(
	'{"url": "https://a.test/1", "title": "Python tips", "description": "Short guide", "tags": ["Code", "Guide"]}'::jsonb,
	'{"url": "https://a.test/2", "title": "Rust book", "description": "Learning python and rust together", "tags": ["Code"]}'::jsonb,
	'{"url": "https://food.test/pasta", "title": "Pasta", "note": "cook with olive oil", "tags": ["Food", "Long Tag"]}'::jsonb,
	jsonb_build_object('url', 'https://zoo.test/python', 'title', 'Snake facts', 'collection_id', (select id from c))
));

create function pg_temp.found(search text, space text default 'all') returns setof text
language sql as $$ select title from api.list_bookmarks(space, search) $$;

-- Each operator
select results_eq($$select pg_temp.found('python')$$, $$values ('Python tips'), ('Rust book'), ('Snake facts')$$,
	'a word matches title, description or URL; while searching, relevance sorts (title, then description, then URL)');
select results_eq($$select pg_temp.found('PYTHON')$$, $$select pg_temp.found('python')$$, 'words ignore case');
select results_eq($$select pg_temp.found('olive')$$, $$values ('Pasta')$$, 'a word matches the Note');
select results_eq($$select pg_temp.found('long')$$, $$values ('Pasta')$$, 'a word matches a Tag');
select results_eq($$select pg_temp.found('"olive oil"')$$, $$values ('Pasta')$$, 'a phrase matches');
select is_empty($$select pg_temp.found('"oil olive"')$$, 'a phrase keeps its word order');
select results_eq($$select pg_temp.found('python rust')$$, $$values ('Rust book')$$, 'all words must match');
select results_eq($$select pg_temp.found('python -rust')$$, $$values ('Python tips'), ('Snake facts')$$, '-word excludes');
select results_eq($$select pg_temp.found('#code', 'all') order by 1$$, $$values ('Python tips'), ('Rust book')$$, '#tag ignores case');
select is_empty($$select pg_temp.found('#cod')$$, '#tag matches the whole Tag');
select results_eq($$select pg_temp.found('-#code') order by 1$$, $$values ('Pasta'), ('Snake facts')$$, '-#tag excludes');
select results_eq($$select pg_temp.found('"#long tag"')$$, $$values ('Pasta')$$, '"#tag name" matches a Tag with a space');
select results_eq($$select pg_temp.found('rust pasta match:OR') order by 1$$, $$values ('Pasta'), ('Rust book')$$, 'match:OR needs any word');
select results_eq($$select pg_temp.found('python #guide pasta -snake match:OR') order by 1$$, $$values ('Pasta'), ('Python tips'), ('Rust book')$$,
	'match:OR: any word or #tag, every exclusion');

-- Combined
select results_eq($$select pg_temp.found('#code -#guide python')$$, $$values ('Rust book')$$, 'operators combine');
select results_eq($$select count(*) from pg_temp.found('match:OR')$$, $$values (4::bigint)$$, 'match:OR alone finds everything');

-- Scope and sort
select results_eq($$select pg_temp.found('python', (select id::text from c))$$, $$values ('Snake facts')$$, 'search within a Collection');
select results_eq($$select title from api.list_bookmarks('all', 'python', 'newest')$$, $$values ('Snake facts'), ('Rust book'), ('Python tips')$$,
	'a sort given still applies while searching');
select results_eq($$select count from api.list_bookmarks('all', 'python', per_page => 1)$$, $$values (3::bigint)$$, 'count is the number found');

-- Filters and bulk selection share the search
select results_eq($$select name, count from api.list_tags('all', 'count', '#code')$$, $$values ('Code', 2::bigint), ('Guide', 1::bigint)$$,
	'list_tags counts the Tags of the Bookmarks found');
select is(api.delete_bookmarks('{"space": "all", "search": "pasta"}'), 1::bigint, 'select all takes the search');

-- Another owner finds nothing of a's
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000b"}';
select is_empty($$select pg_temp.found('python')$$, 'search sees only the owner''s Bookmarks');

select * from finish();
rollback;
