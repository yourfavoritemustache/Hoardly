-- Reminders by email. A pg_cron job every minute (send_reminders) mails each owner their due Bookmarks through Resend
-- and clears their remind_at in the same transaction: at most once, and late Reminders still fire.
-- Needs the Vault secret resend_api_key; reminder_from (e.g. 'Hoardly <reminders@example.com>') is optional.
create index bookmarks_due on public.bookmarks (remind_at) where remind_at is not null and deleted_at is null;

-- Text safe inside HTML, attributes included.
create function public.html_escape(s text) returns text
language sql immutable as $$
	select replace(replace(replace(replace(s, '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;')
$$;

-- Queues one POST to Resend's batch endpoint with one email per owner: subject "Hoardly reminder: <title>" or
-- "<n> reminders"; each item is its title linked to its URL, a link to open it in Hoardly and the start of its Note.
-- Bookmarks in Trash wait; restored, they fire. Without the API key nothing is sent or cleared.
-- shortcut: Resend takes at most 100 emails per batch; split by owner when there are more than 100 owners
create function public.send_reminders() returns void
language plpgsql as $$
declare
	api_key text := (select decrypted_secret from vault.decrypted_secrets where name = 'resend_api_key');
	sender text := coalesce(
		(select decrypted_secret from vault.decrypted_secrets where name = 'reminder_from'),
		'Hoardly <onboarding@resend.dev>'
	);
	emails jsonb;
begin
	if api_key is null then
		return;
	end if;
	with due as (
		select b.id, b.owner_id, b.title, b.url, b.note, b.remind_at
		from public.bookmarks b
		where b.remind_at <= now() and b.deleted_at is null
		for update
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
revoke execute on function public.html_escape, public.send_reminders from public, anon, authenticated;
select cron.schedule('send-reminders', '* * * * *', 'select public.send_reminders()');
-- pg_cron logs every run: keep a week
select cron.schedule('clean-cron-history', '0 3 * * *',
	$$delete from cron.job_run_details where end_time < now() - interval '7 days'$$);
