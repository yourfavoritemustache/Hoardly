import { call, put, takeEvery, select } from 'redux-saga/effects'
import Api from '../../modules/api'
import _ from 'lodash-es'

import {
	BOOKMARK_LOAD_REQ,
	BOOKMARK_LOAD_SUCCESS,
	BOOKMARK_LOAD_ERROR,
	BOOKMARK_CREATE_REQ,
	BOOKMARK_CREATE_SUCCESS,
	BOOKMARK_CREATE_ERROR,
	BOOKMARKS_CREATE_REQ,
	BOOKMARK_UPDATE_REQ,
	BOOKMARK_UPDATE_SUCCESS,
	BOOKMARK_UPDATE_ERROR,
	BOOKMARK_REMOVE_REQ,
	BOOKMARK_REMOVE_SUCCESS,
	BOOKMARK_REMOVE_ERROR,
	BOOKMARK_UPLOAD_REQ,
	BOOKMARK_REORDER,
	BOOKMARK_RECOVER,
	BOOKMARK_IMPORTANT,
	BOOKMARK_SCREENSHOT,
	BOOKMARK_REPARSE,
	BOOKMARK_MOVE,
	BOOKMARK_ACCESS,
} from '../../constants/bookmarks'

import { getBookmark, getBookmarkScreenshotIndex, getMeta } from '../../helpers/bookmarks'

//Requests
export default function* () {
	//helpers
	yield takeEvery(BOOKMARK_RECOVER, recover)
	yield takeEvery(BOOKMARK_IMPORTANT, important)
	yield takeEvery(BOOKMARK_SCREENSHOT, screenshot)
	yield takeEvery(BOOKMARK_REPARSE, reparse)
	yield takeEvery(BOOKMARK_MOVE, move)
	yield takeEvery(BOOKMARK_REORDER, reorder)
	yield takeEvery(BOOKMARK_ACCESS, access)

	//single
	yield takeEvery(BOOKMARK_LOAD_REQ, loadBookmark)
	yield takeEvery(BOOKMARK_CREATE_REQ, createBookmark)
	yield takeEvery(BOOKMARK_UPDATE_REQ, updateBookmark)
	yield takeEvery(BOOKMARK_REMOVE_REQ, removeBookmark)
	yield takeEvery(BOOKMARK_UPLOAD_REQ, uploadBookmark)

	//many
	yield takeEvery(BOOKMARKS_CREATE_REQ, createBookmarks)
}

// The counts come with the Bookmark next time it loads (the edit view waits for this). A failed one is not retried.
export function* access({ _id, at }) {
	try {
		yield call(Api.put, `raindrop/${_id}/access`, { at })
	} catch (e) {}
}

function* loadBookmark({ ignore = false, _id, onSuccess, onFail }) {
	if (ignore) return

	try {
		const { item } = yield call(Api.get, `raindrop/${_id}`)

		yield put({
			type: BOOKMARK_LOAD_SUCCESS,
			_id,
			item,
			onSuccess,
			onFail,
		})
	} catch (error) {
		yield put({
			type: BOOKMARK_LOAD_ERROR,
			_id,
			error,
			onSuccess,
			onFail,
		})
	}
}

function* createBookmark({ obj = {}, ignore = false, draft, onSuccess, onFail }) {
	if (ignore) return

	try {
		//saved at once, without parsing the page first
		const item = obj

		//try to create bookmark on server
		let res
		try {
			res = yield call(Api.post, 'raindrop', item)
		} catch (e) {}

		//try again, maybe it's collectionId related issue
		if (!res) res = yield call(Api.post, 'raindrop', { ...item, collectionId: -1 })

		yield put({
			type: BOOKMARK_CREATE_SUCCESS,
			_id: res.item._id,
			item: res.item,
			draft,
			onSuccess,
			onFail,
		})
	} catch (error) {
		yield put({
			type: BOOKMARK_CREATE_ERROR,
			obj,
			draft,
			error,
			onSuccess,
			onFail,
		})
	}
}

function* createBookmarks({ items = [], ignore = false, onSuccess, onFail }) {
	if (ignore) return

	try {
		let created = []

		const chunks = _.chunk(items, 999)
		for (const chunk of chunks) {
			const res = yield call(
				Api.post,
				'raindrops',
				{
					items: chunk.map((item) => ({
						...item,
						pleaseParse: {
							weight: items.length,
						},
					})),
				},
				{ timeout: 0 },
			)

			created.push(...res.items)
		}

		yield put({
			type: BOOKMARK_CREATE_SUCCESS,
			_id: created.map(({ _id }) => _id),
			item: created,
			onSuccess,
			onFail,
		})
	} catch (error) {
		yield put({
			type: BOOKMARK_CREATE_ERROR,
			error,
			onSuccess,
			onFail,
		})
	}
}

function* uploadBookmark({ obj = {}, ignore = false, onSuccess, onFail }) {
	if (ignore) return

	try {
		//Todo: Check collectionId before creating bookmark!

		const { item = {} } = yield call(Api.upload, 'raindrop/file', obj, { timeout: 0 })

		yield put({
			type: BOOKMARK_CREATE_SUCCESS,
			_id: item._id,
			item: item,
			onSuccess,
			onFail,
		})
	} catch (error) {
		yield put({
			type: BOOKMARK_CREATE_ERROR,
			obj,
			error,
			onSuccess,
			onFail,
		})
	}
}

