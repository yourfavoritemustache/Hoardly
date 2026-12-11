begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email) values
	('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
	('00000000-0000-0000-0000-00000000000b', 'b@test.local');

set local role authenticated;
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000a"}';

create temp table b (url text, id bigint);
insert into b select url, id from api.save_bookmarks('[
	{"url": "https://a.test/1", "tags": ["Old"]},
	{"url": "https://a.test/3", "tags": ["Kept"]},
	{"url": "https://a.test/2", "tags": ["Trashed"]}
]');

select results_eq(
	$$select name from api.recent_tags()$$,
	$$values ('Trashed'), ('Kept'), ('Old')$$,
	'recent_tags lists the Tags most recently added first'
);

select api.update_bookmark((select id from b where url = 'https://a.test/1'), '{"tags": ["Old", "New"]}');
select api.add_tags(jsonb_build_object('ids', (select jsonb_agg(id) from b where url = 'https://a.test/2')), array['old']);
select results_eq(
	$$select name from api.recent_tags()$$,
	$$values ('Old'), ('New'), ('Trashed'), ('Kept')$$,
	'a Tag just added to a Bookmark comes first'
);
select results_eq($$select name from api.recent_tags(2)$$, $$values ('Old'), ('New')$$, 'recent_tags takes a cap');

select api.update_bookmark((select id from b where url = 'https://a.test/1'), '{"tags": ["Old"]}');
select is_empty($$select from api.recent_tags() where name = 'New'$$, 'a deleted Tag is not recent');

update public.bookmarks set deleted_at = now() where id = (select id from b where url = 'https://a.test/2');
select results_eq(
	$$select name from api.recent_tags()$$,
	$$values ('Kept'), ('Old')$$,
	'Tags removed by the Trash rule are not recent, nor links from Bookmarks in Trash'
);

set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000b"}';
select is_empty($$select from api.recent_tags()$$, 'another owner sees no recent Tags');

select * from finish();
rollback;
