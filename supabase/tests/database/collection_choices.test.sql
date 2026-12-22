begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

insert into auth.users (id, email) values
	('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
	('00000000-0000-0000-0000-00000000000b', 'b@test.local');

set local role authenticated;
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000b"}';
select api.save_collection('{"name": "B only"}');

set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000a"}';
select api.get_settings();
insert into public.groups (name, position) values ('Work', 1), ('Empty', 2);

create temp table c (name text, id bigint);
insert into c select name, id from api.save_collection('{"name": "Design", "icon": "🎨"}');
insert into c select name, id from api.save_collection('{"name": "Home", "icon": "flat-color-icons:home"}');
insert into c select name, id from api.save_collection(jsonb_build_object('name', 'Clients', 'group_id', (select id from public.groups where name = 'Work')));
insert into c select name, id from api.save_collection(jsonb_build_object('name', 'Logos', 'icon', '📁', 'parent_id', (select id from c where name = 'Design')));
insert into c select name, id from api.save_collection(jsonb_build_object('name', 'Old', 'parent_id', (select id from c where name = 'Logos')));
insert into c select name, id from api.save_collection(jsonb_build_object('name', 'Fonts', 'parent_id', (select id from c where name = 'Design'), 'position', 0));

select results_eq(
	$$select label from api.collection_choices()$$,
	$$values
		('My Collections › 🎨 Design'),
		('My Collections › 🎨 Design › Fonts'),
		('My Collections › 🎨 Design › 📁 Logos'),
		('My Collections › 🎨 Design › 📁 Logos › Old'),
		('My Collections › Home'),
		('Work › Clients')$$,
	'every Collection, in sidebar order, under its Group and parents, with its icon if an emoji'
);
select results_eq(
	$$select id from api.collection_choices() where label = 'Work › Clients'$$,
	$$select id from c where name = 'Clients'$$,
	'each label carries its Collection''s id'
);
select is_empty(
	$$select from api.collection_choices() where label like '%B only%'$$,
	'another owner''s Collections are not listed'
);

select * from finish();
rollback;
