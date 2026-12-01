# Raindrop walkthrough (free account, web app 5.8.7)

Guided walkthrough of the owner's free Raindrop account on 2026-12-01, driven through Claude in Chrome. Screenshots show real bookmarks, so they stay on the owner's disk (`~/Documents/hoardly-raindrop-walkthrough/`, 25 files, named `NN-<screen>.jpg` below), not in this public repo.

## Layout

- **Two panes.** Left sidebar (`#f6f5f4`), main list on the right. Opening a bookmark's edit panel adds a **third pane** on the right; the list shrinks to a narrow column (`13-edit-panel`). URL becomes `/my/<collectionId>/item/<bookmarkId>/edit`.
- **Sidebar, top to bottom:** account button (menu: Settings, Browser extension, Download app, Help, Blog, What's new, Log out; `08`), `+` Create collection (Shift+click: nested), then system Collections **All bookmarks / Unsorted / Trash** with counts, then **groups** (the default group is "Collections"), each holding the Collection tree. A Pro upsell card sits pinned at the bottom.
- **Counts** show only a Collection's own Bookmarks; a parent with no direct Bookmarks shows no number.
- **Header:** search box with a filter dropdown, `Ask` (AI, Pro), `+ Add` split button (dropdown: Upload file; `09`). Under it, a collection title row with Sort, View, and Export (All bookmarks) or Share and `…` (a real Collection).

## Groups (not in the API docs research)

The sidebar's "Collections" heading is a **group**. Its menu (`12`): Select all, Create collection, Collapse all collections, Sort all collections by name, Delete all empty collections, Create group, Rename, Hide group, Delete group. Groups are a layer above top-level Collections.

## Views (`22`–`23`, `00`–`05`)

- The menu names the four views **List, Cards, Headlines, Moodboard** ("Cards" in the UI = "Grid" in the API docs).
- The view is **per Collection**, with "Apply to all". A default view is in Settings.
- Each view has its own "Show in …" checkboxes: Cover (Icon in Headlines), Title, Note, Description, Highlights, Tags, Bookmark info. List adds Cover position left/right; Cards and Moodboard add a Cover size slider.
- Hovering a row/card shows a select checkbox plus buttons: open in new tab, tags (`#`), Edit, delete. Settings > Buttons chooses which buttons appear.
- Bookmark info line: Collection icon + name · type icon + domain · relative date ("4:02 PM", "Nov 30").

## Sort and search

- **Sort** (`06`): By date ↑/↓, By name A–Z/Z–A, Sites A–Z/Z–A; Collections also offer **Manual**.
- **Search** (`07`): focusing it opens suggested filters with counts (Tag, Notes, Highlights, Type, Date of creation, In title/description, In URL, Without tags) and recent searches. A `-` before a condition excludes it. **Ctrl+F** focuses the app search.

## Menus

- **Bookmark right-click** (`11`): Open in new tab, Copy link to clipboard, Ask, Preview, Open web archive, Select, Add to favorites, Refresh preview, Edit, Delete.
- **Collection right-click** (`10`): Open all bookmarks, Create nested collection, Select, Rename, Change icon, Share, Delete. Deleting an empty Collection asks for no confirmation and shows "Collection deleted / Or nothing found".

## Edit panel (`13`–`17`)

- Tabs: **Edit, Ask, Preview, Web, Web archive** (Web archive and Ask are Pro; `15`). The panel can be expanded or closed, and has an open-in-new-tab button.
- Edit fields: cover thumbnail + title + description (excerpt) in the head, **Note** (multi-line, Markdown toggle), **Collection** picker showing the path (`Parent / Child`), **Tags** input, **URL**, then favourite (heart) and reminder (bell) toggles, "Saved <date>", Delete.
- No Save button: edits apply as you type.
- Collection picker (`17`) is a modal: "Find or create new collection…" search over the full tree, including Unsorted and Trash.
- **Reminder bell on free opens the Go Pro modal** (`16`), so the reminder UI can't be seen on this account. The modal lists Pro features: suggested collections/tags, full-text search, web archive, annotations, reminders, duplicate & broken links checker, daily backups.

## Creating and empty states

- New Collection is **inline in the sidebar**: a text field at the top of the tree, Enter to create (`20`). The new Collection opens immediately.
- **Empty Collection** (`21`): "No bookmarks / Add a link or drop a file here." plus "Install browser extension" and "Import bookmarks" buttons.

## Settings

- **App** (`18`): Language; Theme (light, dark, auto, sunset); Large font; Default view mode; Click on a bookmark (Preview / …); Buttons shown on hover; Search sort by relevance; Sort tags by name or count; Broken links mode; Nested collections "Old view"; AI toggles.
- Other pages: Account, Subscription, Import (html, csv, enex, txt), Integrations, Backups, 2FA, Help.
- **Export** in the header (`19`) only points to Backups ("Get backup") and "Download uploaded files". **Backups** (free) are manual: "Create new" builds a backup in the background (about a minute here), then each backup row offers HTML and CSV. Automatic daily and cloud backups (Dropbox/GDrive/OneDrive) are Pro.

## Palette (from the app's CSS custom properties)

| Token               | Light              | Night                 | Sunset            |
| ------------------- | ------------------ | --------------------- | ----------------- |
| background          | `hsl(0,0%,100%)`   | `hsl(228,3%,17%)`     | `hsl(43,60%,94%)` |
| sidebar background  | `#f6f5f4`          | `#232325`             | `#f6eeda`         |
| hover background    | `rgba(0,0,0,.05)`  | `hsla(0,0%,100%,.07)` | –                 |
| active background   | `#e6e6e6`          | `#36373a`             | `#ede3c9`         |
| disabled background | `#e0e0e0`          | `#28282a`             | `#e8d4a1`         |
| accent              | `hsl(207,80%,49%)` | `hsl(40,52%,71%)`     | –                 |
| primary text        | `#4d4d4d`          | `#cacbce`             | `#625d50`         |
| secondary text      | `grey`             | `#96979c`             | `#8c8573`         |
| disabled text       | `rgba(0,0,0,.3)`   | `hsla(0,0%,100%,.4)`  | –                 |
| danger              | `#e52e1b`          | `#ff6c5d`             | –                 |

"–" = inherits light. Shared semantic colours: success `#0ab963`, important `#f44336`, highlights `#975da8`, reminder `#e48748`, note `#dfa813`, article `#ec8122`, audio `#975da8`, document `#6a7c93`, book `#a2845e`, image `#1aa051`, video `#625ac3`, broken `#e75d7b`, duplicate `#14a2a1`, tag/filter `#8791a1`. Status backgrounds: warning `#fff3cd`, danger `#f8d7da`, success `#cef1de`. Shadows `rgba(0,0,0,.13)` / `.1` (white on night); 1px, or .5px on hi-DPI. Sizes are rem-based: header `1.2rem`, list item `.8rem`, button `.7rem`, icon `.5rem`, border radius `.1rem`.

## Export formats, checked against a real export

The export held 2,381 Bookmarks and 189 folders. Checked against [import-formats research](https://github.com/yourfavoritemustache/Hoardly/issues/5):

- **Confirmed:** CSV columns `id,title,note,excerpt,url,folder,tags,created,cover,highlights,favorite`. `created` is ISO-8601 UTC with ms. `tags` are joined with `", "`. `favorite` is `true`/`false`. `highlights` are prefixed `Highlight:`. Notes keep newlines. HTML `<A>` carries `HREF, ADD_DATE, LAST_MODIFIED, TAGS, DATA-COVER, DATA-IMPORTANT`. `<H3>` carries `ADD_DATE, LAST_MODIFIED`. `<DD>` holds the Note, then Highlights as `<blockquote ADD_DATE COLOR>`.
- **HTML does not carry the excerpt.** No `DESCRIPTION` attribute is written (its embedded CSS styles `a[description]`, but none appear). Excerpt-only Bookmarks get no `<DD>`. The excerpt exists only in CSV.
- **Empty Collections are absent from both files.** A Collection with no Bookmarks anywhere below it is dropped. A parent with no direct Bookmarks still appears in HTML as an `<H3>` wrapping its children, and in CSV only inside child paths.
- **The CSV `folder` path is ambiguous.** It joins names with `" / "`, and a Collection's own name can contain `" / "` (the owner has one). `A / B` can mean one Collection or a nested pair. Only HTML nesting is unambiguous, which confirms CSV + HTML for full fidelity: HTML for the tree, CSV for excerpt and ids.
- **Unsorted** is a top-level `<H3>Unsorted</H3>` (`ADD_DATE="0"`) in HTML and folder `Unsorted` in CSV. **Trash is not exported.**
- Not exported: groups, Collection icons, view and sort settings, Highlight colour (`COLOR="undefined"` in HTML).

## Pro features in v1 scope (from official docs)

The free account can't show these, so this comes from [help.raindrop.io/reminders](https://help.raindrop.io/reminders.md), [help.raindrop.io/duplicates](https://help.raindrop.io/duplicates.md) and the [raindrops API](https://developer.raindrop.io/v1/raindrops.md), read 2026-12-01.

**Reminders**

- **Set:** in the web edit panel or the extension popup, click the bell and pick a date and time. In the popup, Save a new Bookmark, or just close the window for one that's already saved. The bell sits next to the favourite heart in both forms (`13`, `24`).
- **Find:** a **"Reminder" filter** in the sidebar/search filters lists Bookmarks with active reminders.
- **Fires:** as a push notification if the mobile app is installed, otherwise email, at the picked time in the user's **local timezone**. One-time only; no recurring.
- **API:** `reminder: { data: "YYYY-MM-DDTHH:mm:ss.sssZ" }` (UTC).
- **Not documented:** the picker's presets or layout, how a set reminder shows on a Bookmark, the email or push wording, what happens after it fires (cleared or kept), editing or removing one, snooze, limits.

**Duplicate finder**

- **Open:** a **"Duplicates" filter** in the sidebar/search filters. Applied from All bookmarks, it scans the whole library.
- **Shows:** only the extra copies, never the original, so deleting everything listed loses nothing.
- **Act:** the usual bulk selection (hover checkbox or Select all, then Delete in the toolbar). There's no dedicated action.
- **Match:** exact URL after stripping protocol (http/https), `www`, trailing slash, tracking query params and the hash fragment. Titles and content are ignored.
- **Not documented:** which copy counts as the original, the full list of tracking params, case sensitivity, whether detection is live or scheduled.

Hoardly has to design the undocumented parts itself; they aren't parity gaps.

## Not covered

- **Reminders UI:** Pro-gated on a free account. See the docs summary above.
- **Keyboard shortcuts:** the app shows no shortcut list. Only Ctrl+F (search) and Shift+click `+` (nested Collection) were found. The full set can be read from the MIT `raindropio/app` source when building.
- **Drag and drop:** not exercised, to avoid moving the owner's real Bookmarks. The help-center behaviour is in the feature-list research.

## Extension popup (`24-extension-popup`, captured by the owner)

- It opens from the toolbar icon as a ~600px-wide panel titled **New** (the page isn't saved yet). The header has the logo, Ask (AI sparkle), search, and the account menu.
- It's the **same form as the app's edit panel**. Cover thumbnail (with a dropdown to change it), title and description come from the page. Below them: Note (Markdown `M↓` badge), Collection (default **Unsorted**), Tags, URL (the tab's URL), favourite and reminder toggles.
- Unlike the edit panel, it has an explicit blue **Save** button. The footer also has **Highlights** (mark passages on the page) and **Tabs** (save the open tabs).
