import { describe, it, expect, vi } from 'vitest'
import adapter from './adapter'
import ApiError from './error'
import { iconUrl } from './icons'
import { fakeClient, fakeRpc, fakeAuth } from './fakeSupabase'

describe('adapter', () => {
	it('routes a Raindrop endpoint to an api function', async () => {
		const client = fakeClient({ data: 'pong', error: null, status: 200 })
		expect(await adapter(client)('GET', 'ping')).toEqual({ result: true, item: 'pong' })
		expect(client.calls).toEqual([['ping', undefined]])
	})

	it('leaves endpoints it does not know to the caller', () => {
		const client = fakeClient({})
		expect(adapter(client)('GET', 'user/avatar')).toBeUndefined()
		expect(client.calls).toEqual([])
	})

	it('answers recent searches with an empty list', async () => {
		const client = fakeClient({})
		const call = adapter(client)
		expect(await call('GET', 'raindrops/recent/search')).toEqual({ result: true, items: [] })
		expect(await call('DELETE', 'raindrops/recent/search')).toEqual({ result: true, modified: 1 })
		expect(client.calls).toEqual([])
	})

	it('turns a PostgREST error into ApiError', async () => {
		const client = fakeClient({
			data: null,
			error: { code: 'PGRST202', message: 'Could not find the function api.ping' },
			status: 404,
		})
		const error = await adapter(client)('GET', 'ping').catch((e) => e)
		expect(error).toBeInstanceOf(ApiError)
		expect(error).toMatchObject({ status: 404, code: 'PGRST202', message: 'Could not find the function api.ping' })
	})
})

const owner = {
	id: 'u1',
	email: 'me@test.local',
	email_confirmed_at: '2026-12-01T00:00:00Z',
	created_at: '2026-12-01T00:00:00Z',
	updated_at: '2026-12-02T00:00:00Z',
	factors: [],
}
// get_settings of a new owner, without the Groups
const defaultSettings = {
	view: 'list',
	sort: 'newest',
	last_collection: true,
	collection_id: null,
	theme: null,
	buttons: ['preview', 'edit', 'remove'],
	spaces: {},
}
const totp = { id: 'f1', factor_type: 'totp', status: 'verified', updated_at: '2026-12-03T00:00:00Z' }

describe('adapter sign-in', () => {
	it('answers GET user with 401 when nobody is signed in', async () => {
		const { auth } = fakeAuth({ aal: { currentLevel: null, nextLevel: null } })
		const error = await adapter({ auth })('GET', 'user').catch((e) => e)
		expect(error).toBeInstanceOf(ApiError)
		expect(error.status).toBe(401)
	})

	it('answers GET user with 401 while a TOTP user has only given the password', async () => {
		const { auth } = fakeAuth({ aal: { currentLevel: 'aal1', nextLevel: 'aal2' } })
		const error = await adapter({ auth })('GET', 'user').catch((e) => e)
		expect(error.status).toBe(401)
	})

	it('answers GET user with the signed-in owner in Raindrop shape', async () => {
		const { auth } = fakeAuth({
			aal: { currentLevel: 'aal2', nextLevel: 'aal2' },
			getUser: { user: { ...owner, factors: [totp] } },
		})
		const { rpc } = fakeClient({ data: [{ ...defaultSettings, groups: [] }], error: null, status: 200 })
		expect(await adapter({ auth, rpc })('GET', 'user')).toEqual({
			result: true,
			user: {
				_id: 'u1',
				email: 'me@test.local',
				name: 'me@test.local',
				emailConfirmed: true,
				password: true,
				registered: '2026-12-01T00:00:00Z',
				lastUpdate: '2026-12-02T00:00:00Z f1',
				tfa: { enabled: true },
				groups: [],
				config: {
					default_collection_view: 'list',
					raindrops_sort: '-created',
					add_default_collection: 0,
					raindrops_buttons: ['preview', 'edit', 'remove'],
				},
			},
		})
	})

	it('signs in with email and password', async () => {
		const { auth, calls } = fakeAuth({
			signInWithPassword: { user: owner },
			aal: { currentLevel: 'aal1', nextLevel: 'aal1' },
		})
		const credentials = { email: 'me@test.local', password: 'secret' }
		expect(await adapter({ auth })('POST', 'auth/email/login', credentials)).toEqual({ result: true })
		expect(calls[0]).toEqual(['signInWithPassword', credentials])
	})

	it('asks for the TOTP code when the owner has turned it on', async () => {
		const { auth } = fakeAuth({
			signInWithPassword: { user: { ...owner, factors: [totp] } },
			aal: { currentLevel: 'aal1', nextLevel: 'aal2' },
		})
		expect(await adapter({ auth })('POST', 'auth/email/login', {})).toEqual({ tfa: 'f1' })
	})

	it('turns a wrong password into ApiError', async () => {
		const { auth } = fakeAuth(
			{},
			{ signInWithPassword: { status: 400, code: 'invalid_credentials', message: 'Invalid login credentials' } },
		)
		const error = await adapter({ auth })('POST', 'auth/email/login', {}).catch((e) => e)
		expect(error).toBeInstanceOf(ApiError)
		expect(error).toMatchObject({ status: 400, code: 'invalid_credentials', message: 'Invalid login credentials' })
	})

	it('finishes sign-in with the TOTP code', async () => {
		const { auth, calls } = fakeAuth({ challengeAndVerify: {} })
		expect(await adapter({ auth })('POST', 'auth/tfa', { token: 'f1', code: '123456' })).toEqual({ result: true })
		expect(calls).toEqual([['challengeAndVerify', { factorId: 'f1', code: '123456' }]])
	})

	it('signs out this device, or every device', async () => {
		const { auth, calls } = fakeAuth({})
		await adapter({ auth })('GET', 'auth/logout?no_redirect&')
		await adapter({ auth })('GET', 'auth/logout?no_redirect&all')
		expect(calls).toEqual([
			['signOut', { scope: 'local' }],
			['signOut', { scope: 'global' }],
		])
	})
})

