import { useEffect, useState } from 'react'
import Api from 'data/modules/api'
import {
	getBookmark,
	allBookmarks,
	isDownloaded,
	putBookmark,
	getCover,
	putCover,
	removeBookmark,
	dropCoverIfUnused,
	getIcon,
	putIcon,
	dropIconsExcept,
	clear,
} from './store'
import { queue, queueable, sending } from './queue'

export const OFFLINE_DOWNLOAD = 'OFFLINE_DOWNLOAD'

// Downloads for offline use the Bookmarks in `ids`, every Bookmark of the space `spaceId` (its search included), or
// every Bookmark of the Collections in `collectionIds`, or in Group `groupId`, and of their nested Collections
export const downloadOffline = ({ ids, spaceId, collectionIds, groupId }) => ({
	type: OFFLINE_DOWNLOAD,
	ids,
	spaceId,
	collectionIds,
	groupId,
})

export const downloadedCount = () => allBookmarks().length

// The space of every downloaded Bookmark, listed on the home screen while offline
export const OFFLINE_SPACE = -2

// Offline from a request the server never answered until one it answers
let offline = false
const listeners = new Set()
export function setOffline(value) {
	if (value == offline) return
	offline = value
	listeners.forEach((listener) => listener())
}
const subscribe = (listener) => (listeners.add(listener), () => listeners.delete(listener))
// Not useSyncExternalStore: a change while the screen is frozen, under others in the stack, makes it render forever
export function useOffline() {
	const [value, setValue] = useState(offline)
	useEffect(() => {
		const update = () => setValue(offline)
		// It may have changed since the first render
		update()
		return subscribe(update)
	}, [])
	return value
}

export const removeDownloads = clear

// The cover saved on the phone, else its address
export const coverSource = (url) => getCover(url) || url

// The same for a Collection's icon
export const iconSource = (url) => getIcon(url) || url

const perPage = 200
// Bigger covers are skipped: the Bookmark is still downloaded, without its cover
const maxCover = 1024 * 1024

// Every Bookmark of a space, from the server only: a download never counts what the phone already holds
export async function fetchSpace(spaceId, search = '') {
	const items = []
	for (let page = 0; ; page++) {
		const res = await Api._get(
			`raindrops/${parseInt(spaceId) || 0}?search=${encodeURIComponent(search)}&perpage=${perPage}&page=${page}`,
		)
		if (res.offline) throw Object.assign(new Error('offline'), { offline: true })
		items.push(...res.items)
		if (res.items.length < perPage || items.length >= res.count) break
	}
	return items
}

// Saves the items and their covers, four covers at a time
export async function save(items) {
	for (const item of items) putBookmark(item)
	const covers = [...new Set(items.map((item) => item.cover).filter(Boolean))]
	for (let i = 0; i < covers.length; i += 4) await Promise.all(covers.slice(i, i + 4).map(saveCover))
}

// A downloaded Bookmark the server sent again takes its new details; a changed cover replaces the old one.
// shortcut: an uploaded image's cover is a link made for each load, so its cover downloads again each time; key it by
// file_path if that costs too much
export async function refresh(items) {
	for (const item of items) {
		if (!item?._id || !isDownloaded(item._id)) continue
		const old = getBookmark(item._id)
		putBookmark(item)
		if (old.cover != item.cover) {
			dropCoverIfUnused(old.cover)
			await saveCover(item.cover)
		}
	}
}

export const remove = (ids) => ids.forEach(removeBookmark)

// Keeps the icons of these Collections on the phone, and no others
export async function saveIcons(collections) {
	const urls = [...new Set(collections.map(({ cover }) => cover?.[0]).filter(Boolean))]
	dropIconsExcept(urls)
	const missing = urls.filter((url) => !getIcon(url))
	for (let i = 0; i < missing.length; i += 4)
		await Promise.all(
			missing.slice(i, i + 4).map(async (url) => {
				const image = await fetchImage(url)
				if (image) putIcon(url, image)
			}),
		)
}

async function saveCover(url) {
	if (!url || getCover(url)) return
	const image = await fetchImage(url)
	if (image) putCover(url, image)
}

// An image as a data URL, or undefined when it can't be reached, is no image or is too big
async function fetchImage(url) {
	try {
		const res = await fetch(url)
		const type = res.headers.get('content-type') || ''
		if (!res.ok || !type.startsWith('image/')) return
		const buffer = await res.arrayBuffer()
		if (buffer.byteLength > maxCover) return
		return `data:${type};base64,${toBase64(buffer)}`
	} catch {
		// Unreachable: the Bookmark or Collection goes without it
	}
}

function toBase64(buffer) {
	const bytes = new Uint8Array(buffer)
	let binary = ''
	for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
	return btoa(binary)
}

// Answers a request the server never got an answer to from the downloads: a Bookmark, or a space's downloaded
// Bookmarks. A search with a filter (`type:`, `reminder:`) is not answered, so it fails as it would without downloads.
// A change to Bookmarks is queued, to be sent once back online (./queue).
export async function standIn(method, url, error, data) {
	setOffline(true)
	const [path, query] = url.split('?')
	const params = new URLSearchParams(query)

	if (!sending && queueable(method, path)) return queue(method, url, data)

	if (method == 'GET') {
		// The share sheet's duplicate check: a downloaded Bookmark with the link
		if (path == 'import/url/exists')
			return {
				result: true,
				ids: allBookmarks()
					.filter((b) => b.link == params.get('url'))
					.map((b) => b._id),
			}

		const single = path.match(/^raindrop\/(-?\d+)$/)
		if (single) {
			const item = getBookmark(single[1])
			if (item) return { result: true, item, offline: true }
		}

		const space = path.match(/^raindrops\/(-?\d+)$/)
		const words = (params.get('search') || '').toLowerCase().split(/\s+/).filter(Boolean)
		if (space && !words.some((w) => w.includes(':'))) {
			const found = sort(
				allBookmarks().filter((item) => inSpace(item, Number(space[1])) && words.every((w) => matches(item, w))),
				params.get('sort'),
			)
			const page = Number(params.get('page')) || 0
			const per = Number(params.get('perpage')) || 50
			return { result: true, items: found.slice(page * per, (page + 1) * per), count: found.length, offline: true }
		}
	}

	throw error
}

// 0 is All (outside Trash), as is the offline space; -1 Unsorted, -99 Trash
const inSpace = (item, spaceId) =>
	spaceId == 0 || spaceId == OFFLINE_SPACE ? item.collectionId != -99 : item.collectionId == spaceId

// A word matches the title, description, link, Note or a Tag; #word matches a Tag exactly
function matches(item, word) {
	const tags = (item.tags || []).map((t) => t.toLowerCase())
	if (word.startsWith('#')) return tags.includes(word.slice(1))
	return [item.title, item.excerpt, item.link, item.note, ...tags].join('\n').toLowerCase().includes(word)
}

// Newest first unless sorted oldest first, by title or by domain
function sort(items, by) {
	const key = { title: (i) => (i.title || '').toLowerCase(), domain: (i) => i.domain || '' }[by]
	if (key) return items.sort((a, b) => key(a).localeCompare(key(b)))
	const sorted = items.sort((a, b) => String(b.created).localeCompare(String(a.created)))
	return by == 'created' ? sorted.reverse() : sorted
}
