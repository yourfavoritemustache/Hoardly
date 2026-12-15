-- Reminder emails can be turned off, once the Android app notifies of Reminders. send_reminders still clears every due
-- Reminder at its time; it only leaves out of the emails the owners who turned them off.
alter table public.settings add column reminder_email boolean not null default true;

drop function api.update_settings(jsonb);
drop function api.get_settings();

-- As in settings.sql, with reminder_email
create function api.get_settings()
returns table (
	groups jsonb, view text, sort text, last_collection boolean, collection_id bigint, theme text, buttons text[], spaces jsonb,
	reminder_email boolean
)
language plpgsql as $$
begin
	perform public.default_group();
	insert into public.settings default values on conflict (owner_id) do nothing;
	return query
		select (
			select jsonb_agg(
				jsonb_build_object(
					'id', g.id, 'name', g.name, 'position', g.position, 'collapsed', g.collapsed, 'hidden', g.hidden,
					'collections', coalesce(
						(select jsonb_agg(c.id order by c.position, c.id) from public.collections c where c.group_id = g.id),
						'[]'
					)
				)
				order by g.position, g.id
			)
			from public.groups g
		), s.view, s.sort, s.last_collection, s.collection_id, s.theme, s.buttons, s.spaces, s.reminder_email
		from public.settings s;
end
$$;

-- As in settings.sql, with reminder_email
create function api.update_settings(patch jsonb)
returns table (
	groups jsonb, view text, sort text, last_collection boolean, collection_id bigint, theme text, buttons text[], spaces jsonb,
	reminder_email boolean
)
language plpgsql as $$
declare
	was public.settings;
	want public.settings;
begin
	perform api.get_settings();
	select * into was from public.settings;
	want := jsonb_populate_record(was, patch - 'spaces');
	update public.settings s
	set view = want.view, sort = want.sort, last_collection = want.last_collection, collection_id = want.collection_id,
		theme = want.theme, buttons = want.buttons, reminder_email = want.reminder_email,
		spaces = was.spaces || coalesce(
			(select jsonb_object_agg(e.key, coalesce(was.spaces -> e.key, '{}') || e.value) from jsonb_each(patch -> 'spaces') e),
			'{}'
		)
	where s.id = was.id;
	return query select * from api.get_settings();
end
$$;

-- As in reminders.sql, but owners with reminder_email off get no email: the phone notifies them. Their due Reminders
-- are cleared a day late, with or without the API key, so a phone that syncs late still sees them and notifies.
-- Emailed Reminders still wait for the API key. An owner who never opened their settings has none: emails stay on.
-- shortcut: Resend takes at most 100 emails per batch; split by owner when there are more than 100 owners
create or replace function public.send_reminders() returns void
language plpgsql as $$
declare
	api_key text := (select decrypted_secret from vault.decrypted_secrets where name = 'resend_api_key');
	sender text := coalesce(
		(select decrypted_secret from vault.decrypted_secrets where name = 'reminder_from'),
		'Hoardly <onboarding@resend.dev>'
	);
	emails jsonb;
begin
	with due as (
		select b.id, b.owner_id, b.title, b.url, b.note, b.remind_at, coalesce(s.reminder_email, true) as email
		from public.bookmarks b
		left join public.settings s on s.owner_id = b.owner_id
		where b.deleted_at is null and case
			when coalesce(s.reminder_email, true) then b.remind_at <= now() and api_key is not null
			else b.remind_at <= now() - interval '1 day'
		end
		for update of b
	), cleared as (
		update public.bookmarks b set remind_at = null from due where b.id = due.id
	), owners as (
		select u.email, count(*) as n, min(due.title) as title,
			string_agg(format(
				'<p><a href="%s">%s</a><br><a href="https://hoardly-app.pages.dev/my/0/item/%s/edit">Open in Hoardly</a>%s</p>',
				public.html_escape(due.url), public.html_escape(due.title), due.id,
				case when due.note <> '' then '<br>' || public.html_escape(left(due.note, 200))
					|| case when length(due.note) > 200 then '…' else '' end end
			), '' order by due.remind_at, due.id) as html
		from due join auth.users u on u.id = due.owner_id
		where due.email
		group by u.email
	)
	select jsonb_agg(jsonb_build_object(
		'from', sender,
		'to', jsonb_build_array(email),
		'subject', case when n = 1 then 'Hoardly reminder: ' || title else n || ' reminders' end,
		'html', html
	) order by email) into emails
	from owners;
	if emails is not null then
		perform net.http_post(
			'https://api.resend.com/emails/batch',
			body => emails,
			headers => jsonb_build_object('Authorization', 'Bearer ' || api_key, 'Content-Type', 'application/json')
		);
	end if;
end
$$;
