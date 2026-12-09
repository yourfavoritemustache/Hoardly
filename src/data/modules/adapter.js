import ApiError from './error'
import { iconUrl, iconOf } from './icons'
import { parseImport } from './import'

// Raindrop endpoints answered by Hoardly's `api` functions and Supabase Auth. Each handler returns Raindrop's JSON shape.
const routes = {
	'GET ping': async ({ rpc }) => ({ result: true, item: await rpc('ping') }),

	// Signed in only when the session has reached the user's highest level (aal2 once TOTP is on)
	'GET user': async ({ rpc, auth }) => {
		const { currentLevel, nextLevel } = await check(auth.mfa.getAuthenticatorAssuranceLevel())
		if (!currentLevel || (nextLevel == 'aal2' && currentLevel != 'aal2')) throw new ApiError({ status: 401 })
		return { result: true, user: { ...(await currentUser(auth)), groups: await getGroups(rpc) } }
	},

	// { tfa } is the TOTP factor to verify at POST auth/tfa
	'POST auth/email/login': async ({ auth }, { email, password }) => {
		const { user } = await check(auth.signInWithPassword({ email, password }))
		const { currentLevel, nextLevel } = await check(auth.mfa.getAuthenticatorAssuranceLevel())
		if (nextLevel == 'aal2' && currentLevel != 'aal2')
			return { tfa: user.factors.find((f) => f.factor_type == 'totp' && f.status == 'verified').id }
		return { result: true }
	},

	'POST auth/tfa': async ({ auth }, { token, code }) => {
		await check(auth.mfa.challengeAndVerify({ factorId: token, code }))
		return { result: true }
	},

	'GET auth/logout': async ({ auth }, data, params) => {
		await check(auth.signOut({ scope: params.has('all') ? 'global' : 'local' }))
		return { result: true }
	},

	// TOTP setup: GET makes the secret, POST checks the first code. An unfinished setup is replaced.
	'GET user/tfa': async ({ auth }) => {
		const { all } = await check(auth.mfa.listFactors())
		for (const { id } of all.filter((f) => f.factor_type == 'totp' && f.status == 'unverified'))
			await check(auth.mfa.unenroll({ factorId: id }))
		const { totp } = await check(auth.mfa.enroll({ factorType: 'totp' }))
		return { secret: totp.secret, qrCode: totp.qr_code }
	},

	'POST user/tfa': async ({ auth }, { code }) => {
		const { all } = await check(auth.mfa.listFactors())
		const factor = all.find((f) => f.factor_type == 'totp' && f.status == 'unverified')
		await check(auth.mfa.challengeAndVerify({ factorId: factor.id, code }))
		return { result: true, user: await currentUser(auth) }
	},

	'DELETE user/tfa': async ({ auth }, { code }) => {
		const { totp } = await check(auth.mfa.listFactors())
		await check(auth.mfa.challengeAndVerify({ factorId: totp[0].id, code }))
		await check(auth.mfa.unenroll({ factorId: totp[0].id }))
		return { result: true, user: await currentUser(auth) }
	},

	'GET collections/all': async ({ rpc }) => ({
		result: true,
		items: (await rpc('list_collections')).map(toCollection),
	}),

	'GET collection/:id': async ({ rpc }, data, params, id) => {
		const row = (await rpc('list_collections')).find((r) => r.id == id)
		if (!row) throw new ApiError({ status: 404 })
		return { result: true, item: toCollection(row) }
	},

	'POST collection': async ({ rpc }, data) => {
		const [row] = await rpc('save_collection', { item: toCollectionRow(data) })
		return { result: true, item: toCollection(row) }
	},

	'PUT collection/:id': async ({ rpc }, data, params, id) => {
		const [row] = await rpc('update_collection', { id, patch: toCollectionRow(data) })
		if (!row) throw new ApiError({ status: 404 })
		return { result: true, item: toCollection(row) }
	},

	// Also deletes nested Collections and sends their Bookmarks to Trash
	'DELETE collections': async ({ rpc }, { ids }) => ({
		result: true,
		modified: await rpc('delete_collections', { ids }),
	}),

	// The whole list of Groups; Raindrop keeps them on the user
	'PUT user': async ({ rpc }, { groups }) => {
		if (!groups) throw new ApiError({ status: 404 })
		await rpc('set_groups', {
			groups: groups.map(({ title, hidden, collections }) => ({ name: title, collapsed: hidden, collections })),
		})
		return { result: true, user: { groups: await getGroups(rpc) } }
	},

	// Bookmark counts for the sidebar's All, Unsorted and Trash (hidden while empty)
	'GET user/stats': async ({ rpc }) => {
		const count = async (space) => (await rpc('list_bookmarks', { space, per_page: 1 }))[0]?.count ?? 0
		return {
			result: true,
			items: [
				{ _id: 0, count: await count('all') },
				{ _id: -1, count: await count('unsorted') },
				{ _id: -99, count: await count('trash') },
			],
		}
	},

	// -99 empties Trash
	'DELETE collection/:id': async ({ rpc }, data, params, id) => {
		if (id == -99) await rpc('empty_trash')
		else await rpc('delete_collections', { ids: [id] })
		return { result: true }
	},

	// New each time, so a space reloads whenever it is opened. The app takes a moved or restored Bookmark out of its
	// old space itself but relies on this reload to show it in the new one; the Tag list reloads the same way.
	// shortcut: reloads even when nothing changed; return a data version from the database if the extra loads show
	'GET collection/:id/lastAction': async () => ({ result: true, lastAction: String(Math.random()), version: '' }),

	'GET raindrops/:id': async ({ rpc }, data, params, id) => {
		const rows = await rpc('list_bookmarks', {
			...toSpace(id, params),
			// shortcut: sorts other than newest/oldest/relevance fall back to newest; add them to list_bookmarks when sorting by name, domain or manual order is built
			sort: { created: 'oldest', score: 'relevance' }[params.get('sort')] || 'newest',
			page: Number(params.get('page')) || 0,
			per_page: Number(params.get('perpage')) || 50,
		})
		return { result: true, items: rows.map(toItem), count: rows[0]?.count ?? 0 }
	},

	// Saves at once, without parsing the page first; save_bookmarks sets needs_details for page details
	'POST raindrop': async ({ rpc }, data) => {
		const [row] = await rpc('save_bookmarks', { items: [toRow(data)] })
		return { result: true, item: toItem(row) }
	},

	// import: true (from Import) skips Duplicates, keeps the items' dates and fetches no page details
	'POST raindrops': async ({ rpc }, { items, import: isImport }) => {
		const rows = await rpc('save_bookmarks', { items: items.map(toRow), ...(isImport && { import_mode: true }) })
		return { result: true, items: rows.map(toItem) }
	},

	// Import's upload: the files are parsed here, in the browser. duplicates counts links a Bookmark already has.
	'PUT import/file': async ({ rpc }, { import: files }) => {
		const { items, count, links } = parseImport(await Promise.all([].concat(files).map((f) => f.text())))
		count.duplicates = links.length ? (await rpc('find_urls', { urls: links })).length : 0
		return { result: true, items, count }
	},

	'GET raindrop/:id': async ({ rpc }, data, params, id) => {
		const [row] = await rpc('get_bookmark', { id })
		if (!row) throw new ApiError({ status: 404 })
		return { result: true, item: toItem(row) }
	},

	// { removed: false } restores from Trash to the Bookmark's own Collection; a move to a Collection restores into it
	'PUT raindrop/:id': async ({ rpc }, data, params, id) => {
		if (data.removed === false || ('collectionId' in data && data.collectionId != -99))
			await rpc('restore_bookmarks', { selection: { ids: [id] } })
		let [row] = await rpc('update_bookmark', { id, patch: toRow(data) })
		if (!row) throw new ApiError({ status: 404 })
		// Refresh (reparse): the app has emptied title, description and cover, so the page's details fill them again
		if (data.pleaseParse) [row] = await rpc('refresh_bookmark', { id })
		return { result: true, item: toItem(row) }
	},

	// To Trash; from Trash, forever
	'DELETE raindrop/:id': async ({ rpc }, data, params, id) => {
		await rpc('delete_bookmarks', { selection: { ids: [id] } })
		return { result: true }
	},

	// The selected ids, or with none, every Bookmark in the space (select all)
	'DELETE raindrops/:id': async ({ rpc }, { ids } = {}, params, id) => {
		const modified = await rpc('delete_bookmarks', { selection: ids ? { ids } : toSpace(id, params) })
		return { result: true, modified }
	},

	// Bulk edit of the selected ids, or with none, every Bookmark in the space. Tags: a list adds them, [] clears them.
	// shortcut: only Tags; bulk move, favorite and the rest fail with 501 until built
	'PUT raindrops/:id': async ({ rpc }, { ids, tags, ...rest }, params, id) => {
		if (!tags || Object.keys(rest).length) throw new ApiError({ status: 501 })
		const selection = ids ? { ids } : toSpace(id, params)
		const modified = tags.length
			? await rpc('add_tags', { selection, names: tags })
			: await rpc('clear_tags', { selection })
		return { result: true, modified }
	},

	// The Tags of the Bookmarks found, and in All (0) the Duplicates count
	// shortcut: the sidebar's other filters stay empty; add them when filtering by type, Note, Reminder or date is built
	'GET filters/:id': async ({ rpc }, data, params, id) => {
		const { space, search } = toSpace(id, params)
		const rows = await rpc('list_tags', { space, search, sort: params.get('tagsSort') == '-count' ? 'count' : 'name' })
		const answer = { result: true, tags: rows.map((t) => ({ _id: t.name, count: t.count })) }
		if (space == 'all')
			answer.duplicate = { count: (await rpc('list_bookmarks', { space: 'duplicates', per_page: 1 }))[0]?.count ?? 0 }
		return answer
	},

	// Merges into the Tag already called replace, if any
	'PUT tags/:id': async ({ rpc }, { tag, replace }) => {
		await rpc('rename_tag', { old: tag, new: replace })
		return { result: true }
	},

	'DELETE tag': async ({ rpc }, data, params) => {
		await rpc('delete_tags', { names: [params.get('tag')] })
		return { result: true }
	},
}

