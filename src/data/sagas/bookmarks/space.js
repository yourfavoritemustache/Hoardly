import _ from 'lodash'
import { call, put, takeEvery, select } from 'redux-saga/effects'
import Api from '../../modules/api'
import { getUrl } from '../../helpers/bookmarks'

import {
	SPACE_LOAD_PRE,
	SPACE_LOAD_REQ,
	SPACE_LOAD_SUCCESS,
	SPACE_LOAD_ERROR,
	SPACE_REFRESH_REQ,
	SPACE_NEXTPAGE_REQ,
	SPACE_NEXTPAGE_SUCCESS,
	SPACE_NEXTPAGE_ERROR,
	SPACE_CHANGE_SORT,
	SPACE_VIEW_TOGGLE,
	SPACE_VIEW_CONFIG,
} from '../../constants/bookmarks'
import { USER_UPDATE_REQ } from '../../constants/user'
import { COLLECTION_CHANGE_VIEW } from '../../constants/collections'

//Requests
export default function* () {
	//space
	yield takeEvery([SPACE_LOAD_PRE, SPACE_REFRESH_REQ], preLoadSpace)

	yield takeEvery([SPACE_LOAD_REQ, SPACE_NEXTPAGE_REQ, SPACE_CHANGE_SORT], loadSpace)

	yield takeEvery(SPACE_VIEW_TOGGLE, viewToggle)
	yield takeEvery(SPACE_VIEW_CONFIG, viewConfig)
}

function* preLoadSpace(action) {
	if (action.ignore) return

	try {
		const { lastAction, version } = yield call(Api.get, `collection/${parseInt(action.spaceId)}/lastAction`)

		yield put({
			...action,
			type: SPACE_LOAD_REQ,
			lastAction,
			version,
		})
	} catch (error) {
		yield put({
			...action,
			type: SPACE_LOAD_ERROR,
			error,
		})
	}
}

function* loadSpace({ spaceId, query, ignore = false }) {
	if (ignore) return

	try {
		const { items = [], count, offline = false } = yield call(Api.get, `raindrops/${getUrl(spaceId, query)}`)

		yield put({
			type: query.page ? SPACE_NEXTPAGE_SUCCESS : SPACE_LOAD_SUCCESS,
			spaceId: spaceId,
			items: items,
			count,
			offline,
			query,
		})
	} catch (error) {
		yield put({
			type: query.page ? SPACE_NEXTPAGE_ERROR : SPACE_LOAD_ERROR,
			spaceId: spaceId,
			error,
			query,
		})
	}
}

// Each space hides its own card fields, per view
function* viewToggle({ spaceId, field }) {
	const { collections } = yield select()
	const collection = collections.items[parseInt(spaceId)]

	if (!collection) return

	const view_field = `${collection.view}_${field}`
	const hide = collection.raindropsHide || []

	yield put({
		type: COLLECTION_CHANGE_VIEW,
		_id: collection._id,
		raindropsHide: hide.includes(view_field) ? _.without(hide, view_field) : [...hide, view_field],
	})
}

function* viewConfig({ spaceId, ...config }) {
	yield put({
		type: USER_UPDATE_REQ,
		user: {
			config,
		},
	})
}
