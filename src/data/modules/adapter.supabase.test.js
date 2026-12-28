// Runs against a local Supabase (`supabase start`); skipped unless SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are set.
import { describe, it, expect } from 'vitest'
import { createClient } from '@supabase/supabase-js'
import adapter from './adapter'
import { parseImport } from './import'

const { SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: key } = process.env

describe.skipIf(!url || !key)('adapter against local Supabase', () => {
	it('calls an api function end to end', async () => {
		const call = adapter(createClient(url, key, { db: { schema: 'api' } }))
		expect(await call('GET', 'ping')).toEqual({ result: true, item: 'pong' })
	})

	it('does not expose the public schema over HTTP', async () => {
		const res = await fetch(`${url}/rest/v1/owner_rule_probe`, {
			headers: { apikey: key, 'Accept-Profile': 'public' },
		})
		expect(res.status).toBe(406)
		expect((await res.json()).code).toBe('PGRST106')
	})

	it('refuses sign-up', async () => {
		const { error } = await createClient(url, key).auth.signUp({ email: 'new@test.local', password: 'secret-password' })
		expect(error.code).toBe('signup_disabled')
	})
})

// Also needs SUPABASE_SERVICE_ROLE_KEY, to make the owner's account as the dashboard would
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

describe.skipIf(!url || !key || !serviceKey)('sign-in against local Supabase', () => {
	it('signs the owner in and out', async () => {
		const email = `owner-${Date.now()}@test.local`
		const password = 'secret-password'
		const { error } = await createClient(url, serviceKey).auth.admin.createUser({
			email,
			password,
			email_confirm: true,
		})
		expect(error).toBeNull()

		const call = adapter(createClient(url, key, { db: { schema: 'api' }, auth: { persistSession: false } }))
		expect(await call('POST', 'auth/email/login', { email, password })).toEqual({ result: true })
		expect((await call('GET', 'user')).user).toMatchObject({ email, tfa: { enabled: false } })

		await call('GET', 'auth/logout?no_redirect&')
		await expect(call('GET', 'user')).rejects.toMatchObject({ status: 401 })
	})
})

describe.skipIf(!url || !key || !serviceKey)('bookmarks against local Supabase', () => {
	it('saves by URL, lists it in Unsorted and edits it', async () => {
		const email = `bookmarks-${Date.now()}@test.local`
		const password = 'secret-password'
		await createClient(url, serviceKey).auth.admin.createUser({ email, password, email_confirm: true })
		const call = adapter(createClient(url, key, { db: { schema: 'api' }, auth: { persistSession: false } }))
		await call('POST', 'auth/email/login', { email, password })

		const link = 'https://unreachable.invalid/page'
		const {
			items: [item],
		} = await call('POST', 'raindrops', { items: [{ link, collectionId: -1 }] })
		expect(item).toMatchObject({ title: link, link, domain: 'unreachable.invalid', collectionId: -1, type: 'link' })

		const listed = await call('GET', 'raindrops/-1?sort=-created&perpage=40')
		expect(listed).toMatchObject({ count: 1, items: [{ _id: item._id }] })

		const { item: edited } = await call('PUT', `raindrop/${item._id}`, { title: 'Edited', important: true })
		expect(edited).toMatchObject({ title: 'Edited', important: true, link })
		expect((await call('GET', 'raindrops/0?search=%E2%9D%A4%EF%B8%8F')).count).toBe(1)

		// Refresh (reparse) empties the fields and waits for the page's details again
		const { item: refreshed } = await call('PUT', `raindrop/${item._id}`, {
			title: link,
			excerpt: '',
			cover: '',
			media: [],
			pleaseParse: { date: new Date() },
		})
		expect(refreshed).toMatchObject({ title: link, reparse: true, media: [] })

		await call('DELETE', `raindrop/${item._id}`)
		expect(await call('GET', 'raindrops/-99')).toMatchObject({
			count: 1,
			items: [{ _id: item._id, collectionId: -99 }],
		})
		const { item: restored } = await call('PUT', `raindrop/${item._id}`, { removed: false })
		expect(restored.collectionId).toBe(-1)

		await call('DELETE', `raindrop/${item._id}`)
		await call('DELETE', 'collection/-99')
		expect((await call('GET', 'raindrops/-99')).count).toBe(0)
		await expect(call('GET', `raindrop/${item._id}`)).rejects.toMatchObject({ status: 404 })
	})
})

