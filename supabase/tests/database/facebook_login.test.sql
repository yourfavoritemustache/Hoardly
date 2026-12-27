begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'a@test.local');
set local "request.jwt.claims" = '{"sub": "00000000-0000-0000-0000-00000000000a"}';

create function pg_temp.bm(url text) returns public.bookmarks
language sql as $$ select * from public.bookmarks b where b.url = bm.url $$;
create function pg_temp.texts(url text) returns text[]
language sql as $$ select array[b.title, b.description, b.note] from pg_temp.bm(texts.url) b $$;
-- The URL of the request in flight for the Bookmark
create function pg_temp.asked(url text) returns text
language sql as $$ select q.url from net.http_request_queue q where q.id = (pg_temp.bm(asked.url)).details_request $$;
-- pg_net answers that request, and the job reads the answer
create function pg_temp.answered(url text, html text, status int default 200) returns void
language sql as $$
	insert into net._http_response (id, status_code, content_type, content, timed_out)
	select (pg_temp.bm(answered.url)).details_request, status, 'text/html; charset=utf-8', html, false;
	select public.fill_details();
$$;
-- The login page Facebook answers with; next is the page it stands for, null for none
create function pg_temp.login(next text) returns text
language sql as $$
	select '<html><head><title>Log into Facebook</title><meta name="description" content="Log into Facebook to start sharing." />'
		|| coalesce('<meta http-equiv="refresh" content="0; URL=/login/?next=' || next || '&amp;_fb_noscript=1" />', '')
		|| '<link rel="canonical" href="https://www.facebook.com/login" /><link rel="shortcut icon" href="https://static.test/fb.ico" />'
		|| '</head><body><img src="https://static.test/logo.png" /></body></html>'
$$;
-- Facebook's embed of a post: its link, the author's name, a photo and the text's HTML, null for none
create function pg_temp.embed(link text, photo text, message text) returns text
language sql as $$
	select '<html><head><title>Facebook</title></head><body class="plugin"><div role="feed"><a href="' || link || '" target="_blank" id="u_0"></a>'
		|| '<div><a href="https://www.facebook.com/jane?ref=embed_post"><img class="_s0 img" src="https://cdn.test/avatar.jpg" alt="" aria-label="Jane &amp; Co" role="img" /></a>'
		|| '<img class="img" src="https://static.test/logo.webp" alt="app-facebook" /></div>'
		|| coalesce('<div><a href="https://www.facebook.com/photo.php?fbid=1&amp;ref=embed_post" target="_blank"><img class="img" src="' || photo || '" alt="" /></a></div>', '')
		|| coalesce('<div class="_4i-s"><div data-testid="post_message" class="userContent" data-ft="&#123;&quot;tn&quot;&#125;">' || message || '</div></div>', '')
		|| '<div><div title="Like">438</div></div></div></body></html>'
$$;
create function pg_temp.no_embed() returns text
language sql as $$
	select '<html><head><title>Facebook</title></head><body class="plugin"><div role="feed"><div class="pam"><p>This Facebook post is no longer available.</p>'
		|| '<a href="https://developers.facebook.com/docs/plugins/embedded-posts/?ref=embed_post">Help Center</a></div></div></body></html>'
$$;
create temp table links (name text, url text);
insert into links values
	('long', 'https://www.facebook.com/share/p/LONG/'), ('short', 'https://www.facebook.com/jane/posts/2'),
	('photo', 'https://www.facebook.com/share/p/PHOTO/'), ('nameless', 'https://www.facebook.com/share/p/NAMELESS/'),
	('private', 'https://www.facebook.com/share/p/PRIVATE/'), ('down', 'https://www.facebook.com/share/p/DOWN/'),
	('moved', 'https://www.facebook.com/share/p/MOVED/'), ('loop', 'https://www.facebook.com/share/p/LOOP/');
create function pg_temp.link(name text) returns text language sql as $$ select l.url from links l where l.name = link.name $$;
select api.save_bookmarks((select jsonb_agg(jsonb_build_object('url', url)) from links));