describe('adapter TOTP settings', () => {
	const pending = { id: 'f0', factor_type: 'totp', status: 'unverified' }

	it('starts TOTP setup with a fresh secret, dropping an abandoned one', async () => {
		const { auth, calls } = fakeAuth({
			listFactors: { all: [pending], totp: [] },
			enroll: { id: 'f2', totp: { secret: 'ABC', qr_code: 'data:image/svg+xml;utf-8,<svg/>' } },
		})
		expect(await adapter({ auth })('GET', 'user/tfa')).toEqual({
			secret: 'ABC',
			qrCode: 'data:image/svg+xml;utf-8,<svg/>',
		})
		expect(calls.slice(1)).toEqual([
			['unenroll', { factorId: 'f0' }],
			['enroll', { factorType: 'totp' }],
		])
	})

	it('turns TOTP on once the first code checks out', async () => {
		const { auth, calls } = fakeAuth({
			listFactors: { all: [pending], totp: [] },
			challengeAndVerify: {},
			getUser: { user: { ...owner, factors: [{ ...pending, status: 'verified' }] } },
		})
		const { user } = await adapter({ auth })('POST', 'user/tfa', { code: '123456' })
		expect(user.tfa).toEqual({ enabled: true })
		expect(calls[1]).toEqual(['challengeAndVerify', { factorId: 'f0', code: '123456' }])
	})

	it('turns TOTP off only with a valid code', async () => {
		const { auth, calls } = fakeAuth({
			listFactors: { all: [totp], totp: [totp] },
			challengeAndVerify: {},
			unenroll: {},
			getUser: { user: owner },
		})
		const { user } = await adapter({ auth })('DELETE', 'user/tfa', { code: '123456' })
		expect(user.tfa).toEqual({ enabled: false })
		expect(calls.slice(1, 3)).toEqual([
			['challengeAndVerify', { factorId: 'f1', code: '123456' }],
			['unenroll', { factorId: 'f1' }],
		])
	})
})

const row = {
	id: 7,
	title: 'Example',
	description: 'About it',
	url: 'https://example.com/a',
	domain: 'example.com',
	cover_url: 'https://example.com/c.png',
	favicon_url: 'https://example.com/f.ico',
	images: ['https://example.com/c.png', 'https://example.com/i.png'],
	note: '**n**',
	favorite: true,
	type: 'article',
	position: null,
	created_at: '2026-12-08T10:00:00+00:00',
	updated_at: '2026-12-08T11:00:00+00:00',
	collection_id: null,
	deleted_at: null,
	remind_at: null,
	needs_details: true,
	tags: ['Python'],
	issues: [{ reason: 'Page answered 404 (dead link)', retry_at: null, created_at: '2026-12-08T10:01:00+00:00' }],
	accessed_at: '2026-12-09T08:00:00+00:00',
	access_count: 3,
}

const item = {
	_id: 7,
	title: 'Example',
	excerpt: 'About it',
	link: 'https://example.com/a',
	domain: 'example.com',
	cover: 'https://example.com/c.png',
	favicon: 'https://example.com/f.ico',
	media: [{ link: 'https://example.com/c.png' }, { link: 'https://example.com/i.png' }],
	reparse: true,
	note: '**n**',
	important: true,
	type: 'article',
	created: '2026-12-08T10:00:00+00:00',
	lastUpdate: '2026-12-08T11:00:00+00:00',
	collectionId: -1,
	tags: ['Python'],
	issues: [{ reason: 'Page answered 404 (dead link)', retry_at: null, created_at: '2026-12-08T10:01:00+00:00' }],
	lastAccess: '2026-12-09T08:00:00+00:00',
	accessCount: 3,
}