// Raindrop's special collection ids
const spaces = { [-1]: 'unsorted', 0: 'all', [-99]: 'trash' }

// Raindrop's filters answered as spaces
const filterSpaces = { '❤️': 'favorites', 'duplicate:true': 'duplicates' }

// Raindrop collection id and query → { space, search } of list_bookmarks; the search's operators are parsed in SQL.
// A filter's word picks the space and leaves the search.
// shortcut: a filter's space ignores the collection id (Duplicates are offered in All only); filter by both once filters are built
function toSpace(id, params) {
	const words = (params.get('search') || '').split(' ')
	const filter = words.find((w) => filterSpaces[w])
	return {
		space: filterSpaces[filter] || spaces[id] || String(id),
		search: words.filter((w) => w != filter).join(' '),
	}
}

// Bookmark row → Raindrop item
function toItem(row) {
	return {
		_id: row.id,
		title: row.title,
		excerpt: row.description,
		link: row.url,
		domain: row.domain,
		cover: row.cover_url || '',
		favicon: row.favicon_url || '',
		// The cover picker's choices: the page's images, and a cover set by URL
		media: [...new Set([row.cover_url, ...(row.images || [])])].filter(Boolean).map((link) => ({ link })),
		// Page details still to come
		reparse: row.needs_details,
		note: row.note,
		important: row.favorite,
		type: row.type,
		created: row.created_at,
		lastUpdate: row.updated_at,
		collectionId: row.deleted_at ? -99 : (row.collection_id ?? -1),
		reminder: row.remind_at ? { date: row.remind_at } : undefined,
		tags: row.tags,
	}
}

