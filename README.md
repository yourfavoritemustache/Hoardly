# Hoardly

Proudly hoard the internet. Save everything, find anything. An open-source Raindrop alternative for bookmarks, notes and highlights.

Started as a copy of [raindropio/app](https://github.com/raindropio/app) (MIT), see `docs/adr/0001-copy-raindrop-app.md`.

## Development

- `npm ci` to install
- `npm run local` starts the web app at http://localhost:2000
- `npm run build` builds the web app into `dist/web/prod`
- `npm run local` and `npm run build` first make the Collection icons in `dist/icons` (SVG and PNG, a few seconds, skipped when unchanged). After upgrading an `@iconify-json/*` package or changing the words icons are found by, run `node scripts/icons.mjs` and commit `src/data/modules/iconIndex.js`
- `npm run check` checks formatting, runs the tests and builds
- `npm run check:fast` formats the files changed since its last run

### Backend

Needs Docker and the [Supabase CLI](https://supabase.com/docs/guides/local-development).

- `supabase start` runs a local Supabase and applies `supabase/migrations`; `npm run local` talks to it by default
- `supabase test db` runs the pgTAP tests in `supabase/tests/database`
- `supabase db reset` re-applies the migrations from scratch
- Adapter tests against the local stack: set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` (from `supabase status`), plus `SUPABASE_SERVICE_ROLE_KEY` for the sign-in test, then `npm test`
- Other builds read `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` from the environment
- Sign-up is off: make the owner's account in Supabase Studio (Authentication → Users → Add user)

### Chrome extension

Build, load and sign in: `docs/chrome-extension.md`.

### Android app

In `mobile/`, sideloaded rather than on Google Play. Develop, sign, build the release APK (on GitHub Actions or your computer) and install it: `docs/android.md`.

### Scripts

Make a Personal token in Settings → Integrations, then call any `api` function:

```sh
curl -X POST "$SUPABASE_URL/rest/v1/rpc/list_bookmarks" -H "apikey: $SUPABASE_PUBLISHABLE_KEY" \
  -H "X-Hoardly-Token: hrd_..." -H "Content-Profile: api" -H "Content-Type: application/json" -d '{"space": "all"}'
```

The token's "Last change" moves only when a call changes data (save, delete, move...); reads leave it as it is.

### Deploy

Static site on Cloudflare Pages, backend on Supabase Cloud. Nothing runs on Cloudflare but the files.

Supabase Cloud, once:

- `supabase link` then `supabase db push` applies `supabase/migrations`
- Settings → API → Exposed schemas: only `api`
- Authentication → Sign In / Providers: turn off "Allow new users to sign up"; Email on
- Authentication → Multi-Factor: TOTP enabled
- Authentication → URL Configuration: Site URL `https://hoardly-app.pages.dev`
- Authentication → Users → Add user: the owner's account
- Integrations → Vault: secret `resend_api_key` (a Resend API key) for Reminder emails; optional `reminder_from`, a sender on a domain verified in Resend (without it, Resend's `onboarding@resend.dev` only mails the Resend account's own address)
- Integrations → Vault: secrets `project_url` (`https://<project ref>.supabase.co`) and `secret_key` (a secret key, `sb_secret_...`, from Settings → API Keys; not the legacy service_role key), so deleting an uploaded file's Bookmark forever deletes the stored file; without them that delete fails. Automatic backups use the same two secrets to store their files in the private bucket `backups` (made by the migration); without them each backup fails and Settings → Backups shows why
- Integrations → Vault: secret `youtube_api_key`, so YouTube videos get their title, channel and thumbnail; without it, or when YouTube refuses it, they get what their page gives Supabase, mostly nothing. To make one (free, 10,000 videos a day): in the [Google Cloud console](https://console.cloud.google.com) create a project, enable "YouTube Data API v3" (APIs & Services → Library), then APIs & Services → Credentials → Create credentials → API key, with API restrictions set to YouTube Data API v3 and no application restriction. Refresh a Bookmark to use a key added later
- Report a problem (web add menu, Android + button) files GitHub issues through the Edge Function `supabase/functions/create-issue`: `supabase secrets set GITHUB_TOKEN=<fine-grained token: Issues read and write, this repo only> GITHUB_REPO=<owner>/<repo>`, then `supabase functions deploy create-issue` (the function checks the session itself: `verify_jwt = false` in `supabase/config.toml`). Without it, Report a problem says the report couldn't be filed

Cloudflare Pages, connected to this repo:

- Build command `npm run build`, output directory `dist/web/prod`
- Serves the Collection icons at `/icons` to the web app, the extension and Android alike: deploy the web app before giving out an extension or APK with new icons
- Environment variables `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` (Supabase → Settings → API). The build fails on Cloudflare without them.

Lost the authenticator app? In Supabase → Authentication → Users → the owner → delete the TOTP factor, then sign in with the password and turn TOTP on again.