describe.skipIf(!url || !key || !serviceKey)('page details against local Supabase', () => {
	// Real fetch and the job that reads its answer: needs the internet
	it('fills a new Bookmark from its page within seconds', async () => {
		const email = `details-${Date.now()}@test.local`
		const password = 'secret-password'
		await createClient(url, serviceKey).auth.admin.createUser({ email, password, email_confirm: true })
		const call = adapter(createClient(url, key, { db: { schema: 'api' }, auth: { persistSession: false } }))
		await call('POST', 'auth/email/login', { email, password })

		const { item } = await call('POST', 'raindrop', { link: 'https://example.com/' })
		expect(item.reparse).toBe(true)
		let filled = item
		for (let i = 0; i < 25 && filled.reparse; i++) {
			await new Promise((resolve) => setTimeout(resolve, 1000))
			filled = (await call('GET', `raindrop/${item._id}`)).item
		}
		expect(filled).toMatchObject({ title: 'Example Domain', reparse: false })
	}, 40000)
})

describe.skipIf(!url || !key || !serviceKey)('Collections against local Supabase', () => {
	it('creates, nests, groups and deletes Collections', async () => {
		const email = `collections-${Date.now()}@test.local`
		const password = 'secret-password'
		await createClient(url, serviceKey).auth.admin.createUser({ email, password, email_confirm: true })
		const call = adapter(createClient(url, key, { db: { schema: 'api' }, auth: { persistSession: false } }))
		await call('POST', 'auth/email/login', { email, password })

		const { item: work } = await call('POST', 'collection', { title: 'Work' })
		const { item: docs } = await call('POST', 'collection', { title: 'Docs', parentId: work._id })
		expect(docs).toMatchObject({ parentId: work._id, count: 0 })
		await call('POST', 'raindrop', { link: 'https://unreachable.invalid/doc', collectionId: docs._id })

		const { user } = await call('PUT', 'user', {
			groups: [
				{ title: 'Life', hidden: false, collections: [] },
				{ title: 'Job', hidden: true, collections: [work._id] },
			],
		})
		expect(user.groups).toEqual([
			{ title: 'Life', hidden: false, sort: 0, collections: [] },
			{ title: 'Job', hidden: true, sort: 1, collections: [work._id] },
		])
		expect((await call('GET', 'user')).user.groups).toEqual(user.groups)

		const { items } = await call('GET', 'collections/all')
		expect(items.map((c) => [c.title, c.count])).toEqual([
			['Work', 0],
			['Docs', 1],
		])

		await call('DELETE', `collection/${work._id}`)
		expect((await call('GET', 'collections/all')).items).toEqual([])
		expect(await call('GET', 'raindrops/-99')).toMatchObject({ count: 1, items: [{ collectionId: -99 }] })
	})

	it('merges, sorts, expands and cleans up Collections', async () => {
		const email = `collection-management-${Date.now()}@test.local`
		const password = 'secret-password'
		await createClient(url, serviceKey).auth.admin.createUser({ email, password, email_confirm: true })
		const call = adapter(createClient(url, key, { db: { schema: 'api' }, auth: { persistSession: false } }))
		await call('POST', 'auth/email/login', { email, password })

		const { item: b } = await call('POST', 'collection', { title: 'b' })
		await call('POST', 'collection', { title: 'Empty' })
		await call('POST', 'collection', { title: 'A' })
		const { item: old } = await call('POST', 'collection', { title: 'Old' })
		await call('POST', 'raindrop', { link: 'https://unreachable.invalid/old', collectionId: old._id })
		const titles = async () => (await call('GET', 'collections/all')).items.map((c) => [c.title, c.count, c.expanded])

		expect(await call('PUT', 'collections/merge', { ids: [old._id], to: b._id })).toEqual({ result: true, modified: 1 })
		await call('PUT', 'collections', { sort: 'title' })
		await call('PUT', 'collections', { expanded: true })
		expect(await titles()).toEqual([
			['A', 0, true],
			['b', 1, true],
			['Empty', 0, true],
		])
		expect(await call('PUT', 'collections/clean')).toEqual({ result: true, count: 2 })
		expect(await titles()).toEqual([['b', 1, true]])
	})
})

