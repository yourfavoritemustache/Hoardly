-- Page details after save. Saving a Bookmark that needs details asks pg_net for its page (request_details); a pg_cron
-- job every minute reads the answers (fill_details), fills the Bookmark's empty fields and retries failed fetches.
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;

alter table public.bookmarks
	-- The page's images, offered as covers
	add column images text[] not null default '{}',
	-- The pg_net request fetching the page; its answer appears in net._http_response under this id
	add column details_request bigint,
	-- Failed fetches so far, and when to fetch again
	add column details_attempts smallint not null default 0,
	add column details_retry_at timestamptz;
create index on public.bookmarks (details_request) where needs_details;

-- Fetches the page of a Bookmark that needs details and is not fetching or waiting for a retry.
-- Only http(s) pages are fetched: other URLs need no details.
create function public.request_details() returns trigger
language plpgsql as $$
begin
	if new.needs_details and new.details_request is null and new.details_retry_at is null then
		if new.url ~* '^https?://' then
			new.details_request := net.http_get(new.url, timeout_milliseconds => 20000);
		else
			new.needs_details := false;
		end if;
	end if;
	return new;
end
$$;
create trigger request_details before insert or update on public.bookmarks
	for each row execute function public.request_details();

-- Text from HTML: character references decoded, white space collapsed; null when empty.
create function public.html_text(s text) returns text
language plpgsql immutable as $$
declare
	m text[];
	code int;