// Raindrop item (or the changed part of one) → Bookmark columns; fields Hoardly does not store are dropped
function toRow(item) {
	const row = {}
	if ('title' in item) row.title = item.title
	if ('excerpt' in item) row.description = item.excerpt
	if ('link' in item) row.url = item.link
	if ('note' in item) row.note = item.note
	if ('important' in item) row.favorite = Boolean(item.important)
	if ('cover' in item) row.cover_url = item.cover || null
	if ('type' in item) row.type = item.type
	// -99 is Trash, not a Collection: a Bookmark in Trash keeps its own
	if ('collectionId' in item && item.collectionId != -99)
		row.collection_id = item.collectionId > 0 ? item.collectionId : null
	if ('reminder' in item) row.remind_at = item.reminder?.date || null
	if ('tags' in item) row.tags = item.tags
	// Kept by save_bookmarks in import mode only
	if (item.created) row.created_at = item.created
	if (item.lastUpdate) row.updated_at = item.lastUpdate
	return row
}

// Collection row → Raindrop collection
function toCollection(row) {
	return {
		_id: row.id,
		title: row.name,
		count: row.count,
		expanded: row.expanded,
		view: row.view_settings.view,
		sort: row.position,
		parentId: row.parent_id,
		cover: row.icon ? [iconUrl(row.icon)] : [],
		created: row.created_at,
		author: true,
		access: { level: 4, draggable: true },
	}
}