describe('adapter bookmarks', () => {
	it('records an access at the time given', async () => {
		const client = fakeRpc({ record_access: null })
		expect(await adapter(client)('PUT', 'raindrop/7/access', { at: '2026-12-21T09:00:00.000Z' })).toEqual({
			result: true,
		})
		expect(client.calls).toEqual([['record_access', { id: 7, at: '2026-12-21T09:00:00.000Z' }]])
	})

	it('lists Unsorted (-1) and All (0) newest first, a page at a time', async () => {
		const client = fakeClient({ data: [{ ...row, count: 41 }], error: null, status: 200 })
		const call = adapter(client)
		expect(await call('GET', 'raindrops/-1?sort=-created&page=1&perpage=40')).toEqual({
			result: true,
			items: [item],
			count: 41,
		})
		await call('GET', 'raindrops/0?sort=created&perpage=40')
		expect(client.calls).toEqual([
			['list_bookmarks', { space: 'unsorted', search: '', sort: 'newest', page: 1, per_page: 40 }],
			['list_bookmarks', { space: 'all', search: '', sort: 'oldest', page: 0, per_page: 40 }],
		])
	})

	it('lists a Collection by id', async () => {
		const client = fakeClient({ data: [], error: null, status: 200 })
		expect(await adapter(client)('GET', 'raindrops/12?sort=sort')).toEqual({ result: true, items: [], count: 0 })
		expect(client.calls.map(([, args]) => [args.space, args.search, args.sort])).toEqual([['12', '', 'manual']])
	})

	it('lists a Collection with its nested ones', async () => {
		const client = fakeClient({ data: [], error: null, status: 200 })
		const call = adapter(client)
		await call('GET', 'raindrops/12?nested=true')
		await call('GET', 'raindrops/0?nested=true')
		expect(client.calls.map(([, args]) => args.space)).toEqual(['12+', 'all'])
	})

	it('maps every sort', async () => {
		const client = fakeClient({ data: [], error: null, status: 200 })
		const call = adapter(client)
		for (const sort of ['-created', 'created', 'title', 'domain', 'sort', '-deleted', 'score', 'random', 'unknown'])
			await call('GET', `raindrops/12?sort=${sort}`)
		expect(client.calls.map(([, args]) => args.sort)).toEqual([
			'newest',
			'oldest',
			'name',
			'domain',
			'manual',
			'deleted',
			'relevance',
			'random',
			'newest',
		])
	})

	it('reorders a dragged Bookmark in manual order', async () => {
		const client = fakeRpc({ restore_bookmarks: 0, update_bookmark: [row], reorder_bookmark: null })
		await adapter(client)('PUT', 'raindrop/7', { order: 2, collectionId: 12 })
		expect(client.calls.slice(1)).toEqual([
			['update_bookmark', { id: 7, patch: { collection_id: 12 } }],
			['reorder_bookmark', { id: 7, at: 2 }],
		])
	})

	it('passes the search and its filters through, sorted by relevance (score)', async () => {
		const client = fakeClient({ data: [], error: null, status: 200 })
		const call = adapter(client)
		await call('GET', `raindrops/12?sort=score&search=${encodeURIComponent('"a b" -#c match:OR')}`)
		await call('GET', `raindrops/0?sort=-created&search=${encodeURIComponent('python ❤️ #web')}`)
		expect(client.calls.map(([, args]) => [args.space, args.search, args.sort])).toEqual([
			['12', '"a b" -#c match:OR', 'relevance'],
			['all', 'python ❤️ #web', 'newest'],
		])
	})

	it('saves one Bookmark by URL', async () => {
		const client = fakeClient({ data: [row], error: null, status: 200 })
		const saved = await adapter(client)('POST', 'raindrop', {
			link: 'https://example.com/a',
			collectionId: -1,
			pleaseParse: { weight: 1 },
		})
		expect(saved).toEqual({ result: true, item })
		expect(client.calls).toEqual([
			['save_bookmarks', { items: [{ url: 'https://example.com/a', collection_id: null }] }],
		])
	})

	it("saves the extension's page details with the page images", async () => {
		const client = fakeClient({ data: [row], error: null, status: 200 })
		await adapter(client)('POST', 'raindrop', {
			link: 'https://example.com/a',
			title: 'A',
			excerpt: 'About A',
			cover: 'https://example.com/a.png',
			media: [
				{ type: 'image', link: 'https://example.com/a.png' },
				{ type: 'image', link: 'https://example.com/b.png' },
			],
		})
		expect(client.calls[0][1].items).toEqual([
			{
				url: 'https://example.com/a',
				title: 'A',
				description: 'About A',
				cover_url: 'https://example.com/a.png',
				images: ['https://example.com/a.png', 'https://example.com/b.png'],
			},
		])
	})

	it('finds the Bookmarks a URL already has, for the popup to open', async () => {
		const client = fakeClient({ data: [3, 9], error: null, status: 200 })
		const answer = await adapter(client)('GET', 'import/url/exists?url=https%3A%2F%2Fa.test%2Fx%3Fy%3D1')
		expect(answer).toEqual({ result: true, ids: [3, 9] })
		expect(client.calls).toEqual([['find_bookmarks', { url: 'https://a.test/x?y=1' }]])
	})

	it('saves many Bookmarks', async () => {
		const client = fakeClient({ data: [row, { ...row, id: 8 }], error: null, status: 200 })
		const { items } = await adapter(client)('POST', 'raindrops', {
			items: [{ link: 'https://a.test', collectionId: 5 }, { link: 'https://b.test' }],
		})
		expect(items.map((i) => i._id)).toEqual([7, 8])
		expect(client.calls[0][1].items).toEqual([{ url: 'https://a.test', collection_id: 5 }, { url: 'https://b.test' }])
	})

	it('saves an import batch in import mode, with its dates', async () => {
		const client = fakeClient({ data: [row], error: null, status: 200 })
		await adapter(client)('POST', 'raindrops', {
			import: true,
			items: [{ link: 'https://a.test', created: '2020-01-01T00:00:00.000Z', lastUpdate: undefined }],
		})
		expect(client.calls).toEqual([
			[
				'save_bookmarks',
				{ items: [{ url: 'https://a.test', created_at: '2020-01-01T00:00:00.000Z' }], import_mode: true },
			],
		])
	})

	it('parses import files in the browser and counts the links already saved', async () => {
		const client = fakeClient({ data: ['https://b.test/'], error: null, status: 200 })
		const html =
			'<DL><p><DT><H3>F</H3><DL><p><DT><A HREF="https://a.test/">A</A><DT><A HREF="https://b.test/">B</A></DL></DL>'
		const answer = await adapter(client)('PUT', 'import/file', { import: [{ text: async () => html }] })
		expect(answer).toMatchObject({
			result: true,
			items: [{ title: 'F', bookmarks: [{ link: 'https://a.test/' }, { link: 'https://b.test/' }] }],
			count: { folders: 1, bookmarks: 2, tags: 0, duplicates: 1 },
		})
		expect(client.calls).toEqual([['find_urls', { urls: ['https://a.test/', 'https://b.test/'] }]])
	})

	it("reads the Android app's import file from its uri", async () => {
		const client = fakeClient({ data: [], error: null, status: 200 })
		const html = '<DL><p><DT><H3>F</H3><DL><p><DT><A HREF="https://a.test/">A</A></DL></DL>'
		vi.stubGlobal('fetch', async (uri) => (uri == 'content://docs/1' ? new Response(html) : Response.error()))
		try {
			const file = { uri: 'content://docs/1', name: 'bookmarks.html', type: 'text/html' }
			const answer = await adapter(client)('PUT', 'import/file', { import: [file] })
			expect(answer.count).toEqual({ folders: 1, bookmarks: 1, tags: 0, duplicates: 0 })
		} finally {
			vi.unstubAllGlobals()
		}
	})

	it('gets one Bookmark, or 404', async () => {
		const found = fakeRpc({ get_bookmark: [row], find_bookmarks: [7, 9] })
		expect(await adapter(found)('GET', 'raindrop/7')).toEqual({ result: true, item })
		expect(found.calls).toEqual([
			['get_bookmark', { id: 7 }],
			['find_bookmarks', { url: 'https://example.com/a' }],
		])

		const missing = fakeClient({ data: [], error: null, status: 200 })
		await expect(adapter(missing)('GET', 'raindrop/8')).rejects.toMatchObject({ status: 404 })
	})

	it('marks a Duplicate with the oldest Bookmark of its URL', async () => {
		const copy = fakeRpc({ get_bookmark: [row], find_bookmarks: [3, 7] })
		expect((await adapter(copy)('GET', 'raindrop/7')).item.duplicate).toBe(3)

		// In Trash or an uploaded file: never a Duplicate, nothing to look up
		for (const other of [
			{ ...row, deleted_at: '2026-12-12T00:00:00+00:00' },
			{ ...row, url: null, type: 'file', file_path: 'u1/f' },
		]) {
			const client = fakeRpc({ get_bookmark: [other], find_bookmarks: [3, 7] })
			expect((await adapter(client)('GET', 'raindrop/7')).item.duplicate).toBeUndefined()
			expect(client.calls.map(([fn]) => fn)).toEqual(['get_bookmark'])
		}
	})

	it('offers a cover set by URL among the page images', async () => {
		const client = fakeClient({
			data: [{ ...row, cover_url: 'https://x.test/mine.png', images: null }],
			error: null,
			status: 200,
		})
		const { item } = await adapter(client)('GET', 'raindrop/7')
		expect(item.media).toEqual([{ link: 'https://x.test/mine.png' }])
	})

	it('fetches page details again when the app asks to reparse', async () => {
		const client = fakeClient({ data: [row], error: null, status: 200 })
		const answer = await adapter(client)('PUT', 'raindrop/7', {
			title: 'https://example.com/a',
			excerpt: '',
			cover: '',
			media: [],
			pleaseParse: { date: new Date() },
		})
		expect(answer).toEqual({ result: true, item })
		expect(client.calls).toEqual([
			['update_bookmark', { id: 7, patch: { title: 'https://example.com/a', description: '', cover_url: null } }],
			['refresh_bookmark', { id: 7, image_only: false }],
		])
	})

	it('updates only the fields the edit panel changed', async () => {
		const client = fakeClient({ data: [row], error: null, status: 200 })
		await adapter(client)('PUT', 'raindrop/7', {
			title: 'T',
			excerpt: 'D',
			link: 'https://x.test',
			note: 'N',
			important: false,
			cover: '',
			type: 'video',
			tags: ['Python', 'sql'],
			media: [],
		})
		expect(client.calls).toEqual([
			[
				'update_bookmark',
				{
					id: 7,
					patch: {
						title: 'T',
						description: 'D',
						url: 'https://x.test',
						note: 'N',
						favorite: false,
						cover_url: null,
						type: 'video',
						tags: ['Python', 'sql'],
					},
				},
			],
		])
	})

	it('answers a new lastAction each time, so a space reloads whenever it is opened', async () => {
		const call = adapter(fakeClient({}))
		const first = await call('GET', 'collection/-1/lastAction')
		expect(first).toMatchObject({ result: true, version: '' })
		expect((await call('GET', 'collection/-1/lastAction')).lastAction).not.toBe(first.lastAction)
	})
})

