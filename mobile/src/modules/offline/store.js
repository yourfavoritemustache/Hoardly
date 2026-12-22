import { createMMKV } from 'react-native-mmkv'

// Downloaded Bookmarks, apart from the Redux store so list reloads never trim them. Each is kept as the server's item
// (`bookmark:<id>`, JSON); its cover as a data URL under its address (`cover:<url>`), shared by Bookmarks with the same
// cover. Also Collections' icons, as data URLs under their address (`icon:<url>`).
const storage = createMMKV({ id: 'offline' })

const bookmarkKey = (id) => `bookmark:${id}`
const coverKey = (url) => `cover:${url}`

export const getBookmark = (id) => {
	const json = storage.getString(bookmarkKey(id))
	return json ? JSON.parse(json) : undefined
}

export const allBookmarks = () =>
	storage
		.getAllKeys()
		.filter((key) => key.startsWith('bookmark:'))
		.map((key) => JSON.parse(storage.getString(key)))

export const isDownloaded = (id) => storage.getString(bookmarkKey(id)) != undefined

export const putBookmark = (item) => storage.set(bookmarkKey(item._id), JSON.stringify(item))

export const getCover = (url) => (url ? storage.getString(coverKey(url)) : undefined)

export const putCover = (url, dataUrl) => storage.set(coverKey(url), dataUrl)

const iconKey = (url) => `icon:${url}`

export const getIcon = (url) => (url ? storage.getString(iconKey(url)) : undefined)

export const putIcon = (url, dataUrl) => storage.set(iconKey(url), dataUrl)

export const dropIconsExcept = (urls) => {
	const keep = new Set(urls.map(iconKey))
	for (const key of storage.getAllKeys()) if (key.startsWith('icon:') && !keep.has(key)) storage.remove(key)
}

// The cover goes too when no other downloaded Bookmark has it
export function removeBookmark(id) {
	const item = getBookmark(id)
	if (!item) return
	storage.remove(bookmarkKey(id))
	dropCoverIfUnused(item.cover)
}

export function dropCoverIfUnused(url) {
	if (url && !allBookmarks().some((b) => b.cover == url)) storage.remove(coverKey(url))
}

export const clear = () => storage.clearAll()
