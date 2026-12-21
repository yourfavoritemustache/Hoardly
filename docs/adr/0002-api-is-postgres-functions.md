# Hoardly's only API is Postgres functions in a hidden schema

Everything that talks to Hoardly (the web app's adapter, the Chrome extension and the owner's scripts) calls the same set of Postgres functions in an `api` schema, served by PostgREST at `/rest/v1/rpc/<name>`. `api` is the only schema PostgREST exposes. The tables live in `public` and can't be reached over HTTP. Business rules (duplicate check, Trash, search parsing, paging limits) live inside the functions, so they hold for every caller.

## Considered Options

- **Expose the tables through PostgREST** (`supabase.from('bookmarks')`) and rely on RLS alone. Rejected: rules like "imports skip Duplicates" or "deleting a Collection sends its Bookmarks to Trash" would have to be repeated in each client, and scripts could bypass them.
- **Tables for the app, functions for scripts.** Rejected: that is two surfaces to secure, and they would drift apart.
- **A Raindrop-compatible REST API.** Rejected: it needs a server process, and the copied app's adapter already handles Raindrop's shapes in the browser.

## Consequences

- **Don't add `supabase.from(...)` table queries in the app.** They fail because the tables aren't exposed. A new screen or feature needs a new or changed function, shipped as a SQL migration.
- **Functions return typed rows** (snake_case columns named as in the tables). The adapter converts them to Raindrop's JSON.
- **No API versioning.** The functions change together with the adapter in the same commit. A script may break; breaking changes are noted in `NEWS.md`.
- **Scripts sign in with a Personal token** sent in an `X-Hoardly-Token` header and checked by PostgREST's `db_pre_request` function. Only its sha256 hash is stored.
- Detail: "Hoardly API: shape and personal tokens" (#15).
- **One exception, which touches no Hoardly data: the Edge Function `create-issue`** (Report a problem). It holds a GitHub token that must never reach a client, which a Postgres function can't call out with and keep secret from the caller as simply. It reads and writes no table; it only files a GitHub issue for a signed-in user.
