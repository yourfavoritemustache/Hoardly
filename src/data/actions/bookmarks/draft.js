import _ from 'lodash-es'
import wrapFunc from '../../utils/wrapFunc'
import { hasSiteRule } from '../../helpers/bookmarks/siteRules'
import { BOOKMARK_DRAFT_LOAD_REQ, BOOKMARK_DRAFT_CHANGE, BOOKMARK_DRAFT_COMMIT } from '../../constants/bookmarks'

//Drafts
// access: an edit view opens it, so a Bookmark already saved records an access (a new one does not)
// _id: a Bookmark's id, or the link to save. The title and description in newOne.item are what the app read from the page
// or the share, never typed; a link with a Site rule goes without them, as the server writes better ones.
export const draftLoad = (_id, newOne = {}, { access = false } = {}) => ({
	type: BOOKMARK_DRAFT_LOAD_REQ,
	_id,
	newOne: newOne.item && hasSiteRule(_id) ? { ...newOne, item: _.omit(newOne.item, ['title', 'excerpt']) } : newOne, //{ item: {}, autoCreate: true, preventDuplicate: true }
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
