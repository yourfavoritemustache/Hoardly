# Stack for a fast web app and Chrome extension on Supabase

Research for #4 (part of map #2). Checked 2026-12-01 against official docs.

## Recommendation

**Vite + React + TypeScript single-page app, deployed as static assets on Cloudflare Workers. It talks straight to Supabase with `supabase-js`, and Row Level Security does the access control. The Chrome extension is built with WXT (React module) and shares code through an npm-workspaces monorepo.**

| Layer | Pick |
|---|---|
| Language | TypeScript |
| Web UI | React + Vite (SPA, no server rendering) |
| Routing / data cache | TanStack Router + TanStack Query (or React Router in SPA mode) |
| Hosting | Cloudflare Workers Static Assets, `not_found_handling: "single-page-application"`, built with `@cloudflare/vite-plugin` |
| Backend | Supabase: Postgres + RLS, Auth, Storage, pg_cron. SQL migrations in `supabase/migrations/` |
| Extension | WXT + `@wxt-dev/module-react`, MV3 |
| Repo layout | `apps/web`, `apps/extension`, `packages/shared` (Supabase client factory, generated DB types, queries, UI components) |

## Why

1. **Fast load, fast UI.** Static assets on Workers are served from Cloudflare's edge, and "Requests to static assets are free and unlimited" [CF billing]. SPA routes "do not go to the Worker, and are thus free" [CF React]. Hoardly is a single-user app behind a login, so server rendering brings no SEO gain. After the first load, every navigation is client-side, and a query cache makes revisited views instant (judgement).
2. **Workers, not Pages.** Cloudflare's Pages-to-Workers guide says "Workers has a broader set of features available". The Vite plugin, Cron Triggers, Workers Logs and gradual deployments are Workers-only [CF migrate]. The only Pages-only item is custom domains outside Cloudflare zones [CF migrate].
3. **Portable to self-hosted Supabase.** With no app server, the only backend is Supabase. The self-hosted Docker stack includes Auth, PostgREST, Realtime, Storage, Postgres, Edge Runtime and Supavisor [SB docker]. The features missing self-hosted (branching, managed backups/PITR, ETL, Management API, analytics/vector buckets) are not ones this stack uses [SB self-host]. Migrating means changing the URL and anon key, then replaying the SQL migrations.
4. **No SSR auth complexity.** `@supabase/ssr` exists because "SSR with Supabase requires cookie-based session storage" [SB SSR]. A browser-only client avoids cookies, server middleware and the Workers runtime quirks that come with them. The browser client is enough [SB SSR].
5. **The extension shares the client.** `createClient` takes a custom `auth.storage` object with `getItem`/`setItem`/`removeItem` [SB init]. The extension passes a `chrome.storage.local` adapter and otherwise reuses the same `packages/shared` code. The extension logs in with email/password in its popup. That fits single user with sign-up disabled.
6. **WXT is the maintained choice.** WXT is "fully maintained", has HMR for all frameworks and produces MV3 builds and ZIPs with automated publishing. Plasmo "appears to be in maintenance mode with little to no maintainers" [WXT compare; WXT wrote this page, but the maintenance gap is the deciding point]. WXT has a first-party React module and takes framework support from Vite plugins: "WXT supports any framework with a Vite plugin" [WXT frameworks], so web and extension share one toolchain.
7. **Agents write it well.** React, Vite, TanStack Query and supabase-js are the most common choices in their categories (judgement). Each is a plain library with no framework-specific server conventions for the owner to learn.

## Runner-up: TanStack Start (or React Router framework mode) with SSR on Workers

Both have official Workers guides, and the Cloudflare Vite plugin supports SSR for them [CF guides; CF vite]. They lost because:

- They need `@supabase/ssr` cookie handling and a server Worker on every request. That adds moving parts and cost for no gain on a logged-in single-user app.
- The extension can't use server rendering, so code sharing is worse than SPA-to-extension.
- Server code ties the app more closely to Workers. The pure-static SPA can move to any host.

Next.js was ruled out. On Workers it runs through vinext, which is beta, has partial image optimisation and mostly-supported `next/*` imports. OpenNext is now only a fallback [CF Next.js].

## Portability rules this stack implies

- No Supabase Edge Functions in v1. Background jobs such as reminders and the duplicate finder go in SQL functions + pg_cron. Edge Runtime does exist self-hosted [SB docker], but it is not on the map's allowed list.
- No Workers bindings (KV, D1, R2) for app data. All data stays in Supabase.
- Generate DB types with `supabase gen types typescript` into `packages/shared`.

## Open questions for later tickets

- TanStack Router vs React Router (SPA mode): either works. Pick it in the UI ticket.
- Extension auth: separate login in the popup vs passing the web session along. Separate login is simpler.

## Sources

- [CF migrate] https://developers.cloudflare.com/workers/static-assets/migration-guides/migrate-from-pages/
- [CF React] https://developers.cloudflare.com/workers/framework-guides/web-apps/react/
- [CF billing] https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/
- [CF guides] https://developers.cloudflare.com/workers/framework-guides/
- [CF vite] https://developers.cloudflare.com/workers/vite-plugin/
- [CF Next.js] https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/
- [SB self-host] https://supabase.com/docs/guides/self-hosting
- [SB docker] https://supabase.com/docs/guides/self-hosting/docker
- [SB SSR] https://supabase.com/docs/guides/auth/server-side/creating-a-client
- [SB init] https://supabase.com/docs/reference/javascript/initializing
- [WXT compare] https://wxt.dev/guide/resources/compare.html
- [WXT frameworks] https://wxt.dev/guide/essentials/frontend-frameworks.html
- [TanStack Query] https://tanstack.com/query/latest/docs/framework/react/overview
