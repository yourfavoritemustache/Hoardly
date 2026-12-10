begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email) values
	('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
	('00000000-0000-0000-0000-00000000000b', 'b@test.local');

set local role authenticated;

-- b's Bookmark, which a's export must not hold
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000b"}';
select api.save_bookmarks('[{"url": "https://b.test/1", "title": "Theirs"}]');

set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000a"}';
create temp table cols as select name, id from api.save_collection('{"name": "Parent"}');
insert into cols select name, id from api.save_collection(jsonb_build_object('name', 'Child', 'parent_id', (select id from cols where name = 'Parent')));
insert into cols select name, id from api.save_collection('{"name": "Other"}');
-- Import mode keeps the dates, so the output is fixed
select api.save_bookmarks(jsonb_build_array(
	jsonb_build_object('url', 'https://a.test/1?x=1&y=2', 'title', 'A & "B"', 'description', 'desc', 'note', E'line1\n<b>',
		'tags', '["web", "js"]'::jsonb, 'cover_url', 'https://a.test/c.png', 'favorite', true,
		'collection_id', (select id from cols where name = 'Child'), 'created_at', '2026-01-01T00:00:00Z'),
	-- An uploaded file, listed like any Bookmark
	jsonb_build_object('url', 'https://a.test/2', 'title', 'Loose', 'type', 'file', 'created_at', '2026-01-02T00:00:00Z'),
	jsonb_build_object('url', 'https://a.test/3', 'title', 'Other one',
		'collection_id', (select id from cols where name = 'Other'), 'created_at', '2026-01-03T00:00:00Z'),
	jsonb_build_object('url', 'https://a.test/4', 'title', 'Gone',
		'collection_id', (select id from cols where name = 'Other'), 'created_at', '2026-01-04T00:00:00Z')
), true);
create temp table ids as select title, id from public.bookmarks;
select api.delete_bookmarks(jsonb_build_object('ids', (select jsonb_agg(id) from ids where title = 'Gone')));

select is(
	api.export_bookmarks('{"space": "all"}', 'html'),
	$$<!DOCTYPE NETSCAPE-Bookmark-file-1>
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>Hoardly Bookmarks</TITLE>
<H1>Hoardly Bookmarks</H1>
<DL><p>
    <DT><H3>Parent</H3>
    <DL><p>
        <DT><H3>Child</H3>
        <DL><p>
            <DT><A HREF="https://a.test/1?x=1&amp;y=2" ADD_DATE="1767225600" LAST_MODIFIED="1767225600" TAGS="js,web" DATA-COVER="https://a.test/c.png" DATA-IMPORTANT="true">A &amp; &quot;B&quot;</A>
            <DD>line1
&lt;b&gt;
        </DL><p>
    </DL><p>
    <DT><H3>Other</H3>
    <DL><p>
        <DT><A HREF="https://a.test/3" ADD_DATE="1767398400" LAST_MODIFIED="1767398400">Other one</A>
    </DL><p>
    <DT><A HREF="https://a.test/2" ADD_DATE="1767312000" LAST_MODIFIED="1767312000">Loose</A>
</DL><p>
$$,
	'the library as HTML: the Collection tree, then Unsorted; no Trash, nothing of another owner'
);

select is(
	api.export_bookmarks('{"space": "all"}', 'csv'),
	format($$id,title,note,excerpt,url,folder,tags,created,cover,favorite
%s,"A & ""B""","line1
<b>","desc","https://a.test/1?x=1&y=2","Parent / Child","js, web",2026-01-01T00:00:00.000Z,"https://a.test/c.png",true
%s,"Loose","","","https://a.test/2","","",2026-01-02T00:00:00.000Z,"",false
%s,"Other one","","","https://a.test/3","Other","",2026-01-03T00:00:00.000Z,"",false
$$, (select id from ids where title = 'A & "B"'), (select id from ids where title = 'Loose'),
		(select id from ids where title = 'Other one')),
	'the library as CSV, oldest first'
);

-- One Collection: its parents are folders too, other Collections are not
create temp table child as select api.export_bookmarks(jsonb_build_object('space', (select id from cols where name = 'Child')::text), 'html') as out;
select alike((select out from child), '%<DT><H3>Parent</H3>%<DT><H3>Child</H3>%A &amp; &quot;B&quot;%', 'a Collection keeps its parents as folders');
select unalike((select out from child), '%Other%', 'and leaves the other Collections out');

-- A selection
create temp table chosen as select api.export_bookmarks(jsonb_build_object('ids', (select jsonb_agg(id) from ids where title in ('Loose', 'Other one'))), 'csv') as out;
select alike((select out from chosen), '%Loose%Other one%', 'a selection holds the selected Bookmarks');
select unalike((select out from chosen), '%B""%', 'and no others');

-- Trash
select alike(api.export_bookmarks('{"space": "trash"}', 'html'), '%<DT><H3>Other</H3>%Gone%', 'Trash exports in its Collections');

-- An empty selection is a file with no links
select is(
	api.export_bookmarks('{"ids": []}', 'csv'),
	E'id,title,note,excerpt,url,folder,tags,created,cover,favorite\n',
	'an empty selection exports only the header'
);

select throws_ok($$select api.export_bookmarks('{"space": "all"}', 'zip')$$, '22023', 'unknown format: zip', 'an unknown format is refused');

select * from finish();
rollback;
