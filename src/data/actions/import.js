import wrapFunc from '../utils/wrapFunc'
import * as c from '../constants/import'

export const upload = (file, onSuccess, onFail) => ({
	type: c.IMPORT_FILE_UPLOAD_REQ,
	file,
	onSuccess: wrapFunc(onSuccess),
	onFail: wrapFunc(onFail),
})

export const setMode = (mode) => ({
	type: c.IMPORT_SET_MODE,
	mode,
})

export const parcelSave = (onSuccess, onFail) => ({
	type: c.IMPORT_PARCEL_SAVE_REQ,
	onSuccess: wrapFunc(onSuccess),
	onFail: wrapFunc(onFail),
})

export const cancel = () => ({
	type: c.IMPORT_CANCEL,
})

// customize (the folder tree is shown) or ignoreTags
export const setOption = (key, value) => ({
	type: c.IMPORT_SET_OPTION,
	key,
	value,
})

// path: the folder's index at each level. set: exclude, rename, or to (top-level only: a Group's or Collection's _id)
export const setFolder = (path, set) => ({
	type: c.IMPORT_FOLDER_SET,
	path,
	set,
})
