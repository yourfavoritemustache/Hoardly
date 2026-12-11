import { call, put, takeLatest, all } from 'redux-saga/effects'
import Api from '../modules/api'
import ApiError from '../modules/error'
import {
	USER_LOAD_REQ,
	USER_LOAD_SUCCESS,
	USER_LOAD_ERROR,
	USER_UPDATE_REQ,
	USER_UPDATE_SUCCESS,
	USER_UPDATE_ERROR,
	USER_REFRESH_REQ,
	USER_LOGOUT_REQ,
	USER_NOT_AUTHORIZED,
	USER_LOGIN_PASSWORD,
	USER_LOGIN_TFA,
	USER_TFA_CONFIGURE,
	USER_TFA_VERIFY,
	USER_TFA_REVOKE,
} from '../constants/user'

//Requests
export default function* () {
	yield takeLatest([USER_LOAD_REQ, USER_REFRESH_REQ], loadUser)

	yield takeLatest(USER_UPDATE_REQ, updateUser)

	yield takeLatest(USER_LOGIN_PASSWORD, loginWithPassword)
	yield takeLatest(USER_LOGIN_TFA, loginTFA)

	yield takeLatest(USER_LOGOUT_REQ, logout)

	yield takeLatest(USER_TFA_CONFIGURE, tfaConfigure)
	yield takeLatest(USER_TFA_VERIFY, tfaVerify)
	yield takeLatest(USER_TFA_REVOKE, tfaRevoke)
}

function* loadUser({ ignore = false, reset = true, way, onSuccess, onFail }) {
	if (ignore) return

	try {
		if (reset) yield put({ type: 'RESET' })

		const { user } = yield call(Api.get, 'user')

		yield put({ type: USER_LOAD_SUCCESS, user, way, onSuccess })
	} catch (error) {
		yield put({ type: USER_LOAD_ERROR, error, way, onFail })
	}
}

function* updateUser({ ignore = false, onSuccess, onFail, ...action }) {
	if (ignore) return

	try {
		const { user } = yield call(Api.put, 'user', action.user)

		yield put({ type: USER_UPDATE_SUCCESS, user, onSuccess })
	} catch (error) {
		yield put({ type: USER_UPDATE_ERROR, error, onFail })
	}
}

function* loginWithPassword({ email, password, onSuccess, onFail }) {
	try {
		const { tfa } = yield call(Api.post, 'auth/email/login', { email, password })

		if (tfa) {
			onSuccess({ tfa })
			return
		}

		yield put({ type: USER_REFRESH_REQ, way: 'login', onSuccess })
	} catch (error) {
		yield put({ type: USER_LOAD_ERROR, error, way: 'login', onFail })
	}
}

function* loginTFA({ token, code, onSuccess, onFail }) {
	try {
		const { result, ...etc } = yield call(Api.post, 'auth/tfa', { token, code })
		if (!result) throw new ApiError(etc)

		yield put({ type: USER_REFRESH_REQ, way: 'tfa', onSuccess })
	} catch (error) {
		yield put({ type: USER_LOAD_ERROR, error, way: 'tfa', onFail })
	}
}

function* logout({ ignore = false, all = false }) {
	if (ignore) return

	try {
		yield call(Api.get, 'auth/logout?no_redirect&' + (all === true ? 'all' : ''))
		yield put({ type: 'RESET' })
		yield put({ type: USER_NOT_AUTHORIZED })
	} catch ({ message }) {
		console.log(message)
	}
}

function* tfaConfigure({ ignore = false, onSuccess, onFail }) {
	if (ignore) return

	try {
		const { secret, qrCode } = yield call(Api.get, 'user/tfa')
		onSuccess({ secret, qrCode })
	} catch (error) {
		onFail(error)
	}
}

function* tfaVerify({ ignore = false, code, onSuccess, onFail }) {
	if (ignore) return

	try {
		const { user, recoveryCode } = yield call(Api.post, 'user/tfa', { code })
		yield put({ type: USER_UPDATE_SUCCESS, user })
		onSuccess({ recoveryCode })
	} catch (error) {
		onFail(error)
	}
}

function* tfaRevoke({ ignore = false, code, onSuccess, onFail }) {
	if (ignore) return

	try {
		const { user } = yield call(Api.del, 'user/tfa', { code })
		yield put({ type: USER_UPDATE_SUCCESS, user })
		onSuccess()
	} catch (error) {
		onFail(error)
	}
}