describe.skipIf(!url || !key || !serviceKey)('Tags against local Supabase', () => {
	it('tags Bookmarks, lists, renames, merges and deletes Tags', async () => {
		const email = `tags-${Date.now()}@test.local`
		const password = 'secret-password'
		await createClient(url, serviceKey).auth.admin.createUser({ email, password, email_confirm: true })
		const call = adapter(createClient(url, key, { db: { schema: 'api' }, auth: { persistSession: false } }))
		await call('POST', 'auth/email/login', { email, password })

		const { item } = await call('POST', 'raindrop', { link: 'https://unreachable.invalid/a', tags: ['Python'] })
		const { item: edited } = await call('PUT', `raindrop/${item._id}`, { tags: ['python', 'C++', 'Web'] })
		expect(edited.tags).toEqual(['C++', 'Python', 'Web'])

		const tags = async () => (await call('GET', 'filters/0?perpage=50&tagsSort=_id')).tags.map((t) => t._id)
		await call('PUT', 'tags/0', { tag: 'web', replace: 'Www' })
		await call('PUT', 'tags/0', { tag: 'python', replace: 'WWW' })
		await call('DELETE', `tag?tag=${encodeURIComponent('C++')}`)
		expect(await tags()).toEqual(['Www'])

		await call('PUT', 'raindrops/0?perpage=50&dangerAll=true', { tags: ['Go'], ids: [item._id] })
		expect(await tags()).toEqual(['Go', 'Www'])
		await call('PUT', 'raindrops/0?perpage=50&dangerAll=true', { tags: [] })
		expect(await tags()).toEqual([])
	})
})

describe.skipIf(!url || !key || !serviceKey)('Bulk actions against local Supabase', () => {
	it('moves, favorites and deletes the selected or all matching Bookmarks', async () => {
		const email = `bulk-${Date.now()}@test.local`
		const password = 'secret-password'
		await createClient(url, serviceKey).auth.admin.createUser({ email, password, email_confirm: true })
		const call = adapter(createClient(url, key, { db: { schema: 'api' }, auth: { persistSession: false } }))
		await call('POST', 'auth/email/login', { email, password })

		const { item: dest } = await call('POST', 'collection', { title: 'Dest' })
		const { items } = await call('POST', 'raindrops', {
			items: ['alpha-1', 'alpha-2', 'beta'].map((t) => ({ link: `https://unreachable.invalid/${t}`, title: t })),
		})
		const titles = async (path) => (await call('GET', path)).items.map((i) => i.title).sort()

		await call('PUT', 'raindrops/-1?dangerAll=true', {
			important: true,
			ids: [items.find((i) => i.title == 'alpha-1')._id],
		})
		expect(await titles('raindrops/0?search=%E2%9D%A4%EF%B8%8F')).toEqual(['alpha-1'])
		expect(await call('PUT', 'raindrops/-1?search=alpha&dangerAll=true', { collectionId: dest._id })).toEqual({
			result: true,
			modified: 2,
		})
		expect(await titles(`raindrops/${dest._id}`)).toEqual(['alpha-1', 'alpha-2'])
		await call('DELETE', `raindrops/${dest._id}?search=2&dangerAll=true`)
		expect(await titles('raindrops/-99')).toEqual(['alpha-2'])
		await call('PUT', 'raindrops/-99?dangerAll=true', { collectionId: -1 })
		expect(await titles('raindrops/-1')).toEqual(['alpha-2', 'beta'])
	})
})

