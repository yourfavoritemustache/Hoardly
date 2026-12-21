import { call, put, takeLatest } from 'redux-saga/effects'
import { findIcons } from '../modules/icons'
import { COVERS_LOAD_REQ, COVERS_LOAD_SUCCESS, COVERS_LOAD_ERROR } from '../constants/covers'

//Requests
export default function* () {
	yield takeLatest([COVERS_LOAD_REQ], load)
}

// The icon set ships with the app: the web app loads it once as a chunk of its own, Android bundles it
function* load({ ignore = false, query = '' }) {
	if (ignore) return

	try {
		const items = yield call(findIcons, query)
		yield put({ type: COVERS_LOAD_SUCCESS, items })
	} catch (error) {
		yield put({ type: COVERS_LOAD_ERROR, error })
	}
}