// Raindrop collection (or the changed part of one) → Collection columns.
// parentId 'root' (or none) is the top level; order is the index among siblings.
function toCollectionRow(item) {
	const row = {}
	if ('title' in item) row.name = item.title
	if ('parentId' in item) row.parent_id = Number(item.parentId) || null
	if ('order' in item) row.position = item.order
	if ('expanded' in item) row.expanded = item.expanded
	if ('view' in item) row.view_settings = { view: item.view }
	if ('cover' in item) row.icon = iconOf(item.cover?.[0]) || null
	return row
}

// The Groups in Raindrop's shape; Raindrop's hidden is a collapsed Group
async function getGroups(rpc) {
	const [{ groups }] = await rpc('get_settings')
	return groups.map((g) => ({ title: g.name, hidden: g.collapsed, sort: g.position, collections: g.collections }))
}

async function currentUser(auth) {
	const { user } = await check(auth.getUser())
	const factors = (user.factors || []).filter((f) => f.status == 'verified')
	return {
		_id: user.id,
		email: user.email,
		name: user.email,
		emailConfirmed: Boolean(user.email_confirmed_at),
		password: true,
		registered: user.created_at,
		// The user reducer ignores a user whose lastUpdate is unchanged; turning TOTP on or off must count
		lastUpdate: [user.updated_at, ...factors.map((f) => f.id)].join(' '),
		tfa: { enabled: factors.length > 0 },
	}
}

// Returns call(method, url, data): a promise for routed endpoints, undefined for the rest.
export default function adapter(client) {
	async function rpc(fn, args) {
		const { data, error, status } = await client.rpc(fn, args)
		if (error) throw new ApiError({ status, error: error.code, errorMessage: error.message })
		return data
	}

	// A numeric path segment is the route's :id
	return (method, url, data) => {
		const [path, query] = url.split('?')
		const idSegment = /\/(-?\d+)(?=\/|$)/
		const id = path.match(idSegment)?.[1]
		const route = routes[`${method} ${path.replace(idSegment, '/:id')}`]
		return route?.({ rpc, auth: client.auth }, data, new URLSearchParams(query), id && Number(id))
	}
}

// Unwraps a Supabase Auth { data, error } answer
async function check(answer) {
	const { data, error } = await answer
	if (error) throw new ApiError({ status: error.status, error: error.code, errorMessage: error.message })
	return data
}
