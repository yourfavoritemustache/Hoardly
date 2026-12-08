import ApiError from './error'

// Raindrop endpoints answered by Hoardly's `api` functions and Supabase Auth. Each handler returns Raindrop's JSON shape.
const routes = {
	'GET ping': async ({ rpc }) => ({ result: true, item: await rpc('ping') }),

	// Signed in only when the session has reached the user's highest level (aal2 once TOTP is on)
	'GET user': async ({ auth }) => {
		const { currentLevel, nextLevel } = await check(auth.mfa.getAuthenticatorAssuranceLevel())
		if (!currentLevel || (nextLevel == 'aal2' && currentLevel != 'aal2')) throw new ApiError({ status: 401 })
		return { result: true, user: await currentUser(auth) }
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

	return (method, url, data) => {
		const [path, query] = url.split('?')
		return routes[`${method} ${path}`]?.({ rpc, auth: client.auth }, data, new URLSearchParams(query))
	}
}

// Unwraps a Supabase Auth { data, error } answer
async function check(answer) {
	const { data, error } = await answer
	if (error) throw new ApiError({ status: error.status, error: error.code, errorMessage: error.message })
	return data
}
