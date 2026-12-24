-- list_bookmarks is a read: PostgREST runs a stable function read only, so listing with a personal token leaves the
-- token's last change alone. The random sort still gives a new order on every call.
alter function api.list_bookmarks(text, text, text, int, int) stable;
