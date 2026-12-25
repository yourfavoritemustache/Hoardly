# Hoardly

A place to save things found on the internet and find them again later.

## Language

**Bookmark**:
A saved web page, file or link, with its title, cover, description and source address.
_Avoid_: Raindrop, item, link, save

**Collection**:
A named group of Bookmarks.
_Avoid_: Folder, board, list

**Group**:
A named heading that holds top-level Collections in the sidebar. It holds no Bookmarks itself.
_Avoid_: Section, space, workspace

**Tag**:
A free-form label on a Bookmark that cuts across Collections.
_Avoid_: Label, keyword

**Note**:
The user's own text attached to a Bookmark. A Site rule starts an empty one with the post's text (YouTube's leaves it empty); one that has text only the user changes.
_Avoid_: Comment, description, excerpt

**Site**:
A website Bookmarks come from, whatever address leads to it: `lnkd.in` and `linkedin.com` are one Site.
_Avoid_: Domain, source, platform

**Site rule**:
How the Bookmarks of one Site's posts (or repos) get their title, description and Note: named pieces found in the page (for YouTube, in its API's answer), arranged by a title and a description format.
_Avoid_: Template, parser, extractor

**Unsorted**:
Where a Bookmark sits when it belongs to no Collection. It is not a Collection itself.
_Avoid_: Inbox, default collection

**Trash**:
Where deleted Bookmarks wait until restored or deleted forever.
_Avoid_: Bin, archive

**Reminder**:
A one-time point in time at which the user is reminded of a Bookmark.
_Avoid_: Alarm, notification, due date

**Duplicate**:
A Bookmark whose address matches an older Bookmark's after both are normalized. The oldest copy is the original; the others are Duplicates.
_Avoid_: Copy, double

**Issue log**:
Problems Hoardly hit while working on a Bookmark (such as a dead link or a page that timed out), each with its reason and time. It clears itself once Hoardly succeeds.
_Avoid_: Error log, broken link, warnings

**Access**:
One opening of a Bookmark: its link, its edit view once it is saved, or its turn in a Shuffle. Saving it is no Access. Each Bookmark keeps the time of its last Access and how many there were.
_Avoid_: Visit, view, open, hit

**Shuffle**:
Random Bookmarks shown one after the other, each with its page open if it has one. Taken from all Bookmarks, Unsorted, or one Collection and those nested in it, only never accessed ones unless told otherwise.
_Avoid_: Random mode, reels, feed

**Review**:
Random Bookmarks shown one at a time as cards, each sent to Trash or kept as it is. Taken from all Bookmarks, Unsorted, or one Collection and those nested in it. Seeing a card is no Access.
_Avoid_: Tinder mode, triage, cleanup

**Personal token**:
A secret the user creates so their own scripts can use Hoardly without signing in. It can be revoked at any time.
_Avoid_: API key, access token, password

**Backup**:
A copy of the whole library that Hoardly makes on its own (daily, weekly or monthly) or when asked, as HTML and CSV files to download. The last 3 are kept.
_Avoid_: Export, snapshot, archive

**Import folder**:
A folder in a bookmarks file being imported (a browser's HTML or a Raindrop CSV). On import it becomes a Collection, or its Bookmarks go into an existing one. Only here is "folder" the right word.
_Avoid_: Collection (before it is imported)
