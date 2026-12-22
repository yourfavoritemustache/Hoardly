import { call, put, select, takeLatest } from 'redux-saga/effects'
import _ from 'lodash-es'
import Api from '../modules/api'
import * as c from '../constants/import'
import { loadCollections, removeAllCollections } from './collections/items'
import { createCollection } from './collections/single'
import { writableCollections, isMergeTarget } from '../helpers/import'
import { isGroupId, getGroup } from '../helpers/collections'

const inGroup = (state, groupId, _id) => getGroup(state.collections.groups, groupId).collections?.includes(_id)

export default function* () {
	yield takeLatest(c.IMPORT_FILE_UPLOAD_REQ, fileUpload)
	yield takeLatest(c.IMPORT_PARCEL_SAVE_REQ, parcelSave)
}

function* fileUpload({ file, ignore = false, onSuccess, onFail }) {
	if (ignore) return

	try {
		const { items = [], count } = yield call(Api.upload, 'import/file', { import: file }, { timeout: 0 }, 3)

		yield put({
			type: c.IMPORT_FILE_UPLOAD_SUCCESS,
			items,
			count,
			onSuccess,
			onFail,
		})
	} catch (error) {
		yield put({
			type: c.IMPORT_FILE_UPLOAD_ERROR,
			error,
			onSuccess,
			onFail,
		})
	}
}

function* parcelSave({ ignore = false, onSuccess, onFail }) {
	if (ignore) return

	try {
		yield loadCollections({})
		yield checkTargets()
		yield from_scratch()
		yield process()

		//done
		yield put({
			type: c.IMPORT_PARCEL_SAVE_SUCCESS,
			onSuccess,
			onFail,
		})
	} catch (error) {
		yield put({
			type: c.IMPORT_PARCEL_SAVE_ERROR,
			error,
			onSuccess,
			onFail,
		})
	}
}

//a folder merged into a collection that is gone or read-only fails the import before anything is saved
function* checkTargets() {
	const { import: imp, collections } = yield select()
	const writable = writableCollections(collections.items)
	const missing = imp.file.items.find(
		({ exclude, to }) => !exclude && isMergeTarget(to) && !writable.some(({ _id }) => _id == to),
	)
	if (missing) throw new Error(`${missing.title}: its Collection is gone or read-only, pick another`)
}

//remove all my collections if mode is from_scratch
function* from_scratch() {
	const {
		import: { mode },
	} = yield select()
	if (mode !== 'from_scratch') return

	yield removeAllCollections({})
}

function* process(items, parentId) {
	const state = yield select()

	const existingCollections = writableCollections(state.collections.items)

	//import state
	let {
		import: { file, mode },
	} = state

	//process each
	for (const folder of items || file.items) {
		const { title = '', folders = [], bookmarks = [], exclude, rename, to } = folder

		//an excluded folder's bookmarks and folders count as done
		if (exclude) {
			yield put({ type: c.IMPORT_PARCEL_SAVE_PROGRESS, ...size(folder) })
			continue
		}

		//links outside every folder come untitled and go to Unsorted
		if (!title) {
			yield processBookmarks(bookmarks, -1)
			continue
		}

		//into an existing collection, or a new one in a group, or found by name (and parent) or created
		const collection = isMergeTarget(to)
			? existingCollections.find(({ _id }) => _id == to)
			: yield ensureCollection(
					mode,
					{ title: rename?.trim() || title, parentId: to || parentId },
					// in a chosen group: its top-level collections
					to ? existingCollections.filter(({ _id }) => inGroup(state, to, _id)) : existingCollections,
				)

		if (!collection) throw new Error(`can't create collection ${JSON.stringify({ mode, title, parentId })}`)

		//increment progress for 1 collection
		yield put({
			type: c.IMPORT_PARCEL_SAVE_PROGRESS,
			folders: 1,
		})

		//save all bookmarks
		yield processBookmarks(bookmarks, collection._id)

		//process deeper
		if (folders) yield process(folders, collection._id)
	}
}

//find or create collection
function* ensureCollection(mode, obj, existingCollections) {
	//try to find existing collection with same name and parent
	if (mode === 'new') {
		//same parent; == lets a missing parentId match a top-level one's null; a group's collections are top-level
		const parent = isGroupId(obj.parentId) ? null : obj.parentId
		const found = existingCollections.find(({ title, parentId }) => title === obj.title && parentId == parent)

		if (found) return found
	}

	//create new collection if nothing found
	return yield createCollection({
		obj,
	})
}

//a folder's bookmarks and folders, its own included (Unsorted's untitled one is no folder), as progress counts them
const size = ({ title, folders = [], bookmarks = [] }) =>
	folders.map(size).reduce((a, b) => ({ folders: a.folders + b.folders, bookmarks: a.bookmarks + b.bookmarks }), {
		folders: title ? 1 : 0,
		bookmarks: bookmarks.length,
	})

//process bookmarks by chunks
function* processBookmarks(bookmarks, collectionId) {
	const {
		import: { ignoreTags },
	} = yield select()
	const chunks = _.chunk(bookmarks, 500) //be sure that larger number - larger chance that all of them crash/timeout/etc

	for (const chunk of chunks) {
		const items = chunk.map((item) => ({ ...item, collectionId, ...(ignoreTags && { tags: [] }) }))

		//import mode skips Duplicates and keeps the dates; no page details are fetched
		yield call(Api.post, 'raindrops', { items, import: true }, { timeout: 0 }, 3)

		//update progress
		yield put({
			type: c.IMPORT_PARCEL_SAVE_PROGRESS,
			bookmarks: chunk.length,
		})
	}
}
