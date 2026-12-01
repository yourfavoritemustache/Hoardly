# Import formats: Raindrop export and browser bookmarks HTML

Research for #5 (map #2). Researched 2026-12-01.

## Bottom line

- **Raindrop CSV is the richest file.** It is the only file with the excerpt, the Highlight notes and the favourite flag in one table. Its Collection path is a string, so Hoardly has to rebuild the nesting from it.
- **Raindrop HTML** is a Netscape bookmarks file with extra attributes. It has real nesting, Collection dates, Tags, cover, favourite, Note (`<DD>`) and Highlights (`<DD><blockquote>`). The Highlight's own note is missing, and the colour is broken (`COLOR="undefined"`).
- **Browser HTML (Chrome, Firefox)** has only folders, URL, title, dates and favicon. Firefox adds Tags. Neither has a Note, a cover or Highlights.
- **Lost from every file:** Highlight colour; the `type` (article, video, ...); reminders; broken-link and permanent-copy state; uploaded files (they come as a separate ZIP); Collection icon, cover, colour, view and sort order.

## Sources

| # | Source | Kind |
|---|---|---|
| S1 | https://help.raindrop.io/export (and `llms-full.txt`) | Raindrop help, first party |
| S2 | https://help.raindrop.io/import | Raindrop help, first party |
| S3 | https://developer.raindrop.io/v1/export | Raindrop API, first party |
| S4 | https://developer.raindrop.io/v1/raindrops | Raindrop API, the raindrop object, first party |
| S5 | Raindrop web app changelog (in S1 `llms-full.txt`) | first party |
| S6 | A real Raindrop HTML export on GitHub: `theo-armour/pages/raindrop-philosopy-2026-09-15-20-32.html` | real export file, Raindrop wrote it |
| S7 | Third-party importers that parse real Raindrop CSV exports: `LifetimeLabsHQ/PrivacyNotes.app` `.../import/raindrop.ts`, `bouncepaw/betula` `pkg/imex/raindrop/raindrop.go`, `Holi0317/haudoi` `.../raindrop.spec.ts` | secondary, but they agree with each other |
| S8 | Chromium `chrome/browser/bookmarks/bookmark_html_writer.cc` (main) | browser source |
| S9 | Firefox `toolkit/components/places/BookmarkHTMLUtils.sys.mjs` (main) | browser source |
| S10 | Microsoft Learn (archived), "Netscape Bookmark File Format" aa753582 | spec, IE era |

**Gap:** Raindrop's docs do not list the CSV columns or the HTML attributes (S1, S2, S3). The CSV columns below come from S7 (three projects, each built from a real export) and S5 (the changelog: "new 'id' and 'favorite' tabs in CSV", 5.6.20). The HTML structure comes from the real file in S6. **Confirm both with a test export from the owner's account before building the importer.**

## Raindrop export: what the help pages say (S1, S3)

- Formats: HTML ("Netscape Bookmarks file supported by all browsers"), CSV, TXT (a plain list of URLs). The API takes `csv`, `html` or `zip` (S3). Collection `0` means all.
- A whole-account backup holds "All your bookmarks, collections, tags, highlights, and notes", but no uploaded files. Those come in a separate ZIP of the original files.
- You can export one Collection or a selection. A single Bookmark's Highlights also export as a text or CSV file.
- Notes are Markdown and "are included in search and export".
- Cloud backup writes `Raindrop.io-Export.html` and `Raindrop.io-Export.csv`.

## Raindrop CSV

Header (S7, all three agree):

```
id,title,note,excerpt,url,folder,tags,created,cover,highlights,favorite
```

| Column | Content | Hoardly term |
|---|---|---|
| `id` | Raindrop numeric id | Bookmark (source id: useful to skip duplicates when re-importing) |
| `title` | title. Raindrop puts the URL here when a Bookmark has no title (S7 PrivacyNotes) | Bookmark title |
| `note` | Markdown text the user wrote | **Note** |
| `excerpt` | the description (API `excerpt`, max 10k characters, S4) | Bookmark description |
| `url` | URL | Bookmark source address |
| `folder` | Collection path joined with `" / "`, e.g. `Dev / JS`. `Unsorted` is Raindrop's inbox (S7) | **Collection** plus nesting, rebuilt by splitting on ` / ` (breaks if a Collection name contains ` / `) |
| `tags` | joined with `", "` | **Tag** |
| `created` | ISO 8601, e.g. `2023-01-15T10:30:00.000Z` | Bookmark created date |
| `cover` | cover image URL | Bookmark cover |
| `highlights` | blocks split by a blank line. Each is `Highlight:<text>`, optionally followed by `\nSticky notes:<note>` (S7) | **Highlight** (text and note). No colour, no date |
| `favorite` | `true` / `false` | no Glossary term (favourite) |

Not in the CSV: the last-update date, an empty Collection, Collection dates, the `type`, the reminder, the Highlight colour and date.

Note: Raindrop's CSV *import* takes a different, smaller header, `folder,url,title,note,tags,created`. Nesting is written as `a/b/c` and `created` is Unix time or ISO (S2). So Raindrop's own import does not read back the export's ` / ` paths the same way. Hoardly has to read the export's header.

## Raindrop HTML (S6)

