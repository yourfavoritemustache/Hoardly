import { useSyncExternalStore } from 'react'
import { createMMKV } from 'react-native-mmkv'
import Api from 'data/modules/api'
import { getBookmark, isDownloaded, putBookmark, removeBookmark } from './store'

// Changes made without a network, oldest first, sent in order once it is back; last write wins on the server.
// `changes`: [{ method, url, data, tempIds }]; `ids`: { tempId: id } for Bookmarks saved offline and since sent;
// `failed`: changes the server refused, kept until the owner is told.
const storage = createMMKV({ id: 'queue' })
const read = (key, blank = []) => JSON.parse(storage.getString(key) || JSON.stringify(blank))
const write = (key, value) => (storage.set(key, JSON.stringify(value)), listeners.forEach((l) => l()))

const listeners = new Set()
const subscribe = (listener) => (listeners.add(listener), () => listeners.delete(listener))
export const pendingCount = () => read('changes').length
export const usePending = () => useSyncExternalStore(subscribe, pendingCount)

// Bookmark endpoints only: saves, edits, moves, Tags, Trash and restores, one or selected, and accesses. Not
// raindrop/file: the shared file may be gone by the time the network is back.
export const queueable = (method, path) =>
	method != 'GET' && /^(raindrops?(\/-?\d+)?|raindrop\/-?\d+\/access)$/.test(path)

// A Bookmark saved offline has a negative id until the server gives it one
let seq = 0
const tempId = () => -(Date.now() * 1000 + (seq++ % 1000))

// Queues the change and answers as the server would; an edit answers with the change only, applied to the Bookmark as
// the app holds it (bookmarks/single saga)
export function queue(method, url, data = {}) {
	const now = new Date().toISOString()
	const change = { method, url, data }
	const res = { result: true, offline: true }
	const id = Number(url.split(/[/?]/)[1])

	if (method == 'POST') {
		const items = (data.items || [data]).map((item) => ({
			collectionId: -1,
			...item,
			_id: tempId(),
			created: now,
			lastUpdate: now,
			domain: domainOf(item.link),
		}))
		// Kept with the downloads, so offline lists show it
		items.forEach(putBookmark)
		change.tempIds = items.map((i) => i._id)
		Object.assign(res, data.items ? { items } : { item: items[0] })
	} else if (url.startsWith('raindrop/')) {
		if (method == 'PUT') res.item = { ...getBookmark(id), _id: id, ...data }
	} else res.modified = data.ids?.length ?? 0

	write('changes', [...read('changes'), change])
	return res
}

function domainOf(link) {
	try {
		return new URL(link).hostname.replace(/^www\./, '')
	} catch {
		return ''
	}
}

// A change made before a Bookmark saved offline was sent names it by its temporary id (6+ digits, never a system
// space such as -1 or -99)
function withIds({ method, url, data }, ids) {
	const real = (id) => ids[id] ?? id
	return {
		method,
		url: url.replace(/^(raindrops?\/)(-\d{6,})/, (m, path, id) => path + real(id)),
		data: data.ids ? { ...data, ids: data.ids.map(real) } : data,
	}
}

const send = { PUT: Api._put, POST: Api._post, DELETE: Api._del }

// While sending, a request without an answer stays queued: it is not queued again (index.js standIn).
// shortcut: during those seconds a change the owner makes fails if the network drops, and one sent online lands
// before older queued ones; tag the queue's own requests if a lost or overwritten change is reported.
// shortcut: a crash between a save's answer and its removal from the queue sends it again (a Duplicate)
export let sending = false

// Sends the queued changes in order until one gets no answer (still offline) or no session. One the server refuses is
// kept in `failed`. Resolves with the Bookmarks saved offline now sent, as [tempId, item].
let running
export const flush = () => (running ??= sendAll().finally(() => (running = undefined)))

async function sendAll() {
	const created = []
	sending = true
	try {
		for (let change; (change = read('changes')[0]);) {
			const ids = read('ids', {})
			const { method, url, data } = withIds(change, ids)
			try {
				const res = await send[method](url, data)
				const items = res.items || (res.item ? [res.item] : [])
				;(change.tempIds || []).forEach((temp, i) => {
					if (!items[i]) return
					ids[temp] = items[i]._id
					created.push([temp, items[i]])
					if (isDownloaded(temp)) (removeBookmark(temp), putBookmark(items[i]))
				})
				write('ids', ids)
			} catch (error) {
				// No answer, no session yet (signing out clears the queue) or a server error: sent next time
				if (error?.status === 0 || error?.status == 401 || error?.status >= 500) break
				// A save refused: offline lists no longer show it
				;(change.tempIds || []).forEach(removeBookmark)
				write('failed', [...read('failed'), { method, url, message: error?.message || String(error) }])
			}
			write('changes', read('changes').slice(1))
		}
		if (!pendingCount()) storage.remove('ids')
	} finally {
		sending = false
	}
	return created
}

// The refused changes not yet reported; reading them clears them
export function takeFailed() {
	const failed = read('failed')
	storage.remove('failed')
	return failed
}

// Signing out: nothing is sent for the next account
export const clearQueue = () => (storage.clearAll(), listeners.forEach((l) => l()))