describe.skipIf(!url || !key || !serviceKey)('Export against local Supabase', () => {
	it('exports HTML and CSV that the import parser reads back', async () => {
		const email = `export-${Date.now()}@test.local`
		const password = 'secret-password'
		await createClient(url, serviceKey).auth.admin.createUser({ email, password, email_confirm: true })
		const call = adapter(createClient(url, key, { db: { schema: 'api' }, auth: { persistSession: false } }))
		await call('POST', 'auth/email/login', { email, password })

		const { item: folder } = await call('POST', 'collection', { title: 'Reading' })
		const saved = {
			link: 'https://unreachable.invalid/a?x=1&y=2',
			title: 'A & "B"',
			excerpt: 'An, excerpt',
			note: 'My <note>',
			tags: ['js', 'web'],
			cover: 'https://unreachable.invalid/c.png',
			important: true,
			collectionId: folder._id,
		}
		const { items } = await call('POST', 'raindrops', {
			items: [saved, { link: 'https://unreachable.invalid/loose', title: 'Loose' }],
		})

		const html = await call('GET', 'raindrops/0/export.html')
		const csv = await call('GET', 'raindrops/0/export.csv')
		const { collectionId, ...fields } = saved
		expect(parseImport([html, csv]).items).toMatchObject([
			{ title: 'Reading', folders: [], bookmarks: [{ ...fields, created: expect.any(String) }] },
			{ title: '', folders: [], bookmarks: [{ link: 'https://unreachable.invalid/loose', title: 'Loose' }] },
		])
		const one = await call('GET', `raindrops/0/export.csv?ids=${items[1]._id}`)
		expect(one.trim().split('\n')).toHaveLength(2)
	})
})

describe.skipIf(!url || !key || !serviceKey)('Search against local Supabase', () => {
	it('finds Bookmarks by word and Tag, most relevant first', async () => {
		const email = `search-${Date.now()}@test.local`
		const password = 'secret-password'
		await createClient(url, serviceKey).auth.admin.createUser({ email, password, email_confirm: true })
		const call = adapter(createClient(url, key, { db: { schema: 'api' }, auth: { persistSession: false } }))
		await call('POST', 'auth/email/login', { email, password })

		await call('POST', 'raindrops', {
			items: [
				{ link: 'https://unreachable.invalid/python', title: 'Snakes' },
				{ link: 'https://unreachable.invalid/b', title: 'Python tips', tags: ['Code'] },
				{ link: 'https://unreachable.invalid/c', title: 'Rust', tags: ['Code'] },
			],
		})
		const found = async (search) =>
			(await call('GET', `raindrops/0?sort=score&search=${encodeURIComponent(search)}`)).items.map((i) => i.title)
		expect(await found('python')).toEqual(['Python tips', 'Snakes'])
		expect(await found('#code -python')).toEqual(['Rust'])
	})
})

describe.skipIf(!url || !key || !serviceKey)('Views, sorts and settings against local Supabase', () => {
	it('keeps settings and each space’s view settings, sorts and reorders', async () => {
		const email = `settings-${Date.now()}@test.local`
		const password = 'secret-password'
		await createClient(url, serviceKey).auth.admin.createUser({ email, password, email_confirm: true })
		const call = adapter(createClient(url, key, { db: { schema: 'api' }, auth: { persistSession: false } }))
		await call('POST', 'auth/email/login', { email, password })

		const config = {
			default_collection_view: 'grid',
			raindrops_sort: 'title',
			raindrops_buttons: ['edit'],
			theme: 'night',
			tags_sort: '-count',
			raindrops_search_by_score: false,
		}
		await call('PUT', 'user', { config })
		expect((await call('GET', 'user')).user.config).toMatchObject(config)

		const { item: work } = await call('POST', 'collection', { title: 'Work' })
		expect(work.view).toBe('grid')
		await call('PUT', `collection/${work._id}`, {
			view: 'masonry',
			raindropsSort: 'sort',
			raindropsHide: ['masonry_tags'],
		})
		await call('PUT', 'collection/-99', { view: 'simple' })
		expect((await call('GET', `collection/${work._id}`)).item).toMatchObject({
			view: 'masonry',
			raindropsSort: 'sort',
			raindropsHide: ['masonry_tags'],
		})
		expect((await call('GET', 'user/stats')).items.map((i) => i.view)).toEqual(['grid', 'grid', 'simple'])

		const { items } = await call('POST', 'raindrops', {
			items: ['b', 'a', 'c'].map((t) => ({
				link: `https://unreachable.invalid/${t}`,
				title: t,
				collectionId: work._id,
			})),
		})
		const titles = async (sort) => (await call('GET', `raindrops/${work._id}?sort=${sort}`)).items.map((i) => i.title)
		expect(await titles('title')).toEqual(['a', 'b', 'c'])
		await call('PUT', `raindrop/${items.find((i) => i.title == 'b')._id}`, { order: 0, collectionId: work._id })
		expect((await titles('sort'))[0]).toBe('b')
	})
})

