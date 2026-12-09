import { put, takeLatest } from 'redux-saga/effects'
import { findIcons } from '../modules/icons'
import { COVERS_LOAD_REQ, COVERS_LOAD_SUCCESS } from '../constants/covers'

//Requests
export default function* () {
	yield takeLatest([COVERS_LOAD_REQ], load)
}

// The icon set ships with the app, so no request is made
function* load({ ignore = false, query = '' }) {
	if (ignore) return

	yield put({
		type: COVERS_LOAD_SUCCESS,
		items: findIcons(query),
	})
}