function* updateBookmark({ _id, set = {}, ignore = false, onSuccess, onFail }) {
	if (ignore || !_id) return

	try {
		const res = yield call(Api.put, 'raindrop/' + _id, set)
		// Queued offline (Android): the answer is the change only, applied to the Bookmark as held here
		const { bookmarks } = res.offline ? yield select() : {}
		const item = res.offline
			? { ...getBookmark(bookmarks, _id), ...getMeta(bookmarks, _id), ...res.item }
			: res.item || {}

		yield put({
			type: BOOKMARK_UPDATE_SUCCESS,
			item,
			onSuccess,
			onFail,
		})
	} catch (error) {
		yield put({
			type: BOOKMARK_UPDATE_ERROR,
			_id,
			error,
			onSuccess,
			onFail,
		})
	}
}

function* removeBookmark({ _id, trashOnly = false, ignore = false, onSuccess, onFail }) {
	if (ignore || !_id) return

	try {
		if (trashOnly) yield call(Api.put, 'raindrops/0', { ids: [_id], collectionId: -99 })
		else yield call(Api.del, 'raindrop/' + _id)

		yield put({
			type: BOOKMARK_REMOVE_SUCCESS,
			_id,
			onSuccess,
			onFail,
		})
	} catch (error) {
		yield put({
			type: BOOKMARK_REMOVE_ERROR,
			_id,
			error,
			onSuccess,
			onFail,
		})
	}
}

function* recover({ _id, ignore = false, onSuccess, onFail }) {
	if (ignore || !_id) return

	try {
		const state = yield select()
		const item = getBookmark(state.bookmarks, _id)

		yield put({
			type: BOOKMARK_UPDATE_REQ,
			_id: item._id,
			// The server returns the Bookmark to its own Collection
			set: { removed: false },
			onSuccess,
		})
	} catch (error) {
		yield put({
			type: BOOKMARK_UPDATE_ERROR,
			_id: _id,
			error,
			onFail,
		})
	}
}

function* important({ _id, ignore = false, onSuccess, onFail }) {
	if (ignore || !_id) return

	try {
		const state = yield select()
		const item = getBookmark(state.bookmarks, _id)

		yield put({
			type: BOOKMARK_UPDATE_REQ,
			_id: item._id,
			set: {
				important: item.important,
			},
			onSuccess,
		})
	} catch (error) {
		yield put({
			type: BOOKMARK_UPDATE_ERROR,
			_id: _id,
			error,
			onFail,
		})
	}
}

function* screenshot({ _id, ignore = false, onSuccess, onFail }) {
	if (ignore || !_id) return

	try {
		const state = yield select()
		const item = getBookmark(state.bookmarks, _id)
		const meta = getMeta(state.bookmarks, _id)
		const screenshotIndex = getBookmarkScreenshotIndex(state.bookmarks, _id)

		var setReq = {}
		if (screenshotIndex != -1) {
			setReq = {
				cover: '<screenshot>',
			}
		} else {
			const newMedia = meta.media.concat([{ link: '<screenshot>' }])
			setReq = {
				media: newMedia,
				cover: '<screenshot>',
			}
		}

		yield put({
			type: BOOKMARK_UPDATE_REQ,
			_id: item._id,
			set: setReq,
			onSuccess,
		})
	} catch (error) {
		yield put({
			type: BOOKMARK_UPDATE_ERROR,
			_id: _id,
			error,
			onFail,
		})
	}
}

// The page's details only fill empty fields. imageOnly empties none: the server lets the page's cover replace the
// Bookmark's, which stays when the page has none.
export function* reparse({ _id, imageOnly = false, ignore = false, onSuccess, onFail }) {
	if (ignore || !_id) return

	try {
		const state = yield select()
		const item = getBookmark(state.bookmarks, _id)
		const pleaseParse = { date: new Date(), imageOnly }

		yield put({
			type: BOOKMARK_UPDATE_REQ,
			_id: item._id,
			set: imageOnly ? { pleaseParse } : { title: item.link, excerpt: '', cover: '', media: [], pleaseParse },
			onSuccess,
		})
	} catch (error) {
		yield put({
			type: BOOKMARK_UPDATE_ERROR,
			_id: _id,
			error,
			onFail,
		})
	}
}

function* move({ _id, collectionId, ignore = false, onSuccess, onFail }) {
	if (ignore || !_id) return

	try {
		yield put({
			type: BOOKMARK_UPDATE_REQ,
			_id: _id,
			set: {
				collectionId: collectionId,
			},
			onSuccess,
		})
	} catch (error) {
		yield put({
			type: BOOKMARK_UPDATE_ERROR,
			_id: _id,
			error,
			onFail,
		})
	}
}

function* reorder({ _id, ignore, order, collectionId }) {
	if (ignore || typeof order == 'undefined') return

	yield put({
		type: BOOKMARK_UPDATE_REQ,
		_id: _id,
		set: {
			order,
			collectionId,
		},
	})
}