describe.skipIf(!url || !key || !serviceKey)('file uploads against local Supabase', () => {
	const signIn = async (name) => {
		const email = `${name}-${Date.now()}@test.local`
		const password = 'secret-password'
		await createClient(url, serviceKey).auth.admin.createUser({ email, password, email_confirm: true })
		const client = createClient(url, key, { db: { schema: 'api' }, auth: { persistSession: false } })
		const call = adapter(client)
		await call('POST', 'auth/email/login', { email, password })
		return { client, call }
	}

	it('uploads, lists and downloads a file; the bucket is private', async () => {
		const { client, call } = await signIn('files')
		const { item } = await call('PUT', 'raindrop/file', {
			file: new File(['# Notes'], 'notes.md', { type: 'text/markdown' }),
			collectionId: -1,
		})
		expect(item).toMatchObject({ title: 'notes.md', type: 'file', fileType: 'file', link: `/file/${item._id}` })
		expect((await call('GET', 'raindrops/-1')).items.map((i) => i._id)).toEqual([item._id])
		expect((await call('GET', 'raindrops/0?search=duplicate%3Atrue')).count).toBe(0)

		const { url: signed } = await call('GET', `raindrop/${item._id}/file?download`)
		const res = await fetch(signed)
		expect(await res.text()).toBe('# Notes')
		expect(res.headers.get('content-disposition')).toContain('notes.md')

		// Without a session, or as another owner, the file cannot be read
		const [{ file_path: path }] = await client.rpc('get_bookmark', { id: item._id }).then((r) => r.data)
		const anon = await createClient(url, key).storage.from('files').download(path)
		expect(anon.error).not.toBeNull()
		const other = await signIn('other')
		expect((await other.client.storage.from('files').download(path)).error).not.toBeNull()
		await expect(other.call('GET', `raindrop/${item._id}/file`)).rejects.toMatchObject({ status: 404 })
		const intrude = await other.client.storage.from('files').upload(`${path.split('/')[0]}/x`, new Blob(['x']), {
			contentType: 'text/plain',
		})
		expect(intrude.error).not.toBeNull()
	})

	it('leaves no file behind when the save fails, and keeps a saved one', async () => {
		const { client, call } = await signIn('orphans')
		const {
			data: { user },
		} = await client.auth.getUser()
		const bucket = client.storage.from('files')
		const upload = (collectionId) =>
			call('PUT', 'raindrop/file', { file: new File(['x'], 'a.txt', { type: 'text/plain' }), collectionId })
		await expect(upload(999999999)).rejects.toBeDefined()
		expect((await bucket.list(user.id)).data).toEqual([])

		await upload(-1)
		const [{ name }] = (await bucket.list(user.id)).data
		await bucket.remove([`${user.id}/${name}`])
		expect((await bucket.list(user.id)).data).toHaveLength(1)
	})

	it('shows an uploaded image as its cover', async () => {
		const { call } = await signIn('covers')
		await call('PUT', 'raindrop/file', { file: new File(['png'], 'cat.png', { type: 'image/png' }), collectionId: -1 })
		const [{ cover }] = (await call('GET', 'raindrops/-1')).items
		expect(await (await fetch(cover)).text()).toBe('png')
	})

	it('refuses a type the bucket does not take, even past the adapter', async () => {
		const { client } = await signIn('types')
		const {
			data: { user },
		} = await client.auth.getUser()
		const { error } = await client.storage
			.from('files')
			.upload(`${user.id}/page`, new Blob(['<p>']), { contentType: 'text/html' })
		expect(error).not.toBeNull()
	})
})

