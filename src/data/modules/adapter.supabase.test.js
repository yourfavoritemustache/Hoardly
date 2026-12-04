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
})
