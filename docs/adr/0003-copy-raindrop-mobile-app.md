# Hoardly's Android app is a copy of Raindrop's MIT mobile app on the root src/data

Hoardly's Android app starts as a one-off copy of `raindropio/mobile` at commit `5ca8259dfa09ae889dad2a4304b7e128c5acfc56` (MIT, React Native, Android only), placed in `mobile/` the same way ADR 0001 copied the web app (it landed on `main` squashed with the first changes, in `e9d8bfb`). Raindrop's mobile app carries its own copy of the web app's `src/data`; ours leaves that folder out and uses the repo root's `src/data` directly, adapter included, so the phone, the web app and the extension make the same calls to the same `api` functions (ADR 0002) and there is no second copy to drift.

## Considered Options

- **Keep the app's own `src/data` copy** (as Raindrop does). Rejected: Hoardly's `src/data` has diverged from Raindrop's (the adapter, removed features), so a second copy would need every change made twice.
- **A separate repository for the app.** Rejected: the shared `src/data` would have to be published or vendored.
- **Expo, or a rewrite in TypeScript.** Rejected for the same reason as in ADR 0001: no porting while copying.

## Consequences

- **Fixed import point, no upstream merges.** Later `raindropio/mobile` commits are not taken. Code is deleted freely, as in ADR 0001; internal names stay Raindrop's (`raindrop`, the `io.raindrop.raindropio` Kotlin package), only text users see is debranded. The application id is `app.hoardly` and the deep link scheme `hoardly://`.
- **Shared root `src/data`.** Metro watches the root `src` and resolves packages only from `mobile/node_modules` (the web app keeps React 17 and redux 4 in its own); Babel aliases `data` to `../src/data`. `src/data` must stay free of web-only and React-version-specific imports. Its one target-specific import, `~target/extension/browser` in the Supabase client, resolves on mobile to `mobile/src/modules/browser.js`, which keeps the session in MMKV.
- **Config** comes from `mobile/.env` with the web build's names, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`, inlined by Babel as `process.env.*`; empty means a local `supabase start` seen from the emulator.
- **Toolchain kept as imported:** React Native 0.88, React 19, React Navigation 7, styled-components, plain JS, Jest (React Native's runner) for the app's tests next to the root's Vitest.
- **Licence:** Raindrop mobile's copyright line joins the root `LICENSE`. That line reads "Rocket.Chat Technologies Corp.", copied word for word from `raindropio/mobile`'s own LICENSE (likely left over from a template Raindrop started from); it stays because MIT requires the copied code's notice to be kept.