const collectionRow = {
	id: 3,
	name: 'Work',
	parent_id: 1,
	group_id: null,
	position: 2,
	icon: '📚',
	expanded: true,
	view_settings: { view: 'grid' },
	created_at: '2026-12-09T10:00:00+00:00',
	count: 4,
}

const collection = {
	_id: 3,
	title: 'Work',
	count: 4,
	expanded: true,
	view: 'grid',
	raindropsSort: undefined,
	raindropsHide: [],
	sort: 2,
	parentId: 1,
	cover: [iconUrl('📚')],
	created: '2026-12-09T10:00:00+00:00',
	author: true,
	access: { level: 4, draggable: true },
}

describe('adapter Collections', () => {
	it('lists Collections in Raindrop shape', async () => {
		const client = fakeRpc({
			list_collections: [
				collectionRow,
				{ ...collectionRow, id: 1, parent_id: null, icon: null, view_settings: {} },
				{ ...collectionRow, id: 2, icon: 'flat-color-icons:folder' },
			],
		})
		const { items } = await adapter(client)('GET', 'collections/all')
		expect(items[0]).toEqual(collection)
		expect(items[1]).toMatchObject({ _id: 1, parentId: null, cover: [], view: 'list' })
		expect(items[2].cover).toEqual(['https://hoardly-app.pages.dev/icons/flat-color-icons/folder.svg'])
	})

	it('maps view names, sort and hidden fields', async () => {
		const view_settings = { view: 'moodboard', sort: 'manual', hide: ['masonry_excerpt'] }
		const client = fakeRpc({ list_collections: [{ ...collectionRow, view_settings }] })
		const { items } = await adapter(client)('GET', 'collections/all')
		expect(items[0]).toMatchObject({ view: 'masonry', raindropsSort: 'sort', raindropsHide: ['masonry_excerpt'] })
	})

	it('gets one Collection, or 404', async () => {
		const client = fakeRpc({ list_collections: [collectionRow] })
		expect(await adapter(client)('GET', 'collection/3')).toEqual({ result: true, item: collection })
		await expect(adapter(client)('GET', 'collection/9')).rejects.toMatchObject({ status: 404 })
	})

	it('creates a Collection, nested or at the top level', async () => {
		const client = fakeRpc({ save_collection: [collectionRow] })
		const call = adapter(client)
		expect(await call('POST', 'collection', { title: 'Work', parentId: 1, sort: -1, order: -1 })).toEqual({
			result: true,
			item: collection,
		})
		await call('POST', 'collection', { title: 'Top', parentId: undefined })
		expect(client.calls.map(([fn, args]) => [fn, args.item])).toEqual([
			['save_collection', { name: 'Work', parent_id: 1, position: -1 }],
			['save_collection', { name: 'Top', parent_id: null }],
		])
	})

	it('renames, nests, un-nests, reorders, expands and changes icon and view', async () => {
		const client = fakeRpc({ update_collection: [collectionRow] })
		const call = adapter(client)
		expect(await call('PUT', 'collection/3', { title: 'Work' })).toEqual({ result: true, item: collection })
		await call('PUT', 'collection/3', { parentId: 1, order: 0 })
		await call('PUT', 'collection/3', { parentId: 'root' })
		await call('PUT', 'collection/3', { expanded: false, view: 'list' })
		await call('PUT', 'collection/3', { cover: [iconUrl('🏠')] })
		await call('PUT', 'collection/3', { cover: [iconUrl('flat-color-icons:home')] })
		await call('PUT', 'collection/3', { cover: [''] })
		await call('PUT', 'collection/3', { view: 'simple', raindropsSort: 'title', raindropsHide: ['simple_tags'] })
		expect(client.calls.map(([, args]) => args.patch)).toEqual([
			{ name: 'Work' },
			{ parent_id: 1, position: 0 },
			{ parent_id: null },
			{ expanded: false, view_settings: { view: 'list' } },
			{ icon: '🏠' },
			{ icon: 'flat-color-icons:home' },
			{ icon: null },
			{ view_settings: { view: 'headlines', sort: 'name', hide: ['simple_tags'] } },
		])
	})

	it('saves the view settings of All, Unsorted and Trash in the settings', async () => {
		const client = fakeRpc({ update_settings: [] })
		const call = adapter(client)
		expect(await call('PUT', 'collection/-99', { view: 'grid' })).toEqual({ result: true })
		await call('PUT', 'collection/0', { raindropsSort: '-created' })
		expect(client.calls).toEqual([
			['update_settings', { patch: { spaces: { trash: { view: 'grid' } } } }],
			['update_settings', { patch: { spaces: { all: { sort: 'newest' } } } }],
		])
	})

	it('changes the view of every space at once', async () => {
		const client = fakeRpc({ update_collections: 2, update_settings: [] })
		expect(await adapter(client)('PUT', 'collections', { view: 'masonry' })).toEqual({ result: true })
		const view_settings = { view: 'moodboard' }
		expect(client.calls).toEqual([
			['update_collections', { patch: { view_settings } }],
			['update_settings', { patch: { spaces: { unsorted: view_settings, all: view_settings, trash: view_settings } } }],
		])
	})

	it('expands or collapses every Collection, and sorts them all by name', async () => {
		const client = fakeRpc({ update_collections: 2 })
		const call = adapter(client)
		expect(await call('PUT', 'collections', { expanded: false })).toEqual({ result: true })
		await call('PUT', 'collections', { sort: 'title' })
		expect(client.calls).toEqual([
			['update_collections', { patch: { expanded: false } }],
			['update_collections', { patch: { order_by: 'name' } }],
		])
		await expect(call('PUT', 'collections', { sort: 'count' })).rejects.toMatchObject({ status: 501 })
	})

	it('merges Collections and removes the empty ones', async () => {
		const client = fakeRpc({ merge_collections: 2, remove_empty_collections: 5 })
		const call = adapter(client)
		expect(await call('PUT', 'collections/merge', { ids: [3, 4], to: 1 })).toEqual({ result: true, modified: 2 })
		expect(await call('PUT', 'collections/clean')).toEqual({ result: true, count: 5 })
		expect(client.calls).toEqual([
			['merge_collections', { ids: [3, 4], to: 1 }],
			['remove_empty_collections', undefined],
		])
	})

	it('deletes one or many Collections; -99 empties Trash', async () => {
		const client = fakeRpc({ delete_collections: 2, empty_trash: 0 })
		const call = adapter(client)
		expect(await call('DELETE', 'collection/3')).toEqual({ result: true })
		expect(await call('DELETE', 'collections', { ids: [3, 4] })).toEqual({ result: true, modified: 2 })
		await call('DELETE', 'collection/-99')
		expect(client.calls).toEqual([
			['delete_collections', { ids: [3] }],
			['delete_collections', { ids: [3, 4] }],
			['empty_trash', undefined],
		])
	})
})

