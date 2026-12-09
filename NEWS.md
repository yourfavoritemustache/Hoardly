# News

A per-commit log of what changed on `main`, newest first. Each entry lists its pull request (or the commit, for changes merged without one), its date, and what it changed, based on the commit message and the files it touched.

---

## Tags (#31, 2026-12-09)

Bookmarks get Tags. A new migration adds `public.tags` (unique per owner ignoring case; the first spelling saved is kept) and `public.bookmark_tags`, whose foreign keys carry `owner_id`. A Tag no Bookmark outside Trash carries is deleted, also from the Bookmarks in Trash, so a Bookmark restored from Trash comes back without it, and the Tag takes a new spelling if it comes back. **Breaking for scripts:** `save_bookmarks`, `get_bookmark`, `update_bookmark`, `restore_bookmarks` and `list_bookmarks` now return a `tags text[]` column (from the new `public.bookmark_rows` view), and `save_bookmarks` items and `update_bookmark` patches take `tags`, the full list of names. New `api` functions: `list_tags(space, sort)` (each Tag with how many Bookmarks in the space carry it; sort `count` or `name`), `rename_tag(old, new)` (merges into a Tag already called `new`, which keeps its spelling), `delete_tags(names)`, and for bulk edits `add_tags(selection, names)` and `clear_tags(selection)` (selected ids, or every Bookmark in a space). The adapter answers bulk `PUT raindrops/:id` for Tags only; other bulk edits (move, favorite) fail with 501. The adapter returns Tags on Bookmarks, saves them from the edit panel, and answers `filters/:id` (the Tags only, sorted by the app's tag sort setting), `PUT tags/:id` (rename) and `DELETE tag`; the app now encodes the Tag name in that request. Tapping or clicking a suggestion in the Tag field's dropdown now adds it: the popover handed Downshift its ref object instead of the DOM node, so every tap in the menu counted as outside and cleared the field before the click landed. pgTAP covers each rule; CI also tags, renames, merges and deletes through the adapter.

## Collections and Groups (#30, 2026-12-09)

The sidebar gets its tree. A new migration adds `public.groups` (name, position, collapsed, hidden) and `public.collections` (name, parent_id to any depth, group_id for top-level only, position among siblings, icon, expanded, view_settings JSON), and gives `bookmarks.collection_id` a foreign key that clears it when the Collection goes (existing values are cleared first, as no Collection existed). Foreign keys carry `owner_id`, so no row can point at another owner's. New `api` functions: `list_collections()` with each Collection's own Bookmark count outside Trash, `save_collection(item)`, `update_collection(id, patch)` (merges view_settings; refuses nesting a Collection inside itself), `delete_collections(ids)` (deletes nested Collections too and sends all their Bookmarks to Trash, from where they restore to Unsorted), `get_settings()` (Groups with their Collection ids; makes "My Collections" when there is none) and `set_groups(groups)` (the full list, matched by position; deleting a Group that holds a Collection fails, and the list cannot be empty). Nesting a top-level Collection clears its Group; moving a nested one to the top level puts it in the given Group, or the first. The adapter answers `collections/all`, `collection/:id` get, create, update and delete, bulk `DELETE collections`, and `PUT user` with `groups`; `GET user` carries the Groups. Raindrop's group "hidden" toggle is the Group's `collapsed`. Collection icons come from Hoardly's own set, emoji drawn as SVG images (`src/data/modules/icons.js`), searched in the app without a request; the icon picker's upload button is gone until file uploads exist. pgTAP covers each rule; the trash test uses a real Collection; CI also creates, nests, groups and deletes Collections through the adapter.

## Trash (#29, 2026-12-08)

Deleted Bookmarks go to Trash and come back out. A new migration adds `delete_bookmarks(selection)` (to Trash; Bookmarks already in Trash are deleted forever; returns how many changed), `restore_bookmarks(selection)` (back to the Bookmark's own Collection, or Unsorted when it had none) and `empty_trash()`. A selection is `{ids}` or `{space, search}` (select all). `list_bookmarks` gains the `trash` space; its space filter moves into `public.space_bookmarks`, shared with selections. Trash never empties itself. The adapter maps Trash to `-99`: it lists it, counts it in `user/stats` (the sidebar shows Trash only when it holds Bookmarks), answers `DELETE raindrop/:id`, bulk `DELETE raindrops/:id` and `DELETE collection/-99` (Empty Trash), and restores on `PUT raindrop/:id` with `removed: false` or a move to a Collection; `collectionId -99` never clears a Bookmark's Collection. The edit panel of a Bookmark in Trash gains a Restore button, a Bookmark shows Preview, Edit and Delete buttons on hover by default (`raindrops_buttons` was empty), and restore no longer forces Unsorted in the app. Until Collections exist, "Unsorted when the Collection is gone" relies on the Collections foreign key to clear `collection_id`. pgTAP covers each rule; CI also deletes, restores and empties Trash through the adapter.

## Core Bookmarks in Unsorted (#28, 2026-12-08)

The owner adds Bookmarks by URL and sees them in Unsorted, All and Favorites, and edits them in the side panel, which saves on blur. A new migration adds `public.bookmarks` (title, description, url, derived domain, cover_url, favicon_url, Markdown note up to 10,000 characters, favorite, content type, position, created_at, updated_at, collection_id null = Unsorted, deleted_at, remind_at, needs_details) and four `api` functions: `save_bookmarks(items)` (title defaults to the URL; needs_details is set), `list_bookmarks(space, search, sort, page, per_page)` for `unsorted`, `all`, `favorites` or a Collection id, newest or oldest first, `per_page` 50 by default and at most 200, with a `count` column holding the total, `get_bookmark(id)` and `update_bookmark(id, patch)`. Trash is never listed. `search` is accepted but ignored, and url_key and Collection foreign keys come with their own features. The adapter answers `raindrops/:id` (Unsorted `-1`, All `0`, Favorites from the `❤️` filter; sorts other than newest/oldest fall back to newest), `raindrop` and `raindrops` saves, `raindrop/:id` get and update, and `collection/:id/lastAction` with a constant; `collections/all` answers with no Collections and `user/stats` with the All and Unsorted counts, so the sidebar loads and the built-in spaces allow editing. The app no longer asks Raindrop to parse a page before or after saving: the `import/url/parse` calls on create, after create and after add-by-URL are gone, with the `manyReparseInplace` action. pgTAP covers save, list, paging limits, get, update and isolation between owners; CI also saves, lists and edits through the adapter against the local stack.

## Sign-in, 2FA and deploy (#27, 2026-12-08)

The owner signs in with Supabase email and password. The adapter answers Raindrop's sign-in endpoints with Supabase Auth: `auth/email/login`, `auth/tfa`, `auth/logout`, `user`, and `user/tfa` (turn TOTP on and off); supabase-js keeps the session in the browser and attaches its token to every call. `GET user` answers 401, and so lands on the sign-in screen, until a TOTP user has given the code. The sign-in and TOTP screens dispatch these actions instead of posting forms to Raindrop. Sign-up is off (config and screen gone), as are Google/Apple buttons, the forgot-password screens and recovery codes: a lost authenticator is reset in the Supabase dashboard. A new migration adds a restrictive `mfa` policy to the owner rule, so a TOTP user's rows stay closed over the API until the session is `aal2`. Removed `functions/`, the last Cloudflare server code. Cloudflare builds fail without `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. README gains the deploy steps. The app URL is now `https://hoardly-app.pages.dev` (`hoardly.pages.dev` was taken): links, CSP, `APP_DOMAIN`, the sign-in redirect allow-list and the extension homepage. CI's Supabase job also signs a user in and out and checks sign-up is refused.

## Supabase foundation and test harness (#26, 2026-12-04)

Added the Supabase project in `supabase/`: PostgREST exposes only the `api` schema; tables go in `public`. The first migration creates `api`, a health-check function `api.ping()`, and `public.add_owner_rule(table)`, which every table gets: `owner_id` defaulting to the signed-in user, RLS `owner_id = auth.uid()`, and grants to signed-in users only. pgTAP tests (`supabase test db`) check the owner rule and fail any `public` table that lacks it or a `bigint` identity `id`. `src/data/modules/adapter.js` routes Raindrop endpoints to supabase-js `rpc` calls and turns PostgREST errors into `ApiError`; `api.js` uses it for the endpoints it knows (only `ping` so far) and fetch for the rest. The build reads `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`, defaulting to a local `supabase start`. CI gains a `supabase` job that starts the stack, runs pgTAP, and runs the adapter against it, including a check that `public` can't be reached over HTTP. Added `@supabase/supabase-js`.

## Debrand to Hoardly (#25, 2026-12-04)

Replaced `src/assets/brand` with Hoardly's own logo (white H on an amber rounded square): icons, favicon, PWA and extension icons, social card; dropped the unused 64 and 512 px icons and the `raindrop_logo` icon. "Raindrop" / "Raindrop.io" became "Hoardly" in the 18 language files, page titles, PWA and extension manifests, and the settings sidebar. `src/config/links.js` now holds only the app URL, `https://hoardly.pages.dev`, which also feeds the CSP, the sign-in redirect allow-list and `APP_DOMAIN` (the base for relative links); every link to Raindrop's site, help center, blog, download page, terms and app stores is gone, with the help buttons that used them. Removed the extension's Raindrop welcome page (and the install hook that opened it), the `/legacy/4` redirect, Raindrop's issue templates, and the unused Safari Xcode project (`build/xcode`). Raindrop's UI icons and internal names (`raindrop`, `raindrops`) stay; the `api.raindrop.io` endpoint stays until the adapter replaces it.

## Remove Pro and dropped features (#24, 2026-12-04)

Deleted from the copied app everything Hoardly doesn't have. Pro and subscription: the settings page, upgrade dialog, sidebar banner and account-type line, and every Pro gate (Reminders now always work). Highlights: the item panel, extension highlighter, highlights filter, view option and import count. Sharing and collaborators: the collection Share dialog and header button, the join route, shared-collection icons and creator avatars. OAuth apps, with the whole Integrations settings page: what was left there was a list of third-party apps built for Raindrop's API. Personal tokens (#43) will bring the page back. Backups: the settings page and export's backup link (export now always lists its formats). AI: Ask, suggested Collections and Tags, and the AI settings. Also removed the permanent-copy tab ("web archive"), which only Pro had. Sentry, reCAPTCHA and Plausible analytics are gone, with their packages, CSP hosts and the `functions/pb` proxy. Webpack now also resolves nested `node_modules`, because downshift needs its own `tslib` 2 once Sentry's `tslib` 1 left.

## Import Raindrop app copy (#45, 2026-12-03)

Copied `raindropio/app` at commit `54c7ea43f21c27ac80bbcabbdfee6b2549c4fe24` (MIT) unchanged to the repo root in one commit. Then renamed `LICENSE.md` to `LICENSE` with Hoardly's copyright line added, restored Hoardly's `README.md` with dev commands, added Vitest and Prettier (set to Raindrop's style: single quotes, no semicolons, tabs) and formatted the whole repo once, added `npm run check` (format check, tests, web build) and `npm run check:fast` (formats changed files), set `.node-version` to 24, ignored `.env`, removed Raindrop's `deploy:prod` script, release workflow and `vercel.json`, and added the `check` CI workflow (runs `npm run check`, and fails a PR that leaves `NEWS.md` untouched).

## ADR: Hoardly's only API is Postgres functions (#21, 2026-12-03)

Added `docs/adr/0002-api-is-postgres-functions.md`, decided in "Hoardly API: shape and personal tokens" (#15): the app, the extension and scripts all call Postgres functions in a hidden `api` schema, tables are not exposed, and there is no API versioning.

## Add Personal token to glossary (#20, 2026-12-03)

Added Personal token to `GLOSSARY.md`: a revocable secret that lets the user's scripts use Hoardly, decided in "Hoardly API: shape and personal tokens" (#15).

## ADR: Hoardly is a copy of Raindrop's MIT web app (#19, 2026-12-02)

Added `docs/adr/0001-copy-raindrop-app.md`, decided in "Build fresh or start from Raindrop's MIT web app?" (#13): Hoardly copies `raindropio/app` once, rewrites only its API module as a Supabase adapter, keeps its toolchain for v1, and drops upstream merges.

## Add Unsorted, Trash, Reminder, Duplicate to glossary (#18, 2026-12-01)

Added Unsorted, Trash, Reminder and Duplicate to `GLOSSARY.md`, decided in "Data model for Bookmark, Collection, Tag, Note and Reminder" (#9).

## Add Group to glossary (#17, 2026-12-01)

Added Group to `GLOSSARY.md`: a named sidebar heading that holds top-level Collections, decided in "Cut the v1 feature list" (#8).

## Add core domain glossary (#16, 2026-12-01)

Filled `GLOSSARY.md` with Hoardly's core terms: Bookmark, Collection, Tag and Note.

## Configure agent skills (#1, 2026-12-01)

Added `docs/agents/` (GitHub issue tracker, default triage labels, single-context domain docs), linked them from the `## Agent skills` block in `CLAUDE.md`, and started `NEWS.md`.
