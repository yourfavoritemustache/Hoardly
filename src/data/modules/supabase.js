import { createClient } from '@supabase/supabase-js'
import browser from '~target/extension/browser'

// The extension keeps its session in browser storage, shared by the popup, side panel and background worker
// (which has no localStorage); the web app keeps supabase-js's default, localStorage.
const storage = browser && {
	getItem: async (key) => (await browser.storage.local.get(key))[key] ?? null,
	setItem: (key, value) => browser.storage.local.set({ [key]: value }),
	removeItem: (key) => browser.storage.local.remove(key),
}

export default createClient(process.env.SUPABASE_URL, process.env.SUPABASE_PUBLISHABLE_KEY, {
	db: { schema: 'api' },
	...(storage && { auth: { storage } }),
})