describe('adapter Groups', () => {
	const settings = [
		{
			...defaultSettings,
			groups: [
				{ id: 8, name: 'Life', position: 0, collapsed: true, hidden: false, collections: [3, 1] },
				{ id: 9, name: 'Job', position: 1, collapsed: false, hidden: false, collections: [] },
			],
		},
	]
	const groups = [
		{ title: 'Life', hidden: true, sort: 0, collections: [3, 1] },
		{ title: 'Job', hidden: false, sort: 1, collections: [] },
	]
	const { auth } = fakeAuth({ aal: { currentLevel: 'aal1', nextLevel: 'aal1' }, getUser: { user: owner } })

	it('saves the whole list of Groups and answers with the saved one', async () => {
		const client = fakeRpc({ set_groups: [], get_settings: settings })
		const sent = groups.map((g, i) => ({ ...g, _id: `g${i + 1}` }))
		const { user } = await adapter({ auth, rpc: client.rpc })('PUT', 'user', { groups: sent })
		expect(user).toMatchObject({ email: 'me@test.local', groups })
		expect(client.calls).toEqual([
			[
				'set_groups',
				{
					groups: [
						{ name: 'Life', collapsed: true, collections: [3, 1] },
						{ name: 'Job', collapsed: false, collections: [] },
					],
				},
			],
			['get_settings', undefined],
		])
	})

	it('answers GET user with the Groups', async () => {
		const { rpc } = fakeRpc({ get_settings: settings })
		const { user } = await adapter({ auth, rpc })('GET', 'user')
		expect(user.groups).toEqual(groups)
	})

	it('saves the settings Hoardly keeps and answers with them in config', async () => {
		const saved = { ...defaultSettings, view: 'moodboard', sort: 'manual', last_collection: false, theme: 'night' }
		const client = fakeRpc({ update_settings: [{ ...saved, groups: [] }], get_settings: settings })
		const call = adapter({ auth, rpc: client.rpc })
		const { user } = await call('PUT', 'user', {
			config: {
				default_collection_view: 'masonry',
				raindrops_sort: 'sort',
				add_default_collection: -1,
				theme: 'night',
			},
		})
		expect(user.config).toEqual({
			default_collection_view: 'masonry',
			raindrops_sort: 'sort',
			add_default_collection: -1,
			raindrops_buttons: ['preview', 'edit', 'remove'],
			theme: 'night',
		})
		await call('PUT', 'user', { config: { add_default_collection: 5, raindrops_buttons: ['edit'], theme: 'day' } })
		await call('PUT', 'user', { config: { add_default_collection: 0 } })
		await call('PUT', 'user', { config: { lang: 'en' } })
		expect(client.calls).toEqual([
			[
				'update_settings',
				{ patch: { view: 'moodboard', sort: 'manual', last_collection: false, collection_id: null, theme: 'night' } },
			],
			['update_settings', { patch: { last_collection: false, collection_id: 5, buttons: ['edit'], theme: 'light' } }],
			['update_settings', { patch: { last_collection: true } }],
			['get_settings', undefined],
		])
	})

	it('turns Reminder emails off and on', async () => {
		const client = fakeRpc({ update_settings: ({ patch }) => [{ ...defaultSettings, groups: [], ...patch }] })
		const call = adapter({ auth, rpc: client.rpc })
		expect((await call('PUT', 'user', { config: { reminder_email: false } })).user.config.reminder_email).toBe(false)
		expect((await call('PUT', 'user', { config: { reminder_email: true } })).user.config.reminder_email).toBe(true)
		expect(client.calls).toEqual([
			['update_settings', { patch: { reminder_email: false } }],
			['update_settings', { patch: { reminder_email: true } }],
		])
	})

	it('keeps Tags sort and search by relevance, so every device has them', async () => {
		const client = fakeRpc({ update_settings: ({ patch }) => [{ ...defaultSettings, groups: [], ...patch }] })
		const call = adapter({ auth, rpc: client.rpc })
		expect((await call('PUT', 'user', { config: { tags_sort: '-count' } })).user.config.tags_sort).toBe('-count')
		expect((await call('PUT', 'user', { config: { tags_sort: '_id' } })).user.config.tags_sort).toBe('_id')
		const { user } = await call('PUT', 'user', { config: { raindrops_search_by_score: false } })
		expect(user.config.raindrops_search_by_score).toBe(false)
		expect(client.calls).toEqual([
			['update_settings', { patch: { tags_sort: 'count' } }],
			['update_settings', { patch: { tags_sort: 'name' } }],
			['update_settings', { patch: { search_by_relevance: false } }],
		])
	})
})

describe('adapter sidebar', () => {
	it('sorts Trash by deletion unless it has a sort of its own', async () => {
		const client = fakeRpc({
			get_settings: [{ ...defaultSettings, spaces: { trash: { view: 'grid' } } }],
			list_bookmarks: [],
		})
		const { items } = await adapter(client)('GET', 'user/stats')
		expect(items.map((i) => i.raindropsSort)).toEqual([undefined, undefined, '-deleted'])
	})

	it('counts All, Unsorted and Trash, with their view settings', async () => {
		const spaces = { trash: { view: 'grid', sort: 'oldest', hide: ['grid_tags'] } }
		const client = fakeRpc({
			get_settings: [{ ...defaultSettings, view: 'headlines', spaces }],
			list_bookmarks: [{ ...row, count: 3 }],
		})
		const noView = { raindropsSort: undefined, raindropsHide: [] }
		expect(await adapter(client)('GET', 'user/stats')).toEqual({
			result: true,
			items: [
				{ _id: 0, count: 3, view: 'simple', ...noView },
				{ _id: -1, count: 3, view: 'simple', ...noView },
				{ _id: -99, count: 3, view: 'grid', raindropsSort: 'created', raindropsHide: ['grid_tags'] },
			],
		})
		expect(client.calls.slice(1)).toEqual([
			['list_bookmarks', { space: 'all', per_page: 1 }],
			['list_bookmarks', { space: 'unsorted', per_page: 1 }],
			['list_bookmarks', { space: 'trash', per_page: 1 }],
		])
	})
})

