-- Pages mostly answer within a second, so the job that reads the answers sets how soon a Bookmark gets its details.
-- It runs every second; a run with nothing to read takes about 10 ms. pg_cron never runs two of it at once.
select cron.schedule('fill-details', '1 second', 'select public.fill_details()');
-- pg_cron logs every run: each night, keep the last week's, but only the last hour's of fill_details, 86,400 a day
select cron.schedule('clean-cron-history', '0 3 * * *', $$
	delete from cron.job_run_details r
	where r.end_time < now() - interval '7 days'
		or (r.end_time < now() - interval '1 hour'
			and r.jobid = (select j.jobid from cron.job j where j.jobname = 'fill-details'))
$$);
