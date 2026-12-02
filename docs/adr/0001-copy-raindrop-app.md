# Hoardly is a copy of Raindrop's MIT web app on a Supabase backend

Hoardly starts as a one-off copy of `raindropio/app` at commit `54c7ea43f21c27ac80bbcabbdfee6b2549c4fe24` (MIT), placed at the repo root in a single import commit. The goal is to reuse as much of its UI and extension as possible instead of rebuilding them. Every server call in that code goes through one module, `src/data/modules/api.js`, and we rewrite only that module: it becomes a browser-side adapter that turns Raindrop's REST endpoints into supabase-js calls to Hoardly's Postgres functions, and turns the results back into Raindrop's JSON shape. Reducers, sagas and components stay as they are.

## Considered Options

- **Build fresh on Vite + React + TS + TanStack + WXT** (the earlier stack decision). Rejected: it means re-implementing a UI and extension that already exist under MIT.
- **Rewrite the sagas to call supabase-js directly.** Rejected: it touches far more files than one adapter module.
- **A Raindrop-shaped REST server on a Cloudflare Worker.** Rejected: it adds a server process and breaks the rule that Cloudflare only serves static files.

## Consequences

- **No upstream merges.** Hoardly is independent of Raindrop from the import on, so code can be deleted freely: Pro and subscription, highlights, sharing, OAuth apps, backups, AI, Sentry, reCAPTCHA and Raindrop analytics are all removed.
- **Toolchain kept for v1:** plain JS, React 17, webpack + Babel, Redux + redux-saga, Stylus. Modernising (TS, Vite) is a later effort, so agents don't port and rewrite at the same time.
- **Internal code names stay Raindrop's** (`raindrop`, `raindrops`). Only text users see is debranded: `src/assets/brand` is replaced with Hoardly's own brand assets, "Raindrop" is replaced in the language files, and raindrop.io links are removed. Raindrop's UI icons are kept.
- **The adapter translates between our data model and Raindrop's shapes.** For example, `_id`, Unsorted as collection `-1` and Trash as `-99` map onto our own tables. The database keeps our model and is never reshaped to mirror Raindrop's JSON.
- **The Chrome extension is Raindrop's extension build**, using the same adapter. Raindrop signs in with cookies, so the adapter attaches the Supabase sign-in token itself and the extension keeps its session in browser storage.
- **Sign-in is Supabase email + password**, with optional TOTP 2FA and sign-up disabled. This replaces Raindrop's sign-in screens.
- **Licence:** one root MIT `LICENSE` holds both Raindrop's copyright line and Hoardly's.
