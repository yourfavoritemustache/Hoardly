# Raindrop feature list (from public docs)

Research for #3 (map #2). Sources: Raindrop help center (`help.raindrop.io`) and REST API docs (`developer.raindrop.io`), read 2026-12-01 via their `.md` page versions. No app code inspected.

Terms follow `GLOSSARY.md`: **Bookmark** (Raindrop/API: "raindrop"), **Collection**, **Tag**, **Highlight**, **Note**. Raindrop calls a note on a Highlight an "annotation"; written here as **Highlight note**.

Plan key: **Free**, **Pro**, or **Free (limit)**. Source key: `H:` = `https://help.raindrop.io/<page>.md`, `A:` = `https://developer.raindrop.io/v1/<page>.md`.

## Plan summary

Free vs Pro table from H:limitations and H:premium-features.

| Feature | Free | Pro |
| - | - | - |
| Bookmarks, Collections, Tags, devices, collaborators | Unlimited | Unlimited |
| Highlights | Unlimited (max 100 per Bookmark) | Same |
| Highlight notes | No | Yes |
| File uploads | 100 MB/month, 100 MB per file | 10 GB/month, 300 MB per file |
| Reminders | No | Yes |
| Full-text search (page content, PDF/EPUB, YouTube transcripts) | No | Yes |
| Web archive (permanent copy) | No | Yes |
| Broken link checker | No | Yes |
| Duplicate finder | No | Yes |
| Automatic daily backups | No | Yes |
| AI assistant (Stella) | No | Yes (out of scope for Hoardly v1) |
| Collaboration (members) | Yes | Yes |

Downgrade (H:premium-features): data kept; automatic backups stop; uploads drop to Free quota; web archive copies become inaccessible and are deleted after about a month; full-text search stops.

## Bookmarks

Sources: H:bookmarks, A:raindrops, A:raindrops/single, A:raindrops/multiple.

- **Free.** Save via extension, web "+ Add" (paste URL), mobile share sheet, or bookmarklet (`app.raindrop.io/add?link=…&title=…`).
- Title, description, thumbnail and content type are extracted automatically. Types: `link`, `article`, `image`, `video`, `document`, `audio` (A:raindrops); help filters also list Book.
- Edit: title, description (API `excerpt`), cover, Note, Collection, Tags, reminder, favorite (API `important`).
- Field limits (A:raindrops): title 1000 chars, description 10000, Note 10000.
- A Bookmark lives in exactly one Collection. To have it in two, save the URL again; that creates a separate copy.
- No Collection picked: goes to **Unsorted** (system Collection id `-1`).
- Delete moves to **Trash** (system id `-99`). Trash works like a Collection: browse, drag out to restore, drag in to delete. Deleting from Trash is permanent (A:raindrops/single). Trash Bookmarks are excluded from search and filters, and are not web-archived.
- Sorting: newest first by default; by name; manual drag order. API sorts: `-created` (default), `created`, `score` (search only), `-sort` (manual), `title`, `-title`, `domain`, `-domain`. Default sort is a user setting.
- "Refresh preview" re-extracts metadata (API `pleaseParse`).
- Files: uploaded files are Bookmarks (domain `raindrop.io`, `file` object). Supported: images jpeg/gif/png/webp/heic, video mp4/mov/wmv/webm, audio mp3/wav/aiff/flac, epub, pdf/md/txt (H:files). Quota hit: new uploads blocked until next cycle, existing files kept. Files cannot be replaced, only deleted and re-uploaded. Not in account backup; download as ZIP export.
- Reader view ("Preview"): clean article view for articles, videos, PDFs, EPUBs, images; theme, font, size settings. Article text saved at creation time so it survives the original page going away. Paywalled pages are not parsed (H:articles). **Free.**
- API: create up to 100 Bookmarks per batch call; `perpage` max 50.

## Collections (incl. nesting)

