import { AppState } from 'react-native'
import { eventChannel } from 'redux-saga'
import { call, select, takeEvery } from 'redux-saga/effects'
import { USER_LOAD_SUCCESS, USER_NOT_AUTHORIZED } from 'data/constants/user'
import { userStatus } from 'data/selectors/user'
import { BOOKMARK_CREATE_SUCCESS, BOOKMARK_UPDATE_SUCCESS, BOOKMARK_REMOVE_SUCCESS } from 'data/constants/bookmarks'
import { COLLECTION_REMOVE_SUCCESS } from 'data/constants/collections'
import { syncReminders, cancelReminders } from '.'

// Keeps the phone's Reminder alarms in step: when the app starts or signs in, after a Bookmark is saved, changed,
// Trashed, restored or deleted (a deleted Collection sends its Bookmarks to Trash), and back in the foreground.
// Signing out cancels them all.
export default function* reminders() {
	yield takeEvery(
		[
			USER_LOAD_SUCCESS,
			BOOKMARK_CREATE_SUCCESS,
			BOOKMARK_UPDATE_SUCCESS,
			BOOKMARK_REMOVE_SUCCESS,
			COLLECTION_REMOVE_SUCCESS,
		],
		() => syncReminders(),
	)
	yield takeEvery(USER_NOT_AUTHORIZED, () => cancelReminders())
	yield takeEvery(foreground(), function* () {
		if ((yield select(userStatus)).authorized == 'yes') yield call(syncReminders)
	})
}

const foreground = () =>
	eventChannel((emit) => {
		const subscription = AppState.addEventListener('change', (state) => state == 'active' && emit(state))
		return () => subscription.remove()
	})
