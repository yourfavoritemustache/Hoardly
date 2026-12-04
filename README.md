# Hoardly

Proudly hoard the internet. Save everything, find anything. An open-source Raindrop alternative for bookmarks, notes and highlights.

Started as a copy of [raindropio/app](https://github.com/raindropio/app) (MIT), see `docs/adr/0001-copy-raindrop-app.md`.

## Development

- `npm ci` to install
- `npm run local` starts the web app at http://localhost:2000
- `npm run build` builds the web app into `dist/web/prod`
- `npm run check` checks formatting, runs the tests and builds
- `npm run check:fast` formats the files changed since its last run

### Backend

Needs Docker and the [Supabase CLI](https://supabase.com/docs/guides/local-development).

- `supabase start` runs a local Supabase and applies `supabase/migrations`; `npm run local` talks to it by default
- `supabase test db` runs the pgTAP tests in `supabase/tests/database`
- `supabase db reset` re-applies the migrations from scratch
- Adapter tests against the local stack: set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` (from `supabase status`), then `npm test`
- Other builds read `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` from the environment
