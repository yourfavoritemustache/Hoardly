import browser from './browser'

// The calls src/data/modules/supabase.js makes to keep the Supabase session
it('keeps the Supabase session across reads, and forgets it on removal', async () => {
	await browser.storage.local.set({ 'sb-auth-token': '{"access_token":"t"}' })
	expect((await browser.storage.local.get('sb-auth-token'))['sb-auth-token']).toBe('{"access_token":"t"}')

	await browser.storage.local.remove('sb-auth-token')
	expect((await browser.storage.local.get('sb-auth-token'))['sb-auth-token'] ?? null).toBeNull()
})

it('survives an app restart (a fresh module over the same device storage)', async () => {
	await browser.storage.local.set({ 'sb-auth-token': 'kept' })
	let restarted
	jest.isolateModules(() => (restarted = require('./browser').default))

	expect(restarted).not.toBe(browser)
	expect((await restarted.storage.local.get('sb-auth-token'))['sb-auth-token']).toBe('kept')
})
