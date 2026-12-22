import { Alert, AppState } from 'react-native'
import { eventChannel } from 'redux-saga'
import { call, put, select, takeEvery, takeLeading } from 'redux-saga/effects'
import t from 't'
import {
	SPACE_LOAD_SUCCESS,
	SPACE_NEXTPAGE_SUCCESS,
	BOOKMARK_LOAD_SUCCESS,
	BOOKMARK_CREATE_SUCCESS,
	BOOKMARK_UPDATE_SUCCESS,
	BOOKMARK_DRAFT_LOAD_SUCCESS,
	BOOKMARK_REMOVE_SUCCESS,
	SELECT_MODE_DISABLE,
} from 'data/constants/bookmarks'
import { USER_NOT_AUTHORIZED } from 'data/constants/user'
import { COLLECTIONS_LOAD_SUCCESS, COLLECTION_UPDATE_SUCCESS } from 'data/constants/collections'
import { getChildrens } from 'data/helpers/collections'
import { OFFLINE_DOWNLOAD, fetchSpace, save, saveIcons, refresh, remove, removeDownloads, setOffline } from '.'
import { flush, takeFailed, clearQueue } from './queue'

const FLUSH = 'OFFLINE_FLUSH'

// Downloads Bookmarks for offline use and keeps the downloaded ones in step with what the server sends: new details
// when one is loaded or changed, gone when one is Trashed or deleted. Changes made offline are sent at start, back in
// the foreground and when the server answers again. Signing out removes the downloads and the queued changes.
export default function* offline() {
	yield takeEvery(OFFLINE_DOWNLOAD, download)
	yield takeEvery([SPACE_LOAD_SUCCESS, SPACE_NEXTPAGE_SUCCESS], ({ items, offline }) => !offline && refresh(items))
	yield takeEvery([SPACE_LOAD_SUCCESS, COLLECTIONS_LOAD_SUCCESS], function* ({ offline }) {
		if (offline) return
		setOffline(false)
		yield put({ type: FLUSH })
	})
	yield takeEvery([COLLECTIONS_LOAD_SUCCESS, COLLECTION_UPDATE_SUCCESS], function* ({ offline }) {
		if (!offline) yield call(saveIcons, Object.values(yield select(({ collections }) => collections.items)))
	})
	yield takeEvery([BOOKMARK_LOAD_SUCCESS, BOOKMARK_UPDATE_SUCCESS, BOOKMARK_DRAFT_LOAD_SUCCESS], ({ item }) =>
		refresh([].concat(item)),
	)
	yield takeEvery(BOOKMARK_REMOVE_SUCCESS, ({ _id }) => remove([].concat(_id)))
	yield takeEvery(USER_NOT_AUTHORIZED, () => (removeDownloads(), clearQueue()))
	yield takeLeading(FLUSH, sendQueued)
	yield takeEvery(foreground(), function* () {
		yield put({ type: FLUSH })
	})
	yield put({ type: FLUSH })
}

// A Bookmark saved offline takes the id the server gave it; a refused change is reported
function* sendQueued() {
	const created = yield call(flush)
	for (const [temp, item] of created) {
		yield put({ type: BOOKMARK_REMOVE_SUCCESS, _id: temp })
		yield put({ type: BOOKMARK_CREATE_SUCCESS, _id: item._id, item })
	}
	const failed = takeFailed()
	if (failed.length)
		Alert.alert(t.plural('offlineChangesFailed', failed.length), failed.map((f) => f.message).join('\n'))
}

const foreground = () =>
	eventChannel((emit) => {
		const subscription = AppState.addEventListener('change', (state) => state == 'active' && emit(state))
		return () => subscription.remove()
	})

function* download({ ids, spaceId, collectionIds, groupId }) {
	try {
		const items = ids
			? yield select(({ bookmarks: { elements, meta } }) =>
					ids.filter((id) => elements[id]).map((id) => ({ ...elements[id], ...meta[id] })),
				)
			: yield call(fetchAll, spaceId, collectionIds, groupId, yield select())

		yield call(save, items)
		Alert.alert(t.plural('offlineDownloaded', items.length))
	} catch (error) {
		Alert.alert(t.s('offlineDownloadFailed'), error.offline ? t.s('offlineNoConnection') : error.message)
	} finally {
		if (ids || spaceId != undefined) yield put({ type: SELECT_MODE_DISABLE })
	}
}

// A selected space as searched, or the Collections (a Group's) with their nested ones
async function fetchAll(spaceId, collectionIds, groupId, { bookmarks, collections }) {
	if (spaceId != undefined) return fetchSpace(spaceId, bookmarks.spaces[spaceId]?.query?.search)
	if (groupId) collectionIds = collections.groups.find((g) => g._id == groupId)?.collections || []

	const all = Object.values(collections.items)
	const nested = collectionIds.flatMap((id) =>
		collections.items[id] ? getChildrens(all, collections.items[id], 0, true).map(({ item }) => item._id) : [],
	)
	const items = []
	for (const id of new Set(nested)) items.push(...(await fetchSpace(id)))
	return items
}