describe('adapter Trash', () => {
	const trashed = { ...row, collection_id: 5, deleted_at: '2026-12-08T12:00:00+00:00' }

	it('lists Trash (-99), its Bookmarks in the -99 space', async () => {
		const client = fakeClient({ data: [{ ...trashed, count: 1 }], error: null, status: 200 })
		const { items } = await adapter(client)('GET', 'raindrops/-99?sort=-created')
		expect(items).toEqual([{ ...item, collectionId: -99 }])
		expect(client.calls[0][1].space).toBe('trash')
	})

	it('deletes one Bookmark', async () => {
		const client = fakeClient({ data: 1, error: null, status: 200 })
		expect(await adapter(client)('DELETE', 'raindrop/7')).toEqual({ result: true })
		expect(client.calls).toEqual([['delete_bookmarks', { selection: { ids: [7] } }]])
	})

	it('deletes the selected Bookmarks, or all in the space', async () => {
		const client = fakeClient({ data: 2, error: null, status: 200 })
		const call = adapter(client)
		expect(await call('DELETE', 'raindrops/-99?sort=-created&dangerAll=true', { ids: [1, 2] })).toEqual({
			result: true,
			modified: 2,
		})
		await call('DELETE', 'raindrops/0?sort=-created&dangerAll=true', {})
		await call('DELETE', `raindrops/0?search=${encodeURIComponent('❤️')}&dangerAll=true`, {})
		expect(client.calls.map(([fn, args]) => [fn, args.selection])).toEqual([
			['delete_bookmarks', { ids: [1, 2] }],
			['delete_bookmarks', { space: 'all', search: '' }],
			['delete_bookmarks', { space: 'all', search: '❤️' }],
		])
	})

	it('exports the selected Bookmarks, or all in the space, as file text', async () => {
		const client = fakeClient({ data: 'id,title\n', error: null, status: 200 })
		const call = adapter(client)
		expect(await call('GET', 'raindrops/12/export.csv?sort=-created&ids=1%2C2')).toBe('id,title\n')
		await call('GET', `raindrops/0/export.html?sort=-created&search=${encodeURIComponent('#web')}`)
		await call('GET', 'raindrops/-99/export.html')
		expect(client.calls).toEqual([
			['export_bookmarks', { selection: { ids: [1, 2] }, format: 'csv' }],
			['export_bookmarks', { selection: { space: 'all', search: '#web' }, format: 'html' }],
			['export_bookmarks', { selection: { space: 'trash', search: '' }, format: 'html' }],
		])
	})

	it('empties Trash', async () => {
		const client = fakeClient({ data: 3, error: null, status: 200 })
		expect(await adapter(client)('DELETE', 'collection/-99')).toEqual({ result: true })
		expect(client.calls).toEqual([['empty_trash', undefined]])
	})

	it('restores a Bookmark to its Collection', async () => {
		const client = fakeClient({ data: [{ ...row, collection_id: 5 }], error: null, status: 200 })
		const { item: restored } = await adapter(client)('PUT', 'raindrop/7', { removed: false })
		expect(restored.collectionId).toBe(5)
		expect(client.calls).toEqual([
			['restore_bookmarks', { selection: { ids: [7] } }],
			['update_bookmark', { id: 7, patch: {} }],
		])
	})

	it('restores a Bookmark moved out of Trash, and never clears its Collection for -99', async () => {
		const client = fakeClient({ data: [row], error: null, status: 200 })
		const call = adapter(client)
		await call('PUT', 'raindrop/7', { collectionId: -1 })
		await call('PUT', 'raindrop/7', { collectionId: -99, title: 'T' })
		expect(client.calls).toEqual([
			['restore_bookmarks', { selection: { ids: [7] } }],
			['update_bookmark', { id: 7, patch: { collection_id: null } }],
			['update_bookmark', { id: 7, patch: { title: 'T' } }],
		])
	})
})

describe('adapter Tags', () => {
	it('answers the filter panel: Tags by count or by name, and each filter count', async () => {
		const calls = []
		const call = adapter({
			async rpc(fn, args) {
				calls.push([fn, args])
				const data =
					fn == 'list_tags'
						? [{ name: 'Python', count: 3 }]
						: {
								favorites: 1,
								notag: 2,
								note: 3,
								reminder: 4,
								duplicates: 5,
								accessed: { never: 8, '<24h': 9, '<7d': 10, '>30d': 11 },
								types: [{ type: 'video', count: 6 }],
								months: [{ month: '2026-11', count: 7 }],
							}
				return { data, error: null }
			},
		})
		expect(await call('GET', 'filters/-1?perpage=50&tagsSort=-count')).toEqual({
			result: true,
			tags: [{ _id: 'Python', count: 3 }],
			important: { count: 1 },
			notag: { count: 2 },
			note: { count: 3 },
			reminder: { count: 4 },
			duplicate: { count: 5 },
			accessed: [
				{ _id: 'never', count: 8 },
				{ _id: '<24h', count: 9 },
				{ _id: '<7d', count: 10 },
				{ _id: '>30d', count: 11 },
			],
			types: [{ _id: 'video', count: 6 }],
			created: [{ _id: '2026-11', count: 7 }],
		})
		await call('GET', `filters/12?perpage=50&tagsSort=_id&search=${encodeURIComponent('#py ❤️')}`)
		expect(calls).toEqual([
			['list_tags', { space: 'unsorted', search: '', sort: 'count' }],
			['bookmark_filters', { space: 'unsorted', search: '' }],
			['list_tags', { space: '12', search: '#py ❤️', sort: 'name' }],
			['bookmark_filters', { space: '12', search: '#py ❤️' }],
		])
	})

	it('renames a Tag, merging into one that already has the new name', async () => {
		const client = fakeClient({ data: 'Web', error: null, status: 200 })
		expect(await adapter(client)('PUT', 'tags/0', { tag: 'py', replace: 'web' })).toEqual({ result: true })
		expect(client.calls).toEqual([['rename_tag', { old: 'py', new: 'web' }]])
	})

	it('adds Tags to the selected Bookmarks, or all in the space; an empty list clears their Tags', async () => {
		const client = fakeClient({ data: 2, error: null, status: 200 })
		const call = adapter(client)
		expect(await call('PUT', 'raindrops/5?perpage=50&dangerAll=true', { tags: ['Go'], ids: [1, 2] })).toEqual({
			result: true,
			modified: 2,
		})
		await call('PUT', 'raindrops/-1?perpage=50&dangerAll=true', { tags: [] })
		expect(client.calls).toEqual([
			['add_tags', { selection: { ids: [1, 2] }, names: ['Go'] }],
			['clear_tags', { selection: { space: 'unsorted', search: '' } }],
		])
	})

	it('lists recent Tags', async () => {
		const client = fakeClient({ data: [{ name: 'Go' }, { name: 'web dev' }], error: null, status: 200 })
		expect(await adapter(client)('GET', 'tags/recent')).toEqual({
			result: true,
			items: [{ _id: 'Go' }, { _id: 'web dev' }],
		})
		expect(client.calls).toEqual([['recent_tags', undefined]])
	})

	it('deletes a Tag', async () => {
		const client = fakeClient({ data: 1, error: null, status: 200 })
		expect(await adapter(client)('DELETE', 'tag?tag=C%2B%2B')).toEqual({ result: true })
		expect(client.calls).toEqual([['delete_tags', { names: ['C++'] }]])
	})
})

