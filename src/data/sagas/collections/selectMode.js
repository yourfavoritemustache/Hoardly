import { call, put, takeEvery, select, all } from 'redux-saga/effects'
import _ from 'lodash-es'
import Api from '../../modules/api'
import ApiError from '../../modules/error'

import {
	COLLECTIONS_SELECTED_MERGE,
	COLLECTIONS_SELECTED_REMOVE,
	COLLECTIONS_SELECTED_FAILED,
	COLLECTIONS_UNSELECT_ALL,
	COLLECTIONS_REFRESH_REQ,
	COLLECTION_REMOVE_SUCCESS,
} from '../../constants/collections'

import { SPACE_REFRESH_REQ } from '../../constants/bookmarks'

export default function* () {
	yield takeEvery(COLLECTIONS_SELECTED_MERGE, merge)
	yield takeEvery(COLLECTIONS_SELECTED_REMOVE, remove)
}

function* remove({ onSuccess, onFail }) {
	try {
		const {
			collections: { selectMode },
		} = yield select()

		//fail when nothing selected
		if (!selectMode.ids.length) throw new ApiError({ status: 400, error: 'ids', errorMessage: 'nothing selected' })

		//split by 20 items
		for (const ids of _.chunk(selectMode.ids, 20)) {
			const { result = false } = yield call(Api.del, 'collections', { ids }, { timeout: 0 })

			if (result)
				yield put({
					type: COLLECTION_REMOVE_SUCCESS,
					_id: ids,
				})
		}

		yield all([put({ type: COLLECTIONS_UNSELECT_ALL }), put({ type: COLLECTIONS_REFRESH_REQ })])

		onSuccess && onSuccess()
	} catch (error) {
		onFail && onFail(error)

		yield put({
			type: COLLECTIONS_SELECTED_FAILED,
			error,
		})
	}
}

// Merges the selected Collections into `to`, the one the person picked
export function* merge({ to, onSuccess, onFail }) {
	try {
		const {
			collections: { selectMode },
		} = yield select()

		//fail when nothing selected
		if (!selectMode.ids.length) throw new ApiError({ status: 400, error: 'ids', errorMessage: 'nothing selected' })
		if (!(to > 0)) throw new ApiError({ status: 400, error: 'to', errorMessage: 'no Collection to merge into' })

		//split by 20 items
		for (const ids of _.chunk(_.without(selectMode.ids, to), 20)) {
			const { result = false } = yield call(Api.put, 'collections/merge', { ids, to }, { timeout: 0 })

			if (result)
				yield put({
					type: COLLECTION_REMOVE_SUCCESS,
					// a copy: the reducers push nested Collections into it
					_id: [...ids],
				})
		}

		yield all([
			put({ type: COLLECTIONS_UNSELECT_ALL }),
			put({ type: COLLECTIONS_REFRESH_REQ }),
			put({ type: SPACE_REFRESH_REQ, spaceId: String(to) }),
		])

		onSuccess && onSuccess()
	} catch (error) {
		onFail && onFail(error)

		yield put({
			type: COLLECTIONS_SELECTED_FAILED,
			error,
		})
	}
}