```html
<!DOCTYPE NETSCAPE-Bookmark-file-1>
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>Raindrop.io Bookmarks</TITLE>
<link rel="stylesheet" href="data:text/css;base64,...">
<H1>Raindrop.io Bookmarks</H1>
  <DT><H3 ADD_DATE="1670295345" LAST_MODIFIED="1759971360">Collection</H3>
  <DL><p>
    <DT><A HREF="https://..." ADD_DATE="1669477774" LAST_MODIFIED="1715636660"
           TAGS="beauty,evereverland,blm" DATA-COVER="https://...jpg"
           DATA-IMPORTANT="false">Title</A>
    <DD>2024-09-25 p27                                  <!-- Note -->
    <DD><blockquote COLOR="undefined" ADD_DATE="1696660182">Girard</blockquote>  <!-- Highlight -->
    <DT><H3 ...>Child collection</H3>
    <DL><p> ... </DL><p>
```

| Element / attribute | Hoardly term |
|---|---|
| nested `<H3>` + `<DL>` (real tree), with `ADD_DATE` and `LAST_MODIFIED` in Unix seconds | **Collection** plus nesting and dates |
| `A HREF`, text | Bookmark URL and title |
| `A ADD_DATE`, `LAST_MODIFIED` (Unix seconds) | Bookmark created and updated dates |
| `TAGS` (joined with `,` and no space) | **Tag** |
| `DATA-COVER` | Bookmark cover |
| `DATA-IMPORTANT` | favourite |
| plain `<DD>text` after the `<A>` | **Note** |
| `<DD><blockquote COLOR ADD_DATE>text</blockquote>` | **Highlight** text and date. Colour broken in the sample (`"undefined"`) |
| `DESCRIPTION` attribute on `<A>` | excerpt. *Unverified*: the embedded CSS styles `a[description]`, but the sample has none (maybe left out when empty) |

Not in the HTML: the Highlight's note (not seen in the sample), the Raindrop `id`, the `type`, the reminder. Note and Highlight are both `<DD>`: tell them apart by whether the `<DD>` holds a `<blockquote>`.

## Browser bookmarks HTML (Netscape format)

The format itself (S10): `<!DOCTYPE NETSCAPE-Bookmark-file-1>`, `<DL>` lists of `<DT>` items. A folder is `<DT><H3 FOLDED ADD_DATE>` followed by a `<DL><p>`. A link is `<DT><A HREF ADD_DATE LAST_VISIT LAST_MODIFIED>`. Dates are Unix seconds. The format has no formal spec. The browsers' source code is the real authority.

**Chrome (S8)** writes:
- `<DT><H3 ADD_DATE LAST_MODIFIED [PERSONAL_TOOLBAR_FOLDER="true"]>`. The bookmarks bar is one folder. The contents of "Other" and "Mobile" are moved up to the top level.
- `<DT><A HREF ADD_DATE [ICON="data:image/png;base64,..."]>title</A>`. A link has no `LAST_MODIFIED`.
- No Tags, no `<DD>`, no separators.

**Firefox (S9)** writes:
- `<DT><H3 ADD_DATE LAST_MODIFIED [PERSONAL_TOOLBAR_FOLDER|UNFILED_BOOKMARKS_FOLDER="true"]>`.
- `<DT><A HREF ADD_DATE LAST_MODIFIED [ICON_URI] [ICON] [SHORTCUTURL] [POST_DATA] [LAST_CHARSET] [TAGS="a,b"]>title</A>`.
- `<HR>` separators.
- No `<DD>`. Firefox "no longer support[s] importing descriptions" and skips `<DD>` on import (S9 comment near the `dd` case).

| Field | Hoardly term |
|---|---|
| folder tree | **Collection** plus nesting (the browser's root folders, such as Bookmarks bar, Other and Menu, become Collections or get flattened, Hoardly's choice) |
| HREF, title | Bookmark |
| ADD_DATE / LAST_MODIFIED | Bookmark dates |
| TAGS (Firefox only) | **Tag** |
| ICON / ICON_URI | favicon, not a cover |
| SHORTCUTURL, POST_DATA, LAST_CHARSET, HR, toolbar flags | no Hoardly term, dropped |
| `<DD>` (other tools, Raindrop) | **Note**, if present |

Browser files never have a cover, a Note, Highlights or a favourite.

## What is lost (any import)

| Lost | Why |
|---|---|
| Highlight colour | not in the CSV, and `"undefined"` in the HTML |
| Highlight note | missing from the HTML (the CSV keeps it) |
| Highlight date | missing from the CSV (the HTML keeps it) |
| excerpt | in the CSV only (the HTML is unverified) |
| `type`, `media` (extra covers), `broken`, `cache`, `reminder`, `creatorRef` (S4) | not in any export file |
| uploaded files | separate ZIP, not linked to a row |
| Collection cover, icon, colour, view, sort order, sharing | not in any file. The HTML has only the name, nesting and dates. The CSV has only the path |
| empty Collections | the CSV has none (folders come from the Bookmark rows). The HTML probably has them (not checked) |
| Bookmark order within a Collection | the CSV's row order is the export sort. The HTML keeps the document order |

## Implications (input for the map, not decisions)

- To import from Raindrop with the most data kept, read **both** files. Take the CSV for the excerpt, Highlight notes, `id` and favourite, and the HTML for the Highlight dates and empty Collections. Or read only the CSV and accept the losses above.
- A single browser-HTML parser can read Chrome files, Firefox files and Raindrop's HTML: treat `<H3>`/`<DL>` as Collections, read `TAGS`, `DATA-COVER`, `DATA-IMPORTANT`, and read a `<DD>` as a Highlight if it holds a `<blockquote>`, otherwise as a Note.
- Open question for the owner: a test export, to confirm the CSV header, the `DESCRIPTION` attribute, whether the HTML has the Highlight note, and how empty Collections appear.
