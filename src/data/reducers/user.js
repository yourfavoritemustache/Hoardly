import {
	USER_LOAD_REQ,
	USER_LOAD_SUCCESS,
	USER_LOAD_ERROR,
	USER_UPDATE_REQ,
	USER_UPDATE_SUCCESS,
	USER_UPDATE_ERROR,
	USER_NOT_AUTHORIZED,
	USER_REFRESH_REQ,
	USER_LOGIN_PASSWORD,
	USER_LOGIN_TFA,
} from '../constants/user'
import { REHYDRATE } from 'redux-persist/src/constants'
import { COLLECTIONS_LOAD_SUCCESS } from '../constants/collections'

import Immutable from 'seamless-immutable'
import { normalizeUser, blankCurrent } from '../helpers/user'

export default function (state = initialState, action) {
	switch (action.type) {
		case REHYDRATE: {
			const { current, status } = (action.payload && action.payload.user) || {}

			if (!current) return state

			//do not restore state for unlogged user
			if (!status || status.authorized == 'no') return state

			return state
				.set('fromCache', true)
				.set('current', current)
				.setIn(['status', 'authorized'], (status || initialState.status).authorized)
		}

		//Load
		case USER_LOAD_REQ: {
			if (state.status.authorized != 'yes' && !state.fromCache) {
				action.ignore = true
				return state
			}

			return setSpecificStatus(state)
		}

		//Refresh
		case USER_REFRESH_REQ: {
			return setSpecificStatus(state, action.way, 'loading')
		}

		//Login
		case USER_LOGIN_PASSWORD: {
			return setSpecificStatus(state, 'login', 'loading')
		}

		//2FA
		case USER_LOGIN_TFA: {
			return setSpecificStatus(state, 'tfa', 'loading')
		}

		case USER_UPDATE_REQ: {
			if (state.status.authorized != 'yes') {
				action.ignore = true
				return state
			}

			return setSpecificStatus(state, 'save', 'loading')
		}

		case USER_LOAD_SUCCESS:
		case USER_UPDATE_SUCCESS:
		case COLLECTIONS_LOAD_SUCCESS: {
			if (typeof action.onSuccess == 'function') action.onSuccess()

			//nothing changed
			if (state.status.authorized == 'yes' && state.current?.lastUpdate == action?.user?.lastUpdate) return state

			//reset all, set new user
			return initialState
				.set('status', initialState.status.set('authorized', 'yes'))
				.set('current', normalizeUser(action.user))
		}

		case USER_UPDATE_ERROR: {
			if (typeof action.onFail == 'function') action.onFail(action.error)

			return setSpecificStatus(state, 'save', 'error').setIn(['errorReason', 'save'], action.error)
		}

		case USER_LOAD_ERROR: {
			if (typeof action.onFail == 'function') action.onFail(action.error)

			if (action.way) state = state.setIn(['errorReason', action.way], action.error)

			return setSpecificStatus(state, action.way, 'error')
		}

		//happen on logout too
		case USER_NOT_AUTHORIZED: {
			return initialState.set('status', initialState.status.set('authorized', 'no'))
		}

		default: {
			return state
		}
	}
}

const setSpecificStatus = (state, way = '', val = 'idle') => {
	return state
		.setIn(['status', 'login'], way == 'login' ? val : 'idle')
		.setIn(['status', 'save'], way == 'save' ? val : 'idle')
		.setIn(['status', 'tfa'], way == 'tfa' ? val : 'idle')
}

const initialState = Immutable({
	fromCache: false,
	status: {
		authorized: 'idle', //idle, yes, no
		login: 'idle', //idle, loading, error
		save: 'idle', //idle, loading, error
		tfa: 'idle',
	},
	errorReason: {
		login: '',
		save: '',
		tfa: '',
	},
	current: blankCurrent,
})