begin
	for m in select regexp_matches(s, '(&#(?:([0-9]{1,7})|[xX]([0-9a-fA-F]{1,6}));)', 'g') loop
		code := coalesce(m[2]::int, ('x' || lpad(m[3], 8, '0'))::bit(32)::int);
		if code between 1 and 1114111 and code not between 55296 and 57343 then
			s := replace(s, m[1], chr(code));
		end if;
	end loop;
	s := replace(replace(replace(replace(replace(s, '&quot;', '"'), '&apos;', ''''), '&lt;', '<'), '&gt;', '>'), '&nbsp;', ' ');
	return nullif(btrim(regexp_replace(replace(s, '&amp;', '&'), '\s+', ' ', 'g')), '');
end
$$;

-- The value of a tag's attribute (name is a regex), quoted or not.
create function public.html_attr(tag text, name text) returns text
language sql immutable as $$
	select public.html_text(coalesce(m[1], m[2], m[3]))
	from regexp_match(tag, '\s' || name || '\s*=\s*(?:"([^"]*)"|''([^'']*)''|([^"''>[:space:]]+))', 'i') m
$$;

-- href made absolute against the page's URL; null unless it is an http(s) URL.
-- shortcut: "../" is left in the path; browsers resolve it when they load the URL
create function public.absolute_url(base text, href text) returns text
language sql immutable as $$
	select case when u ~* '^https?://[^/]' then u end
	from (select case
		when coalesce(btrim(href), '') = '' then null
		when btrim(href) ~* '^[a-z][a-z0-9+.-]*:' then btrim(href)
		when btrim(href) like '//%' then substring(base from '^[^:]+:') || btrim(href)
		when btrim(href) like '/%' then substring(base from '^[^:]+://[^/?#]*') || btrim(href)
		else regexp_replace(regexp_replace(regexp_replace(base, '[?#].*$', ''), '^([^:]+://[^/]+)$', '\1/'), '[^/]*$', '')
			|| btrim(href)
	end) x (u)
$$;

-- A page's details from its HTML: og: and twitter: tags first, then <title>, <meta name="description"> and the icon
-- link. type comes from og:type, or from the content type for images, video, audio and PDFs.
-- images: the og:/twitter: images, then the page's <img>s, at most 20.
create function public.page_details(
	url text, content_type text, html text,
	out title text, out description text, out cover_url text, out favicon_url text, out type text, out images text[]
)
language plpgsql immutable as $$
declare
	meta jsonb := '{}';
	found_images text[] := '{}';
	tag text;
	key text;
	val text;
	rel text;
	touch_icon text;
begin
	if content_type ~* '^image/' then
		type := 'image';
		cover_url := url;
		images := array[url];
		return;
	end if;
	type := case
		when content_type ~* '^video/' then 'video'
		when content_type ~* '^audio/' then 'audio'
		when content_type ~* '^application/pdf' then 'document'
	end;
	images := '{}';
	if type is not null or html is null then
		return;
	end if;
	html := left(html, 2000000);

	-- <meta property|name="key" content="value">, attributes in any order; the first of each key counts
	for tag in select m[1] from regexp_matches(html, '<meta\s[^>]*>', 'gi') m loop
		key := lower(public.html_attr(tag, '(?:property|name)'));
		val := public.html_attr(tag, 'content');
		continue when key is null or val is null;
		if key in ('og:image', 'og:image:url', 'og:image:secure_url', 'twitter:image', 'twitter:image:src') then
			found_images := found_images || public.absolute_url(url, val);
		end if;
		if not meta ? key then
			meta := meta || jsonb_build_object(key, val);
		end if;
	end loop;
	cover_url := (select i from unnest(found_images) i where i is not null limit 1);

	for tag in select m[1] from regexp_matches(html, '<img\s[^>]*>', 'gi') m limit 50 loop
		found_images := found_images || public.absolute_url(url, public.html_attr(tag, 'src'));
	end loop;
	images := array(
		select i from unnest(found_images) with ordinality u (i, n) where i is not null group by i order by min(n) limit 20
	);

	-- rel="icon" or "shortcut icon"; else the Apple touch icon
	for tag in select m[1] from regexp_matches(html, '<link\s[^>]*>', 'gi') m loop
		rel := ' ' || lower(coalesce(public.html_attr(tag, 'rel'), '')) || ' ';
		if favicon_url is null and rel like '% icon %' then
			favicon_url := public.absolute_url(url, public.html_attr(tag, 'href'));
		elsif touch_icon is null and rel like '% apple-touch-icon%' then
			touch_icon := public.absolute_url(url, public.html_attr(tag, 'href'));
		end if;
	end loop;
	favicon_url := coalesce(favicon_url, touch_icon);

	title := coalesce(meta ->> 'og:title', meta ->> 'twitter:title', public.html_text((regexp_match(html, '<title[^>]*>([^<]*)', 'i'))[1]));
	description := coalesce(meta ->> 'og:description', meta ->> 'twitter:description', meta ->> 'description');
	type := case
		when meta ->> 'og:type' = 'article' then 'article'
		when meta ->> 'og:type' like 'video%' then 'video'
		when meta ->> 'og:type' like 'music%' then 'audio'
	end;
end
$$;

-- Reads the answers to page fetches. A page that answered fills the Bookmark's empty fields (title still the URL,
-- no description, cover or favicon, type link); any other answer but a transient failure (timeout, network error,
-- 429, 5xx) is final. A transient failure is retried after about 5 min, 1 h and 24 h, then given up.
-- Also sends the retries that are due. Runs every minute (pg_cron).
-- shortcut: an answer lost before this reads it (pg_net keeps answers 6 h) leaves the Bookmark waiting until a refresh
create function public.fill_details() returns void
language plpgsql as $$
declare
	x record;
	p record;
begin
	for x in
		select b.id, b.url, r.status_code, r.timed_out, r.content_type, r.content
		from public.bookmarks b join net._http_response r on r.id = b.details_request
		where b.needs_details
	loop
		if x.timed_out or x.status_code is null or x.status_code = 429 or x.status_code >= 500 then
			update public.bookmarks b set
				details_request = null,
				details_attempts = b.details_attempts + 1,
				needs_details = b.details_attempts < 3,
				details_retry_at = now() + (array['5 minutes', '1 hour', '24 hours']::interval[])[b.details_attempts + 1]
			where b.id = x.id;
			continue;
		end if;
		if x.status_code between 200 and 299 then
			select * into p from public.page_details(x.url, x.content_type, x.content);
			update public.bookmarks b set
				title = case when b.title in ('', b.url) then coalesce(p.title, b.title) else b.title end,
				description = case when b.description = '' then coalesce(p.description, '') else b.description end,
				cover_url = coalesce(b.cover_url, p.cover_url),
				favicon_url = coalesce(b.favicon_url, p.favicon_url),
				type = case when b.type = 'link' then coalesce(p.type, 'link') else b.type end,
				images = p.images
			where b.id = x.id;
		end if;
		update public.bookmarks b set needs_details = false, details_request = null, details_retry_at = null
		where b.id = x.id;
	end loop;

	update public.bookmarks b set details_request = net.http_get(b.url, timeout_milliseconds => 20000), details_retry_at = null
	where b.needs_details and b.details_request is null and b.details_retry_at <= now();
end
$$;
revoke execute on function public.request_details, public.html_text, public.html_attr, public.absolute_url,
	public.page_details, public.fill_details from public, anon, authenticated;
select cron.schedule('fill-details', '* * * * *', 'select public.fill_details()');
-- Bookmarks saved before this waited with no fetch: the job's first run fetches them
update public.bookmarks set details_retry_at = now() where needs_details;

-- Bookmarks with their Tag names and page images. Columns listed, as a new one can only go last.
create or replace view public.bookmark_rows with (security_invoker = true) as
	select b.id, b.title, b.description, b.url, b.domain, b.cover_url, b.favicon_url, b.note, b.favorite, b.type,
		b.position, b.created_at, b.updated_at, b.collection_id, b.deleted_at, b.remind_at, b.needs_details, b.owner_id,
		public.tag_names(b.id) as tags, b.images
	from public.bookmarks b;

-- Fetches the Bookmark's page again (Raindrop's reparse): its details fill the fields that are empty.
create function api.refresh_bookmark(id bigint) returns setof public.bookmark_rows
language plpgsql as $$
begin
	update public.bookmarks b
	set needs_details = true, details_request = null, details_attempts = 0, details_retry_at = null, updated_at = now()
	where b.id = refresh_bookmark.id;
	return query select * from public.bookmark_rows r where r.id = refresh_bookmark.id;
end
$$;
