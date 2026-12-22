# Releases

How to version and tag a Hoardly release. A release is a tag on `main`; `NEWS.md` already logs every PR, so tags mark only releases.

## Version

- Tags are `vMAJOR.MINOR.PATCH` (`v1.1.0`). `v1.0` predates this and stays as is.
- One version covers the whole repo: web app, extension and Android app share `src/data` and the Supabase migrations, so a tag names one state of the database and of every client.
- Pick the bump from the largest change since the last tag:
  - **MAJOR**: a migration that breaks a client already installed (an older APK or extension calling a changed or removed `api.*` function), or a feature removed.
  - **MINOR**: a new feature.
  - **PATCH**: fixes only.

## Release label

Every pull request carries one label naming its bump: `release:major`, `release:minor`, `release:patch` or `release:none` (docs, CI, tooling). Set it when opening the PR (`gh pr create --label release:minor`); the `release-label` check fails without exactly one. A PR merged before the labels counts as `release:none`.

## Release PR

The `release` workflow (`.github/workflows/release.yml`, logic in `scripts/release.mjs`) runs on each push to `main`:

- It keeps one open PR, `Release X.Y.Z`, on branch `release/next`, rebuilt from `main` each time: the largest bump among the PRs since the last `vX.Y.Z` tag, ``## Release X.Y.Z (tag `vX.Y.Z`, date)`` at the top of `NEWS.md` listing them (and commits merged without a PR), `version` in `package.json` (the extension manifest reads it) and `mobile/package.json`, both lockfiles. No PR while every PR since the tag is `release:none`. Its body lists the migrations added since the tag.
- When `package.json` names a version with no tag yet (the release PR was just merged), it tags that commit `vX.Y.Z` (`Hoardly X.Y.Z`) and pushes the tag, which starts `android-release`. If it did not start, start it by hand: `gh workflow run android-release.yml --ref vX.Y.Z`.

The maintainer decides when to release by squash-merging the release PR; merging it means its migrations are applied to the hosted project. Edit its version or entry just before merging: the next merge to `main` rebuilds the branch. Release a coherent batch of work (an epic such as Android parity, offline or backups), not each PR. Never change `version` in another PR: it would be tagged.

Setup: repository secret `RELEASE_TOKEN`, a fine-grained personal access token for this repository only with Contents, Pull requests and Workflows read and write. The workflow pushes, tags and opens the PR with it, so the release PR's checks run like any PR's and the tag push starts `android-release`. With `GITHUB_TOKEN` instead, GitHub starts no workflow for its pushes and holds the PR's checks for approval.

## Android build

The tag runs `android-release` (pushed by hand, or started by the `release` workflow): it builds the APK (`arm64-v8a`) and creates the tag's GitHub Release with `hoardly-X.Y.Z.apk` and this release's `NEWS.md` section as notes; a `X.0.0` release adds a line that older installs may stop working until updated. The APK's `versionName` is the tag's version; its `versionCode` is the run number, which only grows (Android refuses a lower one). A run by hand is a test build, `X.Y.Z-dev.<run>`, left as the run's artifact.

To try a release's APK before tagging it, push a pre-release tag such as `v1.2.0-rc.1` (no release commit needed): its GitHub Release is marked pre-release. Done when the tag's Release lists the APK.
