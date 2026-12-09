// Runs against a local Supabase (`supabase start`); skipped unless SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are set.
import { describe, it, expect } from 'vitest'
import { createClient } from '@supabase/supabase-js'
import adapter from './adapter'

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
