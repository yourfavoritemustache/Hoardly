# Releases

How to version and tag a Hoardly release. A release is a tag on `main`; `NEWS.md` already logs every PR, so tags mark only releases.

## Version

- Tags are `vMAJOR.MINOR.PATCH` (`v1.1.0`). `v1.0` predates this and stays as is.
- One version covers the whole repo: web app, extension and Android app share `src/data` and the Supabase migrations, so a tag names one state of the database and of every client.
- Pick the bump from the largest change since the last tag:
  - **MAJOR**: a migration that breaks a client already installed (an older APK or extension calling a changed or removed `api.*` function), or a feature removed.
  - **MINOR**: a new feature.
  - **PATCH**: fixes only.

## Release commit

One pull request, squash-merged; the tag points at its commit on `main`:

1. Add ``## Release X.Y.Z (tag `vX.Y.Z`, YYYY-MM-DD)`` at the top of `NEWS.md`, naming what it holds and any commit merged without a PR (see the Release 1.0 entry).
2. Set `version` to `X.Y.Z` in `package.json` (the extension manifest reads it) and in `mobile/package.json`, then run `npm install --package-lock-only --ignore-scripts` in the root and in `mobile/` so both lockfiles match.
3. Once merged, pull `main` and tag the squash commit annotated: `git tag -a vX.Y.Z -m "Hoardly X.Y.Z"`, then push the tag. Done when `git rev-parse vX.Y.Z^{commit}` equals `origin/main` at the merge.

Tag only once that release's migrations are applied to the hosted project. Tag a coherent batch of work (an epic such as Android parity, offline or backups), not each PR.

## Android build

Pushing the tag runs `android-release`: it builds the APK (`arm64-v8a`) and creates the tag's GitHub Release with `hoardly-X.Y.Z.apk` and this release's `NEWS.md` section as notes; a `X.0.0` release adds a line that older installs may stop working until updated. The APK's `versionName` is the tag's version; its `versionCode` is the run number, which only grows (Android refuses a lower one). A run by hand is a test build, `X.Y.Z-dev.<run>`, left as the run's artifact.

To try a release's APK before tagging it, push a pre-release tag such as `v1.2.0-rc.1` (no release commit needed): its GitHub Release is marked pre-release. Done when the tag's Release lists the APK.