-- A post behind the login page is read from its embed
select pg_temp.answered(url, pg_temp.login('https%3A%2F%2Fwww.facebook.com%2Fstory.php%3Fstory_fbid%3D1%26id%3D2')) from links where name <> 'moved';
select is(
	pg_temp.asked(pg_temp.link('long')),
	'https://www.facebook.com/plugins/post.php?href=https%3A%2F%2Fwww.facebook.com%2Fstory.php%3Fstory_fbid%3D1%26id%3D2',
	'a login page in place of a post is followed by a fetch of the embed of the post it names'
);
select is(pg_temp.texts(pg_temp.link('long')), array[pg_temp.link('long'), '', ''], 'the login page''s own text is not saved meanwhile');
select ok((pg_temp.bm(pg_temp.link('long'))).needs_details, 'and the details are still due');
select pg_temp.answered(pg_temp.link('long'), pg_temp.embed('/jane.doe/posts/1?ref=embed_post', 'https://cdn.test/photo.jpg?a=1&amp;b=2',
	'<div id="id_1" class="text_exposed_root"><p>A &quot;quoted&quot; "word" &amp; 1 &gt; 0 <span class="e"><span style="x: url(&quot;y&quot;)">🎧</span></span></p>'
	|| '<p> One<br /> two, cut he<span class="text_exposed_hide">...</span><span class="text_exposed_show">re.</span></p>'
	|| '<div class="text_exposed_show"><p> <a class="profileLink" href="/hashtag/html?ref=embed_post">#html</a></p></div>'
	|| '<span class="text_exposed_hide"> <span class="text_exposed_link"><a href="/jane.doe/posts/1"><span>See more</span></a></span></span></div>'));
select is(
	pg_temp.texts(pg_temp.link('long')),
	array['@jane.doe', '@jane.doe', E'A "quoted" "word" & 1 > 0 🎧\n\nOne\ntwo, cut here.\n\n#html'],
	'the embed gives the handle twice and the whole text, with its line breaks'
);
select is((pg_temp.bm(pg_temp.link('long'))).cover_url, 'https://cdn.test/photo.jpg?a=1&b=2', 'the photo is the cover, not the author''s picture');
select is((pg_temp.bm(pg_temp.link('long'))).needs_details, false, 'and the details are done');
select is_empty(
	$$select 1 from public.bookmark_issues i where i.bookmark_id = (pg_temp.bm(pg_temp.link('long'))).id$$, 'with no Issue log entry'
);

select pg_temp.answered(pg_temp.link('short'), pg_temp.embed('/jane/posts/2?ref=embed_post', null, '<p>Hello</p>'));
select is(pg_temp.texts(pg_temp.link('short')), array['@jane', '@jane', 'Hello'], 'so does a post saved by its full URL, with a short text and no photo');
select pg_temp.answered(pg_temp.link('photo'), pg_temp.embed('/jane/posts/3?ref=embed_post', 'https://cdn.test/3.jpg', null));
select is(pg_temp.texts(pg_temp.link('photo')), array['@jane', '@jane', ''], 'a post with no text leaves the Note empty');
select pg_temp.answered(pg_temp.link('nameless'), pg_temp.embed('/permalink.php?story_fbid=1&amp;id=2&amp;ref=embed_post', null, '<p>Hi</p>'));
select is(pg_temp.texts(pg_temp.link('nameless')), array['Jane & Co', 'Hi', 'Hi'], 'with no handle, the title is the author''s name and the description the text');

-- A post the embed doesn't give either
select pg_temp.answered(pg_temp.link('private'), pg_temp.no_embed());
select is(pg_temp.texts(pg_temp.link('private')), array[pg_temp.link('private'), '', ''], 'a post with no embed keeps its URL as title, with no description');
select is((pg_temp.bm(pg_temp.link('private'))).images, '{}', 'and gets no image');
select results_eq(
	$$select i.reason from public.bookmark_issues i where i.bookmark_id = (pg_temp.bm(pg_temp.link('private'))).id$$,
	$$values ('Page asks to log in, so its details can''t be read')$$,
	'the Issue log says why'
);
select pg_temp.answered(pg_temp.link('loop'), pg_temp.login('https%3A%2F%2Fwww.facebook.com%2Fjane%2Fposts%2F9'));
select is((pg_temp.bm(pg_temp.link('loop'))).needs_details, false, 'a login page in place of the embed is not followed again');
select is((pg_temp.texts(pg_temp.link('loop')))[1], pg_temp.link('loop'), 'and gives no title');

-- A failed embed starts over from the page
select pg_temp.answered(pg_temp.link('down'), '', 503);
select results_eq(
	$$select i.reason from public.bookmark_issues i where i.bookmark_id = (pg_temp.bm(pg_temp.link('down'))).id$$,
	$$values ('Facebook''s embed answered 503 (server error)')$$,
	'the Issue log says that the embed failed, not the page'
);
update public.bookmarks set details_retry_at = now() where url = pg_temp.link('down');
select public.fill_details();
select is(pg_temp.asked(pg_temp.link('down')), pg_temp.link('down'), 'after a server error the retry asks for the page');
select pg_temp.answered(pg_temp.link('down'), pg_temp.login('https%3A%2F%2Fwww.facebook.com%2Fjane%2Fposts%2F4'));
select is(
	pg_temp.asked(pg_temp.link('down')), 'https://www.facebook.com/plugins/post.php?href=https%3A%2F%2Fwww.facebook.com%2Fjane%2Fposts%2F4',
	'and its login page is followed by the embed again'
);