describe.skipIf(!url || !key || !serviceKey)('personal tokens against local Supabase', () => {
	it('lets a script with a token reach the owner, and nobody else', async () => {
		const email = `tokens-${Date.now()}@test.local`
		const password = 'secret-password'
		await createClient(url, serviceKey).auth.admin.createUser({ email, password, email_confirm: true })
		const call = adapter(createClient(url, key, { db: { schema: 'api' }, auth: { persistSession: false } }))
		await call('POST', 'auth/email/login', { email, password })
		await call('POST', 'raindrops', { items: [{ link: 'https://unreachable.invalid/token', collectionId: -1 }] })
		const { item } = await call('POST', 'tokens', { name: 'script' })
		expect(item.token).toMatch(/^hrd_[0-9a-f]{64}$/)

		// As a script would: curl -X POST $URL/rest/v1/rpc/list_bookmarks -H "apikey: $KEY" -H "X-Hoardly-Token: hrd_..."
		const script = (token, fn = 'list_bookmarks', args = { space: 'all' }) =>
			fetch(`${url}/rest/v1/rpc/${fn}`, {
				method: 'POST',
				headers: {
					apikey: key,
					'X-Hoardly-Token': token,
					'Content-Type': 'application/json',
					'Content-Profile': 'api',
				},
				body: JSON.stringify(args),
			})
		const res = await script(item.token)
		expect(res.status).toBe(200)
		expect((await res.json()).map((b) => b.url)).toEqual(['https://unreachable.invalid/token'])
		const lastChange = async () => (await call('GET', 'tokens')).items[0].last_used_at
		expect(await lastChange()).toBeNull()

		// A call that changes data stamps the token's last change
		const saved = await script(item.token, 'save_bookmarks', {
			items: [{ url: 'https://unreachable.invalid/by-script' }],
		})
		expect(saved.status).toBe(200)
		const { items } = await call('GET', 'tokens')
		expect(items).toMatchObject([{ id: item.id, name: 'script' }])
		expect(items[0].last_used_at).not.toBeNull()
		expect(items[0]).not.toHaveProperty('token')

		expect((await script('hrd_wrong')).status).toBe(401)
		expect(await call('DELETE', `token/${item.id}`)).toEqual({ result: true })
		expect((await script(item.token)).status).toBe(401)
	})
})

describe.skipIf(!url || !key || !serviceKey)('backups against local Supabase', () => {
	const signIn = async (name) => {
		const email = `${name}-${Date.now()}@test.local`
		const password = 'secret-password'
		const { data } = await createClient(url, serviceKey).auth.admin.createUser({ email, password, email_confirm: true })
		const client = createClient(url, key, { db: { schema: 'api' }, auth: { persistSession: false } })
		const call = adapter(client)
		await call('POST', 'auth/email/login', { email, password })
		return { client, call, id: data.user.id }
	}

	it('sets the frequency and backs up now, once at a time; only the owner reads the files', async () => {
		const owner = await signIn('backups')
		expect(await owner.call('GET', 'backups')).toEqual({ result: true, frequency: 'weekly', items: [] })
		expect((await owner.call('PUT', 'backups', { frequency: 'monthly' })).frequency).toBe('monthly')
		const { items } = await owner.call('POST', 'backups')
		expect(items).toMatchObject([{ status: 'running', path: `${owner.id}/${items[0].id}` }])
		await expect(owner.call('POST', 'backups')).rejects.toMatchObject({ error: '55000' })

		// The database writes the files with the secret key; here the service key stands in
		const path = `${owner.id}/${items[0].id}.html`
		const admin = createClient(url, serviceKey).storage.from('backups')
		expect((await admin.upload(path, new Blob(['<DL>'], { type: 'text/html' }))).error).toBeNull()
		expect((await owner.client.storage.from('backups').download(path)).error).toBeNull()
		const other = await signIn('backups-other')
		expect((await other.call('GET', 'backups')).items).toEqual([])
		expect((await other.client.storage.from('backups').download(path)).error).not.toBeNull()
		expect((await createClient(url, key).storage.from('backups').download(path)).error).not.toBeNull()
		await admin.remove([path])
	})
})
