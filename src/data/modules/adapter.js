import ApiError from './error'
import { iconUrl, iconOf } from './icons'
import { parseImport } from './import'
import { accessedSuggestions } from '../helpers/access'

// Raindrop endpoints answered by Hoardly's `api` functions and Supabase Auth. Each handler returns Raindrop's JSON shape.
const routes = {
	'GET ping': async ({ rpc }) => ({ result: true, item: await rpc('ping') }),

	// Signed in only when the session has reached the user's highest level (aal2 once TOTP is on)
	'GET user': async ({ rpc, auth }) => {
		const { currentLevel, nextLevel } = await check(auth.mfa.getAuthenticatorAssuranceLevel())
		if (!currentLevel || (nextLevel == 'aal2' && currentLevel != 'aal2')) throw new ApiError({ status: 401 })
		return { result: true, user: await userWithSettings(auth, (await rpc('get_settings'))[0]) }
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

	// All, Unsorted and Trash keep only their view settings
	'PUT collection/:id': async ({ rpc }, data, params, id) => {
		if (spaces[id]) {
			await rpc('update_settings', { patch: { spaces: { [spaces[id]]: toCollectionRow(data).view_settings || {} } } })
			return { result: true }
		}
		const [row] = await rpc('update_collection', { id, patch: toCollectionRow(data) })
		if (!row) throw new ApiError({ status: 404 })
		return { result: true, item: toCollection(row) }
	},

	// Expands or collapses every Collection, sorts them all by name (sort: 'title'), or sets one view for every
	// Collection, All, Unsorted and Trash
	'PUT collections': async ({ rpc }, { view, expanded, sort }) => {
		if ((sort && sort != 'title') || (view && !views[view])) throw new ApiError({ status: 501 })
		const patch = {}
		if (view) patch.view_settings = { view: views[view] }
		if (typeof expanded == 'boolean') patch.expanded = expanded
		if (sort) patch.order_by = 'name'
		if (!Object.keys(patch).length) throw new ApiError({ status: 501 })
		await rpc('update_collections', { patch })
		if (view) {
			const all = Object.fromEntries(Object.values(spaces).map((s) => [s, patch.view_settings]))
			await rpc('update_settings', { patch: { spaces: all } })
		}
		return { result: true }
	},

	// Merges the Collections in ids into `to`
	'PUT collections/merge': async ({ rpc }, { ids, to }) => ({
		result: true,
		modified: await rpc('merge_collections', { ids, to }),
	}),

	// Removes every Collection with no Bookmarks outside Trash, nested ones included
	'PUT collections/clean': async ({ rpc }) => ({ result: true, count: await rpc('remove_empty_collections') }),

	// Also deletes nested Collections and sends their Bookmarks to Trash
	'DELETE collections': async ({ rpc }, { ids }) => ({
		result: true,
		modified: await rpc('delete_collections', { ids }),
	}),

	// The whole list of Groups (Raindrop keeps them on the user), and the settings in config. Config keys Hoardly does
	// not store stay in the browser.
	'PUT user': async ({ rpc, auth }, { groups, config }) => {
		if (!groups && !config) throw new ApiError({ status: 404 })
		if (groups)
			await rpc('set_groups', {
				groups: groups.map(({ title, hidden, collections }) => ({ name: title, collapsed: hidden, collections })),
			})
		const patch = toSettings(config || {})
		const [settings] = Object.keys(patch).length ? await rpc('update_settings', { patch }) : await rpc('get_settings')
		return { result: true, user: await userWithSettings(auth, settings) }
	},

	// Bookmark counts for the sidebar's All, Unsorted and Trash (hidden while empty), with each one's view settings
	'GET user/stats': async ({ rpc }) => {
		const [settings] = await rpc('get_settings')
		const item = async (_id) => ({
			_id,
			count: (await rpc('list_bookmarks', { space: spaces[_id], per_page: 1 }))[0]?.count ?? 0,
			// Trash sorts by deletion unless given a sort of its own
			...toViewSettings({ ...(_id == -99 && { sort: 'deleted' }), ...settings.spaces[spaces[_id]] }, settings.view),
		})
		return { result: true, items: [await item(0), await item(-1), await item(-99)] }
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

	'GET tags/recent': async ({ rpc }) => ({
		result: true,
		items: (await rpc('recent_tags')).map((t) => ({ _id: t.name })),
	}),

	// Hoardly keeps no recent searches
	'GET raindrops/recent/search': async () => ({ result: true, items: [] }),
	'DELETE raindrops/recent/search': async () => ({ result: true, modified: 1 }),

	'GET raindrops/:id': async ({ rpc, storage }, data, params, id) => {
		const rows = await rpc('list_bookmarks', {
			...toSpace(id, params),
			sort: sorts[params.get('sort')] || 'newest',
			page: Number(params.get('page')) || 0,
			per_page: Number(params.get('perpage')) || 50,
		})
		return { result: true, items: (await withFileCovers(storage, rows)).map(toItem), count: rows[0]?.count ?? 0 }
	},

	// Saves at once, without parsing the page first; save_bookmarks sets needs_details for page details.
	// media: the page images the extension read from the tab, kept as the cover picker's choices
	'POST raindrop': async ({ rpc }, data) => {
		const row = { ...toRow(data), ...(data.media?.length && { images: data.media.map((m) => m.link) }) }
		const [saved] = await rpc('save_bookmarks', { items: [row] })
		return { result: true, item: toItem(saved) }
	},

	// The Bookmarks the URL already has, oldest first: the extension's popup opens the first instead of a new one
	'GET import/url/exists': async ({ rpc }, data, params) => ({
		result: true,
		ids: await rpc('find_bookmarks', { url: params.get('url') }),
	}),

	// import: true (from Import) skips Duplicates, keeps the items' dates and fetches no page details
	'POST raindrops': async ({ rpc }, { items, import: isImport }) => {
		const rows = await rpc('save_bookmarks', { items: items.map(toRow), ...(isImport && { import_mode: true }) })
		return { result: true, items: rows.map(toItem) }
	},

	// Import's upload: the files are parsed here, in the browser. duplicates counts links a Bookmark already has.
	// The Android app gives { uri, name, type }: its text is read here.
	'PUT import/file': async ({ rpc }, { import: files }) => {
		const texts = [].concat(files).map(async (f) => (f.uri ? (await fetch(f.uri)).text() : f.text()))
		const { items, count, links } = parseImport(await Promise.all(texts))
		count.duplicates = links.length ? (await rpc('find_urls', { urls: links })).length : 0
		return { result: true, items, count }
	},

	// Upload: the file goes to the private bucket under the owner's folder, then becomes a file Bookmark. Raindrop's types
	// only, up to 50 MB; the bucket refuses the rest too. The Android app gives { uri, name, type }: its bytes are read here.
	'PUT raindrop/file': async ({ rpc, auth, storage }, { file, collectionId }) => {
		const contentType = fileTypes[file.name.split('.').pop().toLowerCase()]
		if (!contentType) throw new ApiError({ status: 415, errorMessage: `${file.name}: this file type is not supported` })
		const tooBig = new ApiError({ status: 413, errorMessage: `${file.name}: files are up to 50 MB` })
		// Checked before reading too: a big video read whole into memory can crash the app
		if (file.size > maxFileSize) throw tooBig
		const body = file.uri ? await (await fetch(file.uri)).arrayBuffer() : file
		const size = body.byteLength ?? body.size
		if (size > maxFileSize) throw tooBig
		const { user } = await check(auth.getUser())
		// Not crypto.randomUUID: Android's Hermes has no crypto
		const path = `${user.id}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
		await check(storage.from('files').upload(path, body, { contentType }))
		const item = {
			...toRow({ collectionId }),
			type: 'file',
			file_path: path,
			file_name: file.name,
			file_size: size,
		}
		try {
			const rows = await rpc('save_bookmarks', { items: [item] })
			return { result: true, item: toItem((await withFileCovers(storage, rows))[0]) }
		} catch (e) {
			// No Bookmark holds the file: remove it, so it is not left behind
			await storage.from('files').remove([path])
			throw e
		}
	},

	// An uploaded file: { url }, a link to it that the signed-in session makes, valid for a minute. With ?download the
	// link saves the file under its own name.
	'GET raindrop/:id/file': async ({ rpc, storage }, data, params, id) => {
		const [row] = await rpc('get_bookmark', { id })
		if (!row?.file_path) throw new ApiError({ status: 404 })
		const download = params.has('download') && row.file_name
		const { signedUrl } = await check(storage.from('files').createSignedUrl(row.file_path, 60, { download }))
		return { url: signedUrl }
	},

	'GET raindrop/:id': async ({ rpc, storage }, data, params, id) => {
		const [row] = await rpc('get_bookmark', { id })
		if (!row) throw new ApiError({ status: 404 })
		const item = toItem((await withFileCovers(storage, [row]))[0])
		// A Duplicate: an older Bookmark outside Trash has its URL; duplicate is the oldest's id
		if (row.url != null && !row.deleted_at) {
			const [oldest] = await rpc('find_bookmarks', { url: row.url })
			if (oldest != null && oldest != id) item.duplicate = oldest
		}
		return { result: true, item }
	},

	// { removed: false } restores from Trash to the Bookmark's own Collection; a move to a Collection restores into it
	'PUT raindrop/:id': async ({ rpc, storage }, data, params, id) => {
		if (data.removed === false || ('collectionId' in data && data.collectionId != -99))
			await rpc('restore_bookmarks', { selection: { ids: [id] } })
		let [row] = await rpc('update_bookmark', { id, patch: toRow(data) })
		if (!row) throw new ApiError({ status: 404 })
		// Dragged in manual order: order is its new index in the space
		if ('order' in data) await rpc('reorder_bookmark', { id, at: data.order })
		// Refresh (reparse): the app has emptied title, description and cover, so the page's details fill them again;
		// Refresh image (imageOnly) empties nothing, the page's cover replaces the Bookmark's
		if (data.pleaseParse) [row] = await rpc('refresh_bookmark', { id, image_only: !!data.pleaseParse.imageOnly })
		return { result: true, item: toItem((await withFileCovers(storage, [row]))[0]) }
	},

	// One access (link, reader or edit view opened); at: when it happened, as the Android app sends offline ones later
	'PUT raindrop/:id/access': async ({ rpc }, { at }, params, id) => {
		await rpc('record_access', { id, at })
		return { result: true }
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

	// Export, as file text, of the selected ids (comma-separated), or with none, every Bookmark in the space
	'GET raindrops/:id/export.html': (ctx, data, params, id) => exportBookmarks(ctx, params, id, 'html'),
	'GET raindrops/:id/export.csv': (ctx, data, params, id) => exportBookmarks(ctx, params, id, 'csv'),

	// Bulk edit of the selected ids, or with none, every Bookmark in the space: move (collectionId, out of Trash too; -99
	// sends to Trash but, unlike bulk delete, never deletes forever), favorite (important) and Tags (a list adds them,
	// [] clears them). modified is the selection's size (the last call's, when Tags and a patch come together).
	// shortcut: screenshot and reparse fail with 501; build them if the owner uses them
	'PUT raindrops/:id': async ({ rpc }, { ids, tags, ...fields }, params, id) => {
		const patch = toRow(fields)
		if (fields.collectionId == -99) patch.trash = true
		const supported = Object.keys(fields).every((k) => k == 'important' || k == 'collectionId')
		if (!supported || !(tags || Object.keys(patch).length)) throw new ApiError({ status: 501 })
		const selection = ids ? { ids } : toSpace(id, params)
		let modified = 0
		// Tags first: a move takes the Bookmarks out of a selected space
		if (tags)
			modified = tags.length
				? await rpc('add_tags', { selection, names: tags })
				: await rpc('clear_tags', { selection })
		if (Object.keys(patch).length) modified = await rpc('update_bookmarks', { selection, patch })
		return { result: true, modified }
	},

	// The filter panel of the Bookmarks found: their Tags and each filter's count
	'GET filters/:id': async ({ rpc }, data, params, id) => {
		const selection = toSpace(id, params)
		const rows = await rpc('list_tags', { ...selection, sort: params.get('tagsSort') == '-count' ? 'count' : 'name' })
		const counts = await rpc('bookmark_filters', selection)
		return {
			result: true,
			tags: rows.map((t) => ({ _id: t.name, count: t.count })),
			important: { count: counts.favorites },
			notag: { count: counts.notag },
			note: { count: counts.note },
			reminder: { count: counts.reminder },
			duplicate: { count: counts.duplicates },
			accessed: accessedSuggestions.map(({ value }) => ({ _id: value, count: counts.accessed[value] })),
			types: counts.types.map((t) => ({ _id: t.type, count: t.count })),
			created: counts.months.map((m) => ({ _id: m.month, count: m.count })),
		}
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

	// Personal tokens (Hoardly's own endpoints; Raindrop has none). Only POST returns the token, once.
	'GET tokens': async ({ rpc }) => ({ result: true, items: await rpc('list_tokens') }),
	'POST tokens': async ({ rpc }, { name }) => ({ result: true, item: (await rpc('create_token', { name }))[0] }),
	'DELETE token/:id': async ({ rpc }, data, params, id) => ({ result: (await rpc('revoke_token', { id })) > 0 }),

	// Site rules (Hoardly's own endpoints): items is every Site with a rule, { site, name, title, description, changed,
	// pieces }. PUT saves a Site's formats, DELETE brings back the shipped ones; preview fills formats from an example.
	'GET siterules': async ({ rpc }) => ({ result: true, items: await rpc('get_site_rules') }),
	'PUT siterules': async ({ rpc }, { site, title, description }) => ({
		result: true,
		items: await rpc('save_site_rule', { site, title, description }),
	}),
	'DELETE siterules': async ({ rpc }, { site }) => ({ result: true, items: await rpc('reset_site_rule', { site }) }),
	'POST siterules/preview': async ({ rpc }, { site, title, description }) => ({
		result: true,
		item: await rpc('preview_site_rule', { site, title, description }),
	}),

	// Automatic backups (Hoardly's own endpoints): { frequency, items }. PUT changes the frequency, POST backs up now.
	'GET backups': async ({ rpc }) => ({ result: true, ...(await rpc('get_backups')) }),
	'PUT backups': async ({ rpc }, { frequency }) => ({
		result: true,
		...(await rpc('set_backup_frequency', { frequency })),
	}),
	'POST backups': async ({ rpc }) => ({ result: true, ...(await rpc('backup_now')) }),
	// { url }: a minute-long link that downloads the backup's file
	'GET backup/:id/html': (ctx, data, params, id) => backupUrl(ctx, id, 'html'),
	'GET backup/:id/csv': (ctx, data, params, id) => backupUrl(ctx, id, 'csv'),
}

async function backupUrl({ rpc, storage }, id, ext) {
	const backup = (await rpc('get_backups')).items.find((b) => b.id == id && b.status == 'done')
	if (!backup) throw new ApiError({ status: 404 })
	const download = `hoardly-backup-${backup.created_at.slice(0, 10)}.${ext}`
	const { signedUrl } = await check(storage.from('backups').createSignedUrl(`${backup.path}.${ext}`, 60, { download }))
	return { url: signedUrl }
}

// Raindrop's special collection ids
const spaces = { [-1]: 'unsorted', 0: 'all', [-99]: 'trash' }

// Raindrop's view and sort names → Hoardly's, and back
const views = { list: 'list', simple: 'headlines', grid: 'grid', masonry: 'moodboard' }
const sorts = {
	'-created': 'newest',
	created: 'oldest',
	title: 'name',
	domain: 'domain',
	sort: 'manual',
	'-deleted': 'deleted',
	score: 'relevance',
	random: 'random',
}
// Raindrop's upload types by extension (the browser often gives no type for .md), as the files bucket allows them
const fileTypes = {
	jpg: 'image/jpeg',
	jpeg: 'image/jpeg',
	gif: 'image/gif',
	png: 'image/png',
	webp: 'image/webp',
	heic: 'image/heic',
	mp4: 'video/mp4',
	mov: 'video/quicktime',
	wmv: 'video/x-ms-wmv',
	webm: 'video/webm',
	mp3: 'audio/mpeg',
	wav: 'audio/wav',
	aif: 'audio/aiff',
	aiff: 'audio/aiff',
	flac: 'audio/flac',
	epub: 'application/epub+zip',
	pdf: 'application/pdf',
	md: 'text/markdown',
	txt: 'text/plain',
}
const maxFileSize = 50 * 1024 * 1024

const invert = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [v, k]))
const tagSorts = { _id: 'name', '-count': 'count' }
const appViews = invert(views)
const appSorts = invert(sorts)
const appTagSorts = invert(tagSorts)

// Raindrop collection id and query → { space, search } of list_bookmarks; the search's operators and filters are parsed in SQL
// nested=true takes in the Bookmarks of the Collections nested in it (`<id>+`)
function toSpace(id, params) {
	const nested = params.get('nested') == 'true' ? '+' : ''
	return { space: spaces[id] || `${id}${nested}`, search: params.get('search') || '' }
}

function exportBookmarks({ rpc }, params, id, format) {
	const ids = params.get('ids')
	const selection = ids ? { ids: ids.split(',').map(Number) } : toSpace(id, params)
	return rpc('export_bookmarks', { selection, format })
}

// Rows with an uploaded image and no cover of their own get file_cover: the image, through a link the signed-in session
// makes, valid for an hour. Never stored, so the bucket stays private. One Storage request for all rows.
async function withFileCovers(storage, rows) {
	const images = rows.filter((r) => r.file_path && !r.cover_url && /\.(jpe?g|gif|png|webp)$/i.test(r.file_name))
	if (!images.length) return rows
	const signed = await check(
		storage.from('files').createSignedUrls(
			images.map((r) => r.file_path),
			3600,
		),
	)
	const urls = Object.fromEntries(signed.map((s) => [s.path, s.signedUrl]))
	return rows.map((r) => (urls[r.file_path] ? { ...r, file_cover: urls[r.file_path] } : r))
}

// Bookmark row → Raindrop item
function toItem(row) {
	return {
		_id: row.id,
		title: row.title,
		excerpt: row.description,
		// An uploaded file has no url: its link is the app page that opens it (routes/file)
		link: row.url ?? `/file/${row.id}`,
		domain: row.domain,
		// Shows "File" for the domain, hides the link field and offers Download
		...(row.url == null && { fileType: row.type }),
		cover: row.cover_url || row.file_cover || '',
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
		// Issue log, newest first: [{ reason, retry_at, created_at }]
		issues: row.issues || [],
		// null when never accessed
		lastAccess: row.accessed_at,
		accessCount: row.access_count,
	}
}

// Raindrop item (or the changed part of one) → Bookmark columns; fields Hoardly does not store are dropped
function toRow(item) {
	const row = {}
	if ('title' in item) row.title = item.title
	if ('excerpt' in item) row.description = item.excerpt
	if ('pageTitle' in item) row.page_title = item.pageTitle
	if ('pageExcerpt' in item) row.page_description = item.pageExcerpt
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
		...toViewSettings(row.view_settings, 'list'),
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
	if ('cover' in item) row.icon = iconOf(item.cover?.[0]) || null
	const view = {}
	if ('view' in item) view.view = views[item.view]
	if ('raindropsSort' in item) view.sort = sorts[item.raindropsSort]
	if ('raindropsHide' in item) view.hide = item.raindropsHide
	if (Object.keys(view).length) row.view_settings = view
	return row
}

// A space's view settings ({view, sort, hide}; the view defaults to defaultView) → Raindrop collection fields.
// raindropsHide lists hidden card fields as '<view>_<field>'; with no raindropsSort the app's default sort applies.
function toViewSettings({ view, sort, hide } = {}, defaultView) {
	return { view: appViews[view || defaultView], raindropsSort: appSorts[sort], raindropsHide: hide || [] }
}

// Raindrop user config → settings columns; keys Hoardly does not store are dropped.
// add_default_collection: 0 is the Collection used last, -1 Unsorted.
function toSettings(config) {
	const s = {}
	if ('default_collection_view' in config) s.view = views[config.default_collection_view]
	if ('raindrops_sort' in config) s.sort = sorts[config.raindrops_sort]
	if ('add_default_collection' in config) {
		const id = Number(config.add_default_collection)
		s.last_collection = id == 0
		if (id) s.collection_id = id > 0 ? id : null
	}
	if ('raindrops_buttons' in config) s.buttons = config.raindrops_buttons
	if ('theme' in config) s.theme = { day: 'light', night: 'night' }[config.theme]
	if ('reminder_email' in config) s.reminder_email = Boolean(config.reminder_email)
	if ('tags_sort' in config) s.tags_sort = tagSorts[config.tags_sort]
	if ('raindrops_search_by_score' in config) s.search_by_relevance = Boolean(config.raindrops_search_by_score)
	return s
}

// The signed-in user with get_settings: the Groups (Raindrop's hidden is a collapsed Group) and config
async function userWithSettings(auth, s) {
	return {
		...(await currentUser(auth)),
		groups: s.groups.map((g) => ({ title: g.name, hidden: g.collapsed, sort: g.position, collections: g.collections })),
		config: {
			default_collection_view: appViews[s.view],
			raindrops_sort: appSorts[s.sort],
			add_default_collection: s.last_collection ? 0 : (s.collection_id ?? -1),
			raindrops_buttons: s.buttons,
			// Hoardly's own: off, Reminders reach the owner only as Android notifications
			reminder_email: s.reminder_email,
			tags_sort: appTagSorts[s.tags_sort],
			raindrops_search_by_score: s.search_by_relevance,
			// No theme: the app follows the device
			...(s.theme && { theme: s.theme == 'night' ? 'night' : 'day' }),
		},
	}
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
		return route?.(
			{ rpc, auth: client.auth, storage: client.storage },
			data,
			new URLSearchParams(query),
			id && Number(id),
		)
	}
}

// Unwraps a Supabase Auth { data, error } answer
async function check(answer) {
	const { data, error } = await answer
	if (error) throw new ApiError({ status: error.status, error: error.code, errorMessage: error.message })
	return data
}
