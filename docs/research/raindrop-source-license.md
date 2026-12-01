# Is Raindrop's source public, and under what license?

Research for [#6](https://github.com/yourfavoritemustache/Hoardly/issues/6) (map [#2](https://github.com/yourfavoritemustache/Hoardly/issues/2)). Checked 2026-12-01 against the GitHub API for the [`raindropio`](https://github.com/raindropio) org and the files in those repos. This is a summary of what the licenses and terms say. It is not legal advice.

## Answer

Yes. Most of Raindrop is public on GitHub. The web app and browser extensions ([`raindropio/app`](https://github.com/raindropio/app)) are under the **MIT** license. MIT lets Hoardly read, copy, modify and redistribute the code, as long as we keep the copyright and permission notice. Several repos have no license, and those are "all rights reserved" by default: we may read them but not copy them. No license grants any trademark rights. The terms of service and API terms separately forbid building a replacement for Raindrop **using the API or Raindrop data**.

## Repos in the `raindropio` org

From `gh api orgs/raindropio/repos`. The license is GitHub's detected SPDX id, checked against each repo's LICENSE file.

| Repo                                                                       | What it is                                                                                                                                 | License                                                                            | Copyright line                                               |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| [app](https://github.com/raindropio/app)                                   | "Mono repo for Raindrop.io web app, browser extension and desktop app" ([README](https://github.com/raindropio/app/blob/master/README.md)) | MIT ([LICENSE.md](https://github.com/raindropio/app/blob/master/LICENSE.md))       | 2024 Rustem Mussabekov                                       |
| [android](https://github.com/raindropio/android)                           | Android app (React Native). Its `data` Redux store is "shared with the Raindrop.io web app"                                                | MIT ([LICENSE](https://github.com/raindropio/android/blob/master/LICENSE))         | 2015-2018 Rocket.Chat Technologies Corp. (see uncertainty 2) |
| [highlight](https://github.com/raindropio/highlight)                       | Highlighting library                                                                                                                       | MIT ([LICENSE.md](https://github.com/raindropio/highlight/blob/master/LICENSE.md)) | 2024 Rustem Mussabekov                                       |
| [skills](https://github.com/raindropio/skills)                             | (no description)                                                                                                                           | MIT ([LICENSE](https://github.com/raindropio/skills/blob/main/LICENSE))            | 2026 Rustem Mussabekov                                       |
| [desktop](https://github.com/raindropio/desktop)                           | Electron desktop shell (wraps `webapp` as a submodule)                                                                                     | No LICENSE file. `package.json` says `"license": "MIT"`                            | n/a                                                          |
| [ios](https://github.com/raindropio/ios)                                   | SwiftUI iOS/iPadOS app                                                                                                                     | **None**                                                                           | n/a                                                          |
| [pages](https://github.com/raindropio/pages)                               | Public pages at `<username>.raindrop.page`                                                                                                 | **None** (`package.json` has no license field)                                     | n/a                                                          |
| [developer-site](https://github.com/raindropio/developer-site)             | API docs (developer.raindrop.io), including the [API terms](https://github.com/raindropio/developer-site/blob/master/terms.md)             | **None**                                                                           | n/a                                                          |
| [help](https://github.com/raindropio/help)                                 | Help centre (help.raindrop.io), including the [Terms of Service](https://github.com/raindropio/help/blob/master/terms.mdx)                 | **None**                                                                           | n/a                                                          |
| [old-chrome-extension](https://github.com/raindropio/old-chrome-extension) | Archived 2015 extension                                                                                                                    | **None**                                                                           | n/a                                                          |

## What Hoardly may do

### MIT repos (app, android, highlight, skills)

The [MIT text](https://github.com/raindropio/app/blob/master/LICENSE.md) grants the right "to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software". Its one condition: "The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software."

- **Read:** yes, freely.
- **Reuse code:** allowed. Any file or substantial portion we copy must carry `Copyright (c) 2024 Rustem Mussabekov` and the MIT notice (for example in a `THIRD_PARTY_NOTICES` file or a header on the copied file).
- **Icons:** `app/src/assets/icons/` holds about 199 SVGs. They sit inside the MIT repo with no separate license file and no attribution comments (`add.svg` is a bare polygon), so on the face of the repo they are covered by MIT. We found no evidence that they come from a third-party icon set, but we did not audit all 199.
- **Colour palette and themes:** the code that defines them is MIT (for example `src/co/screen/basic/themes.module.css`, `src/data/helpers/colors.js`). Copyright does not generally cover a handful of colour values. The bigger risk is trade dress: looking confusingly like Raindrop. See below.

### Unlicensed repos (ios, pages, developer-site, help, old-chrome-extension; desktop is unclear)

With no license file, the default is all rights reserved. GitHub's ToS lets anyone view and fork public repos on GitHub, but grants no right to reuse the code elsewhere. **Read for understanding only. Do not copy code or text.** That includes the API docs prose in `developer-site`.

## What Hoardly must avoid

1. **Brand and logo.** MIT is a copyright license and says nothing about trademarks. `app/src/assets/brand/` (favicon, `icon_*.png`, `icon_raw.svg`, `og.png`) and the Xcode `Brand.imageset` / `AppIcon` are Raindrop's identity. Even though the files sit in an MIT repo, using them, or the name "Raindrop", in Hoardly's branding risks trademark or passing-off claims. **Do not ship them.** Use them only for nominative references ("import from Raindrop").
2. **Look-alike trade dress.** Copying the overall look closely (logo shapes, signature accent colour, layout) so that users could mistake Hoardly for Raindrop carries the same risk. MIT does not cover it.
3. **API and data terms.** The [API terms](https://github.com/raindropio/developer-site/blob/master/terms.md) say: "do not use the API, or any Raindrop.io data, to build ... A website that replicates or replaces raindrop.io", and allow commercial use only for apps that do not "harm, compete with or replace Raindrop.io". They add: "the onus is on you to contact me and inquire whether your use of the API is permitted." For Hoardly this matters for any feature that **calls the Raindrop API**, such as a live import or sync. It does not limit reuse of MIT code. Importing a user's own export file does not go through the API; whether the terms reach that case is unclear (uncertainty 3).
4. **The ToS "no copy" clause.** The [ToS, General Conditions 5](https://github.com/raindropio/help/blob/master/terms.mdx) says: "You agree not to reproduce, duplicate, copy, sell, resell or exploit any portion of the Service ... without the express written permission." This binds Raindrop _account holders_, and it covers "the Service" (the hosted site), not MIT-licensed source. It shows the owner's attitude, though, and anyone on the team with a Raindrop account is bound by it.

## Uncertainty

1. **Desktop license.** The `desktop` repo has no LICENSE file, but its `package.json` declares MIT. A `package.json` field is weaker evidence than a license file. Treat the repo as unlicensed unless we confirm otherwise.
2. **Android copyright line.** The Android LICENSE names Rocket.Chat Technologies Corp. (2015-2018). That suggests the file was carried over from a template or an earlier fork, not written for this app. The grant is still MIT, but who holds the copyright is murky. Prefer reusing `app`, where the shared `data` store also lives.
3. **Export file import.** It is unclear whether "any Raindrop.io data" in the API terms reaches a user importing their own exported file. The ToS says users keep their content ("Your profile and materials uploaded remain yours", Copyright and Content Ownership 1), which supports import from an export file, but this is our interpretation, not stated terms.
4. **Trademark registration.** We did not check whether "Raindrop.io" or its logo is a registered trademark. The advice to avoid the brand holds either way, because unregistered marks and passing-off claims also exist.
5. **Licenses change.** Repos and terms can change ("Raindrop.io reserves the right to update and change these terms at any time without notice"). This is a snapshot from 2026-12-01. If we copy code, pin the commit we copied from.
6. **Third-party assets in `app`.** We did not audit `app`'s bundled dependencies, or check every icon for third-party origin. Anything copied should be traced to its own license.