Sources: H:collections, A:collections, A:collections/methods, A:collections/nested-structure, A:collections/covers-icons.

- **Free**, unlimited.
- Each Collection has its own icon (pick from 10,000+ icons or upload PNG/GIF/JPEG cover) and its own view settings.
- **Nesting:** drag a Collection onto another, or "Create nested collection". Un-nest by dragging to empty sidebar space. Collapse/expand per parent; "Collapse all"; "Sort all collections by name". API stores `parent.$id`; child order is the `sort` field (descending) among siblings; API `access.draggable` says whether parent may change. No stated depth limit.
- **Groups:** root Collections sit in user-level groups (e.g. "Home", "Work") with their own order and collapsed state. Root order lives in the user's `groups[].collections`, not on the Collection, because shared Collections can be placed differently per user (A:collections/nested-structure).
- System Collections: Unsorted (`-1`), Trash (`-99`), plus "All bookmarks" (`0`, everything except Trash). Not removable; sharing not available on All bookmarks or Unsorted.
- **Delete:** Bookmarks inside go to Trash. Deleting a parent also deletes its sub-collections. API bulk delete ignores nested Collections unless their ids are listed.
- **Bulk (web only):** select several Collections, then Merge (all Bookmarks move to the target) or Delete.
- "Delete all empty collections" (API `collections/clean`, returns count).
- "Open all bookmarks" in a Collection as browser tabs.
- Default layout for new Collections is a setting.
- API listing `nested=true` includes Bookmarks from sub-collections.

## Views

Sources: H:collections ("Customizing the view"), A:collections, A:user.

Per Collection, **Free**. Four layouts (help name / API value):

| Help name | API `view` | Description |
| - | - | - |
| List (default) | `list` | Full row per Bookmark |
| Headlines | `simple` | Text-only, no thumbnails |
| Grid | `grid` | Uniform cropped squares |
| Moodboard | `masonry` | Variable-height mosaic, Pinterest-like |

Each view can hide details (e.g. titles, tags). No "cards" layout is named in either doc set; Grid and Moodboard are the card-style layouts.

## Tags

Sources: H:tags, A:tags, A:filters.

- **Free**, unlimited. Any characters, any language, spaces allowed. Comma-separated input.
- AI tag/Collection suggestions in editor and extension (API `raindrop/suggest`); AI, out of scope.
- Rename or delete a Tag: applies to every Bookmark using it. API also merges several Tags into one name (rename many to one). API rename/merge/delete can be scoped to one Collection.
- Bulk add/remove Tags on selected Bookmarks. API bulk update *appends* Tags; empty array removes all Tags.
- Each Tag is a filter; plus "Without tags" filter. Tag list sorted by count (default) or name.
- Tags on Bookmarks in a public Collection are visible to visitors.

## Highlights

Sources: H:highlights, A:highlights, A:raindrops.

- **Free**, unlimited, max 100 per Bookmark (H:limitations).
- Create: select text in extension (context menu or shortcut), in the in-app reader, in mobile apps, or Safari iOS extension. Saved instantly.
- Fields: text (required), color (12: blue, brown, cyan, gray, green, indigo, orange, pink, purple, red, teal, yellow; default yellow), note, created; listing adds Bookmark title, link, Tags.
- Edit: change color, add note, delete.
- **Highlight note ("annotation"): Pro.**
- Extension re-shows Highlights on the original page on revisit; needs "Access data on websites" permission (opt-in).
- Works in PDFs and EPUBs opened inside Raindrop; the browser's own PDF viewer does not support it.
- "Highlights" filter lists Bookmarks with Highlights. API lists all Highlights, or per Collection (perpage max 50, default 25).
- Export per Bookmark as text or CSV (web only). Included in backups.
- API edge: Highlights edited via the Bookmark's `highlights` array; remove by sending `_id` with `text: ""`.

## Notes

Sources: H:bookmarks, H:filters, A:raindrops.