-- Another URL while the embed is due
select pg_temp.answered(pg_temp.link('moved'), pg_temp.login('https%3A%2F%2Fwww.facebook.com%2Fjane%2Fposts%2F5'));
select api.update_bookmark((pg_temp.bm(pg_temp.link('moved'))).id, '{"url": "https://www.facebook.com/share/p/OTHER/"}');
select pg_temp.answered('https://www.facebook.com/share/p/OTHER/', pg_temp.login('https%3A%2F%2Fwww.facebook.com%2Fjane%2Fposts%2F6'));
select is(
	pg_temp.asked('https://www.facebook.com/share/p/OTHER/'), 'https://www.facebook.com/plugins/post.php?href=https%3A%2F%2Fwww.facebook.com%2Fjane%2Fposts%2F6',
	'a Bookmark whose URL changed is read from its own page, then its own embed'
);

-- Text typed or read by the app is kept
select api.save_bookmarks('[
	{"url": "https://www.facebook.com/share/p/TYPED/", "title": "Mine", "description": "My words", "note": "My note"},
	{"url": "https://www.facebook.com/share/p/READ/", "page_title": "Read title", "page_description": "Read words"}
]');
select pg_temp.answered(u, pg_temp.login(null)) from unnest(array['https://www.facebook.com/share/p/TYPED/', 'https://www.facebook.com/share/p/READ/']) u;
select is(pg_temp.texts('https://www.facebook.com/share/p/TYPED/'), array['Mine', 'My words', 'My note'], 'typed text is kept');
select is(pg_temp.texts('https://www.facebook.com/share/p/READ/'), array['Read title', 'Read words', ''], 'a login page that names no post gives way to the app''s text');

-- Login pages elsewhere
select api.save_bookmarks('[
	{"url": "https://www.linkedin.com/feed/"}, {"url": "https://www.facebook.com/groups/closed"},
	{"url": "https://www.facebook.com/login"}, {"url": "https://www.facebook.com/share/p/SHELL/"}
]');
select pg_temp.answered('https://www.linkedin.com/feed/', '<title>LinkedIn Login</title><meta property="og:url" content="https://www.linkedin.com/feed">'
	|| '<meta property="og:title" content="Sign in to see your feed"><link rel="canonical" href="https://www.linkedin.com/login"/>');
select is(pg_temp.texts('https://www.linkedin.com/feed/'), array['https://www.linkedin.com/feed/', '', ''], 'another Site''s login page gives no title either');
select pg_temp.answered('https://www.facebook.com/groups/closed', pg_temp.login('https%3A%2F%2Fwww.facebook.com%2Fgroups%2Fclosed'));
select is(pg_temp.texts('https://www.facebook.com/groups/closed'), array['https://www.facebook.com/groups/closed', '', ''], 'nor does Facebook''s in place of a page that is no post, which has no embed');
select pg_temp.answered('https://www.facebook.com/login', pg_temp.login(null));
select is(
	pg_temp.texts('https://www.facebook.com/login'), array['Log into Facebook', 'Log into Facebook to start sharing.', ''],
	'a Bookmark of the login page itself gets its title'
);
select pg_temp.answered('https://www.facebook.com/share/p/SHELL/', '<title>Facebook</title>');
select is((pg_temp.texts('https://www.facebook.com/share/p/SHELL/'))[1], 'https://www.facebook.com/share/p/SHELL/', 'a page called only "Facebook" in place of a post gives no title');

-- Facebook's own Page is called "Facebook" too
select api.save_bookmarks('[{"url": "https://www.facebook.com/share/p/OWN/"}]');
select pg_temp.answered('https://www.facebook.com/share/p/OWN/', pg_temp.login('https%3A%2F%2Fwww.facebook.com%2Ffacebook%2Fposts%2F7'));
select pg_temp.answered('https://www.facebook.com/share/p/OWN/',
	replace(pg_temp.embed('/facebook/posts/7?ref=embed_post', 'https://cdn.test/7.jpg', '<p>News</p>'), 'Jane &amp; Co', 'Facebook'));
select is(pg_temp.texts('https://www.facebook.com/share/p/OWN/'), array['@facebook', '@facebook', 'News'], 'a post by Facebook''s own Page gets the rule');
select is((pg_temp.bm('https://www.facebook.com/share/p/OWN/')).cover_url, 'https://cdn.test/7.jpg', 'and its photo');

select * from finish();
rollback;
