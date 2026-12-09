import { put, takeLatest, takeEvery, select } from 'redux-saga/effects'
import { CONFIG_ACKNOWLEDGE } from '../constants/config'
import { COLLECTION_CHANGE_VIEW } from '../constants/collections'
import { USER_UPDATE_REQ } from '../constants/user'
import { SPACE_CHANGE_SORT, BOOKMARK_CREATE_SUCCESS, BOOKMARK_UPDATE_SUCCESS } from '../constants/bookmarks'

export default function* () {
	//last_collection
	yield takeLatest(
		[BOOKMARK_CREATE_SUCCESS, BOOKMARK_UPDATE_SUCCESS],
		userUpdate(
			({ item }) => {
				const items = Array.isArray(item) ? item : [item]
				if (!items.length) return
				return items[0].collectionId
			},
			'last_collection',
			(val) => parseInt(val) != -99,
		),
	)

	yield takeEvery(SPACE_CHANGE_SORT, saveSpaceSort)

	yield takeLatest(CONFIG_ACKNOWLEDGE, acknowledge)
}

// A space keeps its sort, unless it is a search (spaceId '12s…'), whose results are sorted for the moment only
function* saveSpaceSort({ spaceId, sort }) {
	if (String(parseInt(spaceId)) != String(spaceId) || sort == 'score') return
	yield put({ type: COLLECTION_CHANGE_VIEW, _id: parseInt(spaceId), raindropsSort: sort })
}

const userUpdate = function (getVal, to, filter) {
	return function* (action) {
		const val = getVal(action)

		if (typeof val == 'undefined') return

		if (typeof filter == 'function' && !filter(val)) return

		const state = yield select()

		if (!state.config || state.config[to] != val)
			yield put({
				type: USER_UPDATE_REQ,
				user: {
					config: {
						[to]: val,
					},
				},
			})
	}
}

function* acknowledge({ ignore, key = '' }) {
	if (ignore || !key) return

	const { config = {} } = yield select()
	if (config.acknowledge.includes(key)) return

	yield put({
		type: USER_UPDATE_REQ,
		user: {
			config: {
				acknowledge: [...config.acknowledge, key],
			},
		},
	})
}