describe('adapter bulk actions', () => {
	it('moves and favorites many Bookmarks', async () => {
		const client = fakeClient({ data: 2, error: null, status: 200 })
		const call = adapter(client)
		expect(await call('PUT', 'raindrops/5?perpage=50&dangerAll=true', { collectionId: 7, ids: [1, 2] })).toEqual({
			result: true,
			modified: 2,
		})
		await call('PUT', `raindrops/-99?search=${encodeURIComponent('#a')}&dangerAll=true`, { collectionId: -1 })
		await call('PUT', 'raindrops/0?dangerAll=true', { important: false })
		await call('PUT', 'raindrops/-99?dangerAll=true', { collectionId: -99, ids: [3] })
		expect(client.calls).toEqual([
			['update_bookmarks', { selection: { ids: [1, 2] }, patch: { collection_id: 7 } }],
			['update_bookmarks', { selection: { space: 'trash', search: '#a' }, patch: { collection_id: null } }],
			['update_bookmarks', { selection: { space: 'all', search: '' }, patch: { favorite: false } }],
			['update_bookmarks', { selection: { ids: [3] }, patch: { trash: true } }],
		])
	})

	it('refuses other bulk changes', async () => {
		const client = fakeClient({ data: 1, error: null, status: 200 })
		const call = adapter(client)
		for (const body of [{ media: [] }, { important: true, pleaseParse: {} }, {}])
			await expect(call('PUT', 'raindrops/0', { ...body, ids: [1] })).rejects.toMatchObject({ status: 501 })
		expect(client.calls).toEqual([])
	})
})

// Supabase Storage stand-in for the files bucket: records calls and answers each method from `answers`
function fakeStorage(answers) {
	const calls = []
	const answer =
		(name) =>
		async (...args) => {
			calls.push([name, ...args])
			return { data: answers[name] ?? null, error: null }
		}
	return {
		calls,
		storage: {
			from: (bucket) => ({
				upload: answer(`${bucket}.upload`),
				createSignedUrl: answer(`${bucket}.createSignedUrl`),
				remove: answer(`${bucket}.remove`),
				createSignedUrls: answer(`${bucket}.createSignedUrls`),
			}),
		},
	}
}

describe('adapter file uploads', () => {
	const fileRow = {
		...row,
		url: null,
		domain: null,
		type: 'file',
		needs_details: false,
		file_path: 'u1/x',
		file_name: 'Report.PDF',
		file_size: 3,
	}

	it('uploads a file to the owner folder, then saves it as a file Bookmark with no url', async () => {
		const { auth } = fakeAuth({ getUser: { user: owner } })
		const { storage, calls } = fakeStorage({})
		const client = fakeClient({ data: [fileRow], error: null, status: 200 })
		const file = new File(['pdf'], 'Report.PDF')
		const { item } = await adapter({ ...client, auth, storage })('PUT', 'raindrop/file', { file, collectionId: 5 })

		const [[, path, uploaded, options]] = calls
		expect(path).toMatch(/^u1\/[0-9a-z]+-[0-9a-z]+$/)
		expect([uploaded, options]).toEqual([file, { contentType: 'application/pdf' }])
		expect(client.calls).toEqual([
			[
				'save_bookmarks',
				{
					items: [{ collection_id: 5, type: 'file', file_path: path, file_name: 'Report.PDF', file_size: 3 }],
				},
			],
		])
		expect(item).toMatchObject({ link: '/file/7', fileType: 'file', type: 'file', reparse: false })
	})

	it("uploads the Android app's file, given by uri, as its bytes", async () => {
		const { auth } = fakeAuth({ getUser: { user: owner } })
		const { storage, calls } = fakeStorage({})
		const client = fakeClient({ data: [fileRow], error: null, status: 200 })
		const bytes = new TextEncoder().encode('png').buffer
		vi.stubGlobal('fetch', async (uri) => (uri == 'content://photos/1' ? new Response(bytes) : Response.error()))
		vi.stubGlobal('crypto', undefined) // Hermes has none
		const file = { uri: 'content://photos/1', name: 'cat.png', type: 'image/png' }
		try {
			await adapter({ ...client, auth, storage })('PUT', 'raindrop/file', { file, collectionId: -1 })
		} finally {
			vi.unstubAllGlobals()
		}

		const [[, path, uploaded, options]] = calls
		expect(path).toMatch(/^u1\/[0-9a-z]+-[0-9a-z]+$/)
		expect([new TextDecoder().decode(uploaded), options]).toEqual(['png', { contentType: 'image/png' }])
		expect(client.calls[0][1].items[0]).toMatchObject({ file_name: 'cat.png', file_size: 3 })
	})

	it('removes the uploaded file when saving its Bookmark fails', async () => {
		const { auth } = fakeAuth({ getUser: { user: owner } })
		const { storage, calls } = fakeStorage({})
		const client = fakeClient({ data: null, error: { code: '23503', message: 'no such Collection' }, status: 409 })
		const file = new File(['pdf'], 'a.pdf')
		const call = adapter({ ...client, auth, storage })
		await expect(call('PUT', 'raindrop/file', { file, collectionId: 9 })).rejects.toMatchObject({ status: 409 })
		const [[, path], removed] = calls
		expect(removed).toEqual(['files.remove', [path]])
	})

	it('refuses other types and files over 50 MB before uploading', async () => {
		const { storage, calls } = fakeStorage({})
		const client = fakeClient({})
		const call = adapter({ ...client, storage })
		await expect(call('PUT', 'raindrop/file', { file: new File(['x'], 'page.html') })).rejects.toMatchObject({
			status: 415,
		})
		const big = { name: 'big.mp4', size: 50 * 1024 * 1024 + 1 }
		await expect(call('PUT', 'raindrop/file', { file: big })).rejects.toMatchObject({ status: 413 })
		expect([calls, client.calls]).toEqual([[], []])
	})

	it("refuses the Android app's file over 50 MB before reading it", async () => {
		const fetch = vi.fn()
		vi.stubGlobal('fetch', fetch)
		const call = adapter({ ...fakeClient({}), storage: fakeStorage({}).storage })
		const big = { uri: 'content://videos/1', name: 'big.mp4', size: 50 * 1024 * 1024 + 1 }
		try {
			await expect(call('PUT', 'raindrop/file', { file: big })).rejects.toMatchObject({ status: 413 })
		} finally {
			vi.unstubAllGlobals()
		}
		expect(fetch).not.toHaveBeenCalled()
	})

	it('opens a file through a short-lived link; ?download names it', async () => {
		const { storage, calls } = fakeStorage({ 'files.createSignedUrl': { signedUrl: 'https://s.test/x' } })
		const call = adapter({ ...fakeClient({ data: [fileRow], error: null, status: 200 }), storage })
		expect(await call('GET', 'raindrop/7/file')).toEqual({ url: 'https://s.test/x' })
		await call('GET', 'raindrop/7/file?download')
		expect(calls).toEqual([
			['files.createSignedUrl', 'u1/x', 60, { download: false }],
			['files.createSignedUrl', 'u1/x', 60, { download: 'Report.PDF' }],
		])
	})

	it('shows an uploaded image as its own cover, through one short-lived link per image', async () => {
		const image = { ...fileRow, id: 8, file_path: 'u1/img', file_name: 'cat.JPG', cover_url: null }
		const covered = { ...image, id: 9, file_path: 'u1/own', cover_url: 'https://c.test/own.png' }
		const { storage, calls } = fakeStorage({
			'files.createSignedUrls': [{ path: 'u1/img', signedUrl: 'https://s.test/img' }],
		})
		const client = fakeClient({ data: [image, covered, fileRow, row].map((r) => ({ ...r, count: 4 })) })
		const { items } = await adapter({ ...client, storage })('GET', 'raindrops/0')
		expect(items.map((i) => i.cover)).toEqual([
			'https://s.test/img',
			'https://c.test/own.png',
			'https://example.com/c.png',
			'https://example.com/c.png',
		])
		// The link is no cover choice, so editing never stores it
		expect(items[0].media).not.toContainEqual({ link: 'https://s.test/img' })
		expect(calls).toEqual([['files.createSignedUrls', ['u1/img'], 3600]])
	})

	it('answers 404 for a Bookmark that is not an uploaded file', async () => {
		const call = adapter({ ...fakeClient({ data: [row], error: null, status: 200 }), ...fakeStorage({}) })
		await expect(call('GET', 'raindrop/7/file')).rejects.toMatchObject({ status: 404 })
	})

	it('keeps a link Bookmark as it was', async () => {
		const client = fakeClient({ data: [{ ...row, count: 1 }], error: null, status: 200 })
		const { items } = await adapter(client)('GET', 'raindrops/0')
		expect(items[0]).not.toHaveProperty('fileType')
	})
})

