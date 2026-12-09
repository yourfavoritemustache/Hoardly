-- Temporary spike for #32: how pg_net behaves on the local stack. Removed before merge.
\pset pager off
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;
select extname, extversion from pg_extension where extname in ('pg_net', 'pg_cron');
select name, setting from pg_settings where name like 'pg\_net.%' or name like 'cron.%';
\d net._http_response
\df net.http_get
select r.rolname, has_function_privilege(r.rolname, 'net.http_get(text,jsonb,jsonb,integer)', 'execute') as can_call,
	has_schema_privilege(r.rolname, 'net', 'usage') as net_usage
from pg_roles r where r.rolname in ('anon', 'authenticated', 'service_role', 'postgres');

create table public.spike_reqs (name text, id bigint, at timestamptz default clock_timestamp());
insert into public.spike_reqs (name, id) values
	('ok', net.http_get('https://example.com/')),
	('redirect http->https', net.http_get('http://github.com/')),
	('redirect 302', net.http_get('https://httpbin.org/redirect-to?url=https%3A%2F%2Fexample.com%2F&status_code=302')),
	('404', net.http_get('https://httpbin.org/status/404')),
	('410', net.http_get('https://httpbin.org/status/410')),
	('429', net.http_get('https://httpbin.org/status/429')),
	('503', net.http_get('https://httpbin.org/status/503')),
	('timeout default', net.http_get('https://httpbin.org/delay/8')),
	('timeout 20s param', net.http_get('https://httpbin.org/delay/8', timeout_milliseconds => 20000)),
	('dns', net.http_get('https://nonexistent.invalid/')),
	('refused', net.http_get('http://127.0.0.1:9/')),
	('binary png', net.http_get('https://httpbin.org/image/png')),
	('gzip', net.http_get('https://httpbin.org/gzip')),
	('latin1', net.http_get('https://www.w3.org/2001/06/utf-8-wrong/UTF-8-test.html')),
	('big wikipedia', net.http_get('https://en.wikipedia.org/wiki/PostgreSQL')),
	('youtube', net.http_get('https://www.youtube.com/watch?v=dQw4w9WgXcQ')),
	('github repo', net.http_get('https://github.com/supabase/pg_net'));

-- A rolled-back request is never sent
begin;
insert into public.spike_reqs (name, id) values ('rolled back', net.http_get('https://example.com/?rollback'));
rollback;

-- Callable by the signed-in role?
set role authenticated;
select net.http_get('https://example.com/?as-authenticated') as as_authenticated;
reset role;

select count(*) as queued_right_after from net.http_request_queue;
select pg_sleep(25);
select count(*) as queued_after_25s from net.http_request_queue;

select q.name, r.status_code, r.timed_out, left(r.error_msg, 80) as error, r.content_type,
	length(r.content) as len, r.headers ->> 'location' as location, r.created - q.at as took,
	left(regexp_replace(r.content, '\s+', ' ', 'g'), 100) as start
from public.spike_reqs q left join net._http_response r on r.id = q.id order by q.id;
select count(*) as responses_total, max(id) as max_id from net._http_response;
select substring(r.content from '<title[^>]*>([^<]*)') as title, (regexp_match(r.content, '<meta[^>]*og:image[^>]*>'))[1] as og_image
from public.spike_reqs q join net._http_response r on r.id = q.id where q.name in ('youtube', 'github repo', 'big wikipedia');

-- pg_cron works locally?
select cron.schedule('spike', '* * * * *', 'select 1');
select jobname, schedule from cron.job;
