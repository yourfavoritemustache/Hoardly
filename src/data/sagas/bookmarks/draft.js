import { call, put, takeEvery, select } from 'redux-saga/effects'
import Api from '../../modules/api'
import _ from 'lodash'

import {
	BOOKMARK_UPDATE_REQ,
	BOOKMARK_CREATE_REQ,
	BOOKMARK_UPDATE_SUCCESS,
	BOOKMARK_DRAFT_LOAD_REQ,
	BOOKMARK_DRAFT_LOAD_SUCCESS,
	BOOKMARK_DRAFT_LOAD_ERROR,
	BOOKMARK_DRAFT_COMMIT,
	BOOKMARK_DRAFT_COVER_UPLOAD,
} from '../../constants/bookmarks'

//Requests
export default function* () {
	//draft
	yield takeEvery(BOOKMARK_DRAFT_LOAD_REQ, draftLoad)
	yield takeEvery(BOOKMARK_DRAFT_COMMIT, draftCommit)
	yield takeEvery(BOOKMARK_DRAFT_COVER_UPLOAD, draftCoverUpload)
}

function* draftLoad({ newOne, ignore = false, ...draft }) {
	if (ignore) return

	try {
		//config for newly created
		const { autoCreate = true, preventDuplicate = true } = newOne

		let _id, link

		//Known exact bookmark id
		if (Number.isInteger(parseInt(draft._id))) _id = draft._id
		//Need to find out by link only
		else {
			if (preventDuplicate && draft._id) {
				const { ids = [] } = yield call(Api.get, `import/url/exists?url=${encodeURIComponent(draft._id)}`)

				//existing
				if (ids.length) _id = ids[0]
			}

			//not found, it's new
			if (!_id) link = draft._id
		}

		//Existing bookmark
		if (_id) {
			const { item = {} } = yield call(Api.get, 'raindrop/' + _id)

			yield put({
				type: BOOKMARK_DRAFT_LOAD_SUCCESS,
				_id: draft._id,
				item,
			})

			return
		}

		//New
		const item = {
			collectionId: -1, //just to be sure that some collectionId is specified
			...(newOne.item || {}),
			link,
		}

		//set draft by link
		yield put({
			type: BOOKMARK_DRAFT_LOAD_SUCCESS,
			_id: draft._id,
			item,
		})

		//create new bookmark automatically
		if (autoCreate)
			yield put({
				type: BOOKMARK_DRAFT_COMMIT,
				_id: draft._id,
			})
	} catch (error) {
		yield put({
			type: BOOKMARK_DRAFT_LOAD_ERROR,
			_id: draft._id,
			error,
		})
	}
}

function* draftCommit({ _id, item, changedFields, ignore = false, onSuccess, onFail }) {
	if (ignore) return

	//new
	if (!item._id)
		yield put({
			type: BOOKMARK_CREATE_REQ,
			draft: _id,
			obj: item,
			onSuccess,
			onFail,
		})
	//update
	else
		yield put({
			type: BOOKMARK_UPDATE_REQ,
			_id: item._id,
			set: _.pick(item, changedFields),
			onSuccess,
			onFail,
		})
}

function* draftCoverUpload({ _id, cover, ignore = false, onSuccess, onFail }) {
	if (ignore) return

	try {
		const state = yield select()
		const draft = state.bookmarks.getIn(['drafts', _id])
		if (!draft || !draft.item._id) throw new Error('draft is new, so it should be saved first to upload cover')

		const { item = {} } = yield call(Api.upload, `raindrop/${draft.item._id}/cover`, { cover }, { timeout: 0 })

		yield put({
			type: BOOKMARK_UPDATE_SUCCESS,
			item,
			onSuccess,
			onFail,
		})
	} catch (error) {
		onFail(error)
	}
}