- **Free.** One Note per Bookmark, Markdown (bold, italic, lists, links), max 10000 chars.
- Included in search and export. "Note" filter; `note:word` operator searches only Notes.
- Distinct from Highlight notes (Pro).

## Search and filters

Sources: H:using-search, H:filters, A:filters, A:raindrops/multiple.

- **Free:** search title, description, URL, Tags, Notes. Scope to current Collection. Results grouped by type; Collections matched by name too.
- **Pro:** full-text search inside web archive copies, PDF/EPUB, YouTube transcripts. Collaborators on a Pro owner's Collection get full-text search there.
- "Matching by meaning" (semantic) search; plan not stated, AI-adjacent.
- Address bar: `rd` + Tab (Chrome, Firefox, Edge; not Safari, Vivaldi).
- Edge cases: content takes a few minutes to index; no OCR; Trash excluded.
- Filters (sidebar, appear only when at least one Bookmark matches; narrow inside a Collection):
  - Tags, Without tags
  - Favorites, Reminder, Note, Highlights
  - Content type: Article, Image, Video, Audio, Document, Book
  - Creation date (by month)
  - Broken links, Duplicates (**Pro**)
- Multiple filters AND by default; `match:OR` switches to any. Exclude with `-` prefix.
- Operators: `word`, `"phrase"`, `-word`, `#tag`, `#"multi word"`, `-#tag`, `match:OR`, `created:YYYY-MM-DD` (with `<`/`>`; month form `2024-01`), `lastUpdate:`, `title:`, `excerpt:`, `note:`, `link:`, `type:`, `❤️` (favorites), `file:true`, `notag:true`, `reminder:true`, `cache.status:ready`; `info:` limits to title/description.
- Filter counts API returns broken, duplicates, favorites, no-tag, per-Tag and per-type counts.

## Bulk actions

Sources: H:bookmarks, H:tags, H:collections, H:export, A:raindrops/multiple.

- **Free.** Select Bookmarks (checkbox on hover; Select all):
  - Move to Collection
  - Add Tags / Delete Tags
  - Open all in new tabs (web)
  - Export selected (HTML/CSV/TXT/ZIP)
  - Delete (to Trash)
- API bulk update also: favorite on/off, append/clear covers, set cover (`<screenshot>`). Can target by `ids` and/or `search`.
- Edge: API bulk update/remove does not support Collection `0` (All); bulk remove in Trash (`-99`) is permanent.
- Collections: Merge, Delete (see above).

## Duplicates

Sources: H:duplicates, H:import, H:tabs.

- **Pro.** "Duplicates" filter, whole library from All bookmarks.
- List shows only the extra copies, never the original, so deleting all is safe.
- Match rule: exact URL after normalising protocol (http/https), `www`, trailing slash, tracking query params, hash fragment.
- Import always skips duplicates (Free): within the file, first wins; URLs already in account skipped; existing Bookmarks never overwritten.
- Saving tabs twice creates new copies.

## Broken links

Source: H:broken-links, A:user.

- **Pro.** Automatic scheduled scans; ghost icon by domain; "Broken links" filter.
- Modes (setting `broken_level`): Basic (404/410 only), Default (+ unresolvable domain), Strict (+ slow, 5xx, too many redirects), Off.
- Fixing the URL clears the flag within a few hours. Flag is a hint; local network and bot-blocking sites give false positives.

## Reminders

Source: H:reminders, A:raindrops.

- **Pro.** Set date and time on a Bookmark (editor, extension). Push notification (mobile app) or email.
- Local timezone. One-time only, no recurring. "Reminder" filter for active reminders. API field `reminder.data` (ISO datetime).

## Import and export

Sources: H:import, H:export, H:transfer, A:import, A:export, A:backups.

