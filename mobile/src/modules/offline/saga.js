import { Alert } from 'react-native'
import { call, put, select, takeEvery } from 'redux-saga/effects'
import t from 't'
import {
	SPACE_LOAD_SUCCESS,
	SPACE_NEXTPAGE_SUCCESS,
	BOOKMARK_LOAD_SUCCESS,
	BOOKMARK_UPDATE_SUCCESS,
	BOOKMARK_DRAFT_LOAD_SUCCESS,
	BOOKMARK_REMOVE_SUCCESS,
	SELECT_MODE_DISABLE,
} from 'data/constants/bookmarks'
import { USER_NOT_AUTHORIZED } from 'data/constants/user'
import { COLLECTIONS_LOAD_SUCCESS } from 'data/constants/collections'
import { getChildrens } from 'data/helpers/collections'
import { OFFLINE_DOWNLOAD, fetchSpace, save, refresh, remove, removeDownloads, setOffline } from '.'

// Downloads Bookmarks for offline use and keeps the downloaded ones in step with what the server sends: new details
// when one is loaded or changed, gone when one is Trashed or deleted. Signing out removes them all.
export default function* offline() {
	yield takeEvery(OFFLINE_DOWNLOAD, download)
	yield takeEvery([SPACE_LOAD_SUCCESS, SPACE_NEXTPAGE_SUCCESS], ({ items, offline }) => !offline && refresh(items))
	yield takeEvery([SPACE_LOAD_SUCCESS, COLLECTIONS_LOAD_SUCCESS], ({ offline }) => !offline && setOffline(false))
	yield takeEvery([BOOKMARK_LOAD_SUCCESS, BOOKMARK_UPDATE_SUCCESS, BOOKMARK_DRAFT_LOAD_SUCCESS], ({ item }) =>
		refresh([].concat(item)),
	)
	yield takeEvery(BOOKMARK_REMOVE_SUCCESS, ({ _id }) => remove([].concat(_id)))
	yield takeEvery(USER_NOT_AUTHORIZED, () => removeDownloads())
}

function* download({ ids, spaceId, collectionIds, groupId }) {
	try {
		const items = ids
			? yield select(({ bookmarks: { elements, meta } }) =>
					ids.filter((id) => elements[id]).map((id) => ({ ...elements[id], ...meta[id] })),
				)
			: yield call(fetchAll, spaceId, collectionIds, groupId, yield select())

		yield call(save, items)
		Alert.alert(t.format('offlineDownloaded', items.length))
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