describe('adapter personal tokens', () => {
	it('lists, creates and revokes tokens', async () => {
		const token = { id: 3, name: 'script', created_at: '2026-12-11T00:00:00Z', last_used_at: null }
		let client = fakeClient({ data: [token], error: null, status: 200 })
		expect(await adapter(client)('GET', 'tokens')).toEqual({ result: true, items: [token] })
		expect(client.calls).toEqual([['list_tokens', undefined]])

		client = fakeClient({ data: [{ ...token, token: 'hrd_x' }], error: null, status: 200 })
		expect(await adapter(client)('POST', 'tokens', { name: 'script' })).toEqual({
			result: true,
			item: { ...token, token: 'hrd_x' },
		})
		expect(client.calls).toEqual([['create_token', { name: 'script' }]])

		client = fakeClient({ data: 1, error: null, status: 200 })
		expect(await adapter(client)('DELETE', 'token/3')).toEqual({ result: true })
		expect(client.calls).toEqual([['revoke_token', { id: 3 }]])
	})
})

describe('adapter Site rules', () => {
	const formats = { site: 'github', title: '{repo}', description: 'By {username}' }
	const items = [{ ...formats, name: 'GitHub', changed: true, pieces: ['repo', 'username'] }]

	it('lists the rules, saves and resets a Site’s formats and previews them', async () => {
		const item = { title: 'Bread recipes', description: 'By jane-doe' }
		const client = fakeRpc({
			get_site_rules: items,
			save_site_rule: items,
			reset_site_rule: items,
			preview_site_rule: item,
		})
		const call = adapter(client)
		expect(await call('GET', 'siterules')).toEqual({ result: true, items })
		expect(await call('PUT', 'siterules', formats)).toEqual({ result: true, items })
		expect(await call('DELETE', 'siterules', { site: 'github' })).toEqual({ result: true, items })
		expect(await call('POST', 'siterules/preview', formats)).toEqual({ result: true, item })
		expect(client.calls).toEqual([
			['get_site_rules', undefined],
			['save_site_rule', formats],
			['reset_site_rule', { site: 'github' }],
			['preview_site_rule', formats],
		])
	})

	it('passes on why the server refuses a format', async () => {
		const error = { code: '22023', message: '{foo} is not a piece of GitHub. Its pieces: {repo}, {username}' }
		const call = adapter(fakeClient({ data: null, error, status: 400 }))
		await expect(call('PUT', 'siterules', { ...formats, title: '{foo}' })).rejects.toMatchObject({
			status: 400,
			message: error.message,
		})
	})
})

describe('adapter backups', () => {
	const done = { id: 4, created_at: '2026-12-16T23:00:00Z', status: 'done', size: 9, error: null, path: 'u1/4' }
	const page = { frequency: 'weekly', items: [done, { ...done, id: 5, status: 'failed', size: null, error: 'x' }] }

	it('lists backups, changes the frequency and backs up now', async () => {
		let client = fakeClient({ data: page, error: null, status: 200 })
		expect(await adapter(client)('GET', 'backups')).toEqual({ result: true, ...page })
		await adapter(client)('PUT', 'backups', { frequency: 'daily' })
		await adapter(client)('POST', 'backups')
		expect(client.calls).toEqual([
			['get_backups', undefined],
			['set_backup_frequency', { frequency: 'daily' }],
			['backup_now', undefined],
		])
	})

	it('downloads a backup file through a short-lived link named by its date', async () => {
		const { storage, calls } = fakeStorage({ 'backups.createSignedUrl': { signedUrl: 'https://s.test/b' } })
		const call = adapter({ ...fakeClient({ data: page, error: null, status: 200 }), storage })
		expect(await call('GET', 'backup/4/html')).toEqual({ url: 'https://s.test/b' })
		await call('GET', 'backup/4/csv')
		expect(calls).toEqual([
			['backups.createSignedUrl', 'u1/4.html', 60, { download: 'hoardly-backup-2026-12-16.html' }],
			['backups.createSignedUrl', 'u1/4.csv', 60, { download: 'hoardly-backup-2026-12-16.csv' }],
		])
		// A failed backup has no files
		await expect(call('GET', 'backup/5/html')).rejects.toMatchObject({ status: 404 })
	})
})