- **Import (Free):** HTML (Netscape), CSV, JSON, TXT, ENEX; ZIP allowed; max 300 MB. Shows counts (Bookmarks, folders, Tags, Highlights, duplicates) before "Start import". Folder structure becomes Collections; no folder goes to Unsorted. Thumbnails and archives processed in background, email when done.
- Custom CSV: columns `url` (required), `folder`, `title`, `note`, `tags`, `created`; `/` nests folders (`a/b/c`); tags quoted `"tag1, tag2"`; `created` Unix or ISO 8601. TXT: one URL per line.
- Import duplicates: see Duplicates.
- **Export (Free):** HTML (Netscape), CSV, TXT; ZIP for uploaded files. Whole account (backup), one Collection, or selected Bookmarks. Web only (not Android).
- **Backup (Free manual):** Settings, Create new, email when ready; includes Bookmarks, Collections, Tags, Highlights, Notes; excludes uploaded files. API formats `html`, `csv`.
- **Automatic daily backups (Pro):** once a day when changes exist; last 30 kept; optional Dropbox, Google Drive, OneDrive.
- Restore = import the backup file.

## Browser extension

Sources: H:install-extension, H:tabs, H:shortcuts, H:highlights.

- **Free.** Chrome (also Arc, Vivaldi, Opera, Brave), Safari, Edge, Firefox; Safari on iOS via mobile app.
- Save page: pick Collection, Tags, reminder (Pro); optional one-click "Save automatically" to Unsorted or last used Collection.
- Save Highlights; show Highlights on revisit (opt-in permission).
- **Save tabs:** all tabs in current window into a Collection; can exclude tabs; each session auto-tagged with today's date. Not on Android.
- Saved page indicator badge (opt-in permission).
- Sidebar with full app (Chrome/Edge/Firefox, `Ctrl+.`); not Safari.
- Address bar search `rd`.
- Shortcuts: save `Ctrl+Shift+S` (Chrome/Safari), `Alt+X` (Edge/Firefox); remappable except Safari.
- Default permissions minimal (current tab on click only).

## Sharing

Sources: H:collaboration, H:public-page, H:embed, A:collections/sharing.

- **Members (Free, unlimited):** per Collection; nested Collections included. Reusable invite link (help) or email invites, max 10 per call, max 100 pending (API). Roles: Member (view, add, edit, delete) and Read-only. Members need an account. Owner can change roles and remove; removal immediate. Members cannot see other Collections.
- Conflict: help says only the owner can invite; API says `member` role "can invite more users". Treat as unresolved.
- Bookmarks created by others in a shared Collection carry `creatorRef` (original author).
- Deleting the owner account removes shared Collections for everyone.
- **Public page (Free):** per Collection, read-only, `username.raindrop.page/collection`; nested included; profile page lists all public Collections (cannot hide one). Indexed by search engines, no password. Needs verified email. URL params: `sort`, `search`, `theme`, `page`, `perpage` (1–50, default 30). Unpublish stops link immediately.
- **Embed (Free):** live widget of a public Collection or profile; hide `header`, `excerpt`, `note`, `tags`, `info`, `add`; no CSS customisation.
- Web archive copies cannot be shared.

## Other features seen (not in ticket list)

- **Web archive (Pro):** automatic copy of each page at save time; strips ads/trackers; no video/audio/iframes; PDFs/EPUBs as-is; YouTube transcript. Skips >70 MB, login-only pages, Trash. No manual re-archive (delete and re-save). Bulk backfill on upgrade ~1000 per 30 min. Statuses: `ready`, `retry`, `failed`, `invalid-origin`, `invalid-timeout`, `invalid-size`. (H:web-archive, A:raindrops)
- **Favorites (Free):** flag plus filter.
- **Account:** reset (remove all Bookmarks and Collections, keep profile; restorable from Trash), delete account (permanent), transfer via backup/import (H:transfer).
- **Integrations, mobile apps, AI assistant:** exist; outside this inventory.
- **API rate limit:** 120 requests/min per user (OAuth) (`https://developer.raindrop.io/readme.md`).
