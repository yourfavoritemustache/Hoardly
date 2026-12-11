-- The owner's Tags most recently added to a Bookmark outside Trash, most recent first: the edit panel's suggestions.
-- lim is 20 by default and at most 200.
-- A link's id grows with each one made, so the newest link of a Tag says when it was last added.
create function api.recent_tags(lim int default 20) returns table (name text)
language sql stable as $$
	select t.name
	from public.tags t
	join public.bookmark_tags bt on bt.tag_id = t.id
	join public.bookmarks b on b.id = bt.bookmark_id
	where b.deleted_at is null
	group by t.id, t.name
	order by max(bt.id) desc
	limit least(greatest(coalesce(lim, 20), 1), 200)
$$;
