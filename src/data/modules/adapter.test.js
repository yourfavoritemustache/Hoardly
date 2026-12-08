import { describe, it, expect } from 'vitest'
import adapter from './adapter'
import ApiError from './error'

function fakeClient(response) {
	const calls = []
	return {
		calls,
		async rpc(fn, args) {
			calls.push([fn, args])
			return response
		},
	}
}

describe('adapter', () => {
	it('routes a Raindrop endpoint to an api function', async () => {
		const client = fakeClient({ data: 'pong', error: null, status: 200 })
		expect(await adapter(client)('GET', 'ping')).toEqual({ result: true, item: 'pong' })
		expect(client.calls).toEqual([['ping', undefined]])
	})

	it('leaves endpoints it does not know to the caller', () => {
		const client = fakeClient({})
		expect(adapter(client)('GET', 'raindrops/0')).toBeUndefined()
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

// Supabase auth stand-in: each method answers from `answers`, or fails with `errors[name]`
function fakeAuth(answers, errors = {}) {
	const calls = []
	const answer = (name) => async (args) => {
		calls.push([name, args])
		return { data: answers[name] ?? null, error: errors[name] ?? null }
	}
	return {
		calls,
		auth: {
			signInWithPassword: answer('signInWithPassword'),
			signOut: answer('signOut'),
			getUser: answer('getUser'),
			mfa: {
				getAuthenticatorAssuranceLevel: answer('aal'),
				listFactors: answer('listFactors'),
				enroll: answer('enroll'),
				unenroll: answer('unenroll'),
				challengeAndVerify: answer('challengeAndVerify'),
			},
		},
	}
}

const owner = {
	id: 'u1',
	email: 'me@test.local',
	email_confirmed_at: '2026-12-01T00:00:00Z',
	created_at: '2026-12-01T00:00:00Z',
	updated_at: '2026-12-02T00:00:00Z',
	factors: [],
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
		expect(await adapter({ auth })('GET', 'user')).toEqual({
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
