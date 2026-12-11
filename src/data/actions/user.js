import wrapFunc from '../utils/wrapFunc'
import {
	USER_LOAD_REQ,
	USER_REFRESH_REQ,
	USER_LOGOUT_REQ,
	USER_LOGIN_PASSWORD,
	USER_LOGIN_TFA,
	USER_TFA_CONFIGURE,
	USER_TFA_VERIFY,
	USER_TFA_REVOKE,
} from '../constants/user'

export const load = () => ({
	type: USER_LOAD_REQ,
})

export const refresh = () => ({
	type: USER_REFRESH_REQ,
	reset: false,
})

export const loginWithPassword = ({ email, password }, onSuccess, onFail) => ({
	type: USER_LOGIN_PASSWORD,
	email,
	password,
	onSuccess: wrapFunc(onSuccess),
	onFail: wrapFunc(onFail),
})

export const loginWithTFA = ({ token, code }, onSuccess, onFail) => ({
	type: USER_LOGIN_TFA,
	token,
	code,
	onSuccess: wrapFunc(onSuccess),
	onFail: wrapFunc(onFail),
})

export const logout = (all = false) => ({
	type: USER_LOGOUT_REQ,
	all,
})

export const tfaConfigure = (onSuccess, onFail) => ({
	type: USER_TFA_CONFIGURE,
	onSuccess: wrapFunc(onSuccess), //{ secret, qrCode }
	onFail: wrapFunc(onFail),
})

export const tfaVerify = ({ code }, onSuccess, onFail) => ({
	type: USER_TFA_VERIFY,
	code,
	onSuccess: wrapFunc(onSuccess), //{ recoveryCode }
	onFail: wrapFunc(onFail),
})

export const tfaRevoke = ({ code }, onSuccess, onFail) => ({
	type: USER_TFA_REVOKE,
	code,
	onSuccess: wrapFunc(onSuccess),
	onFail: wrapFunc(onFail),
})
