-- As in files.sql, but with a Supabase secret key (sb_secret_...), the Vault secret secret_key, sent as apikey only:
-- legacy service_role keys are being retired.
create or replace function public.delete_file() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
	project_url text := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url');
	key text := (select decrypted_secret from vault.decrypted_secrets where name = 'secret_key');
begin
	if project_url is null or key is null then
		raise exception 'deleting a file needs the Vault secrets project_url and secret_key' using errcode = '55000';
	end if;
	perform net.http_delete(
		rtrim(project_url, '/') || '/storage/v1/object/files/' || old.file_path,
		headers => jsonb_build_object('apikey', key)
	);
	return old;
end
$$;
