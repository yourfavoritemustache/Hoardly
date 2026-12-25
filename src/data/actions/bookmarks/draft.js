import wrapFunc from '../../utils/wrapFunc'
import { hasSiteRule } from '../../helpers/bookmarks/siteRules'
import { BOOKMARK_DRAFT_LOAD_REQ, BOOKMARK_DRAFT_CHANGE, BOOKMARK_DRAFT_COMMIT } from '../../constants/bookmarks'

const asPageText = ({ title, excerpt, ...item }) => ({
	...item,
	...(title && { pageTitle: title }),
	...(excerpt && { pageExcerpt: excerpt }),
})

//Drafts
// access: an edit view opens it, so a Bookmark already saved records an access (a new one does not)
// _id: a Bookmark's id, or the link to save. The title and description in newOne.item are what the app read from the page
// or the share, never typed; for a link with a Site rule they go as pageTitle and pageExcerpt,
// which the server uses only when it can't read the page itself.
export const draftLoad = (_id, newOne = {}, { access = false } = {}) => ({
	type: BOOKMARK_DRAFT_LOAD_REQ,
	_id,
	newOne: newOne.item && hasSiteRule(_id) ? { ...newOne, item: asPageText(newOne.item) } : newOne, //{ item: {}, autoCreate: true, preventDuplicate: true }
	access,
})

export const draftChange = (_id, changed) => ({
	type: BOOKMARK_DRAFT_CHANGE,
	_id,
	changed,
})

export const draftCommit = (_id, onSuccess, onFail) => ({
	type: BOOKMARK_DRAFT_COMMIT,
	_id,
	onSuccess: wrapFunc(onSuccess),
	onFail: wrapFunc(onFail),
})
