// Test stand-ins for the Supabase client, shared by the adapter tests and the mobile app's screen tests.

// rpc stand-in: every call answers `response`
export function fakeClient(response) {
	const calls = []
	return {
		calls,
		async rpc(fn, args) {
			calls.push([fn, args])
			return response
		},
	}
}

// rpc stand-in: each api function answers its data from `answers` (a value, or a function of the call's args)
export function fakeRpc(answers) {
	const calls = []
	return {
		calls,
		async rpc(fn, args) {
			calls.push([fn, args])
			const data = typeof answers[fn] == 'function' ? answers[fn](args) : answers[fn]
			return { data, error: null, status: 200 }
		},
	}
}

// Supabase auth stand-in: each method answers from `answers` (a value, or a function of the call's args),
// or fails with `errors[name]`. Both are read at call time, so a test can change them between steps.
export function fakeAuth(answers, errors = {}) {
	const calls = []
	const answer = (name) => async (args) => {
		calls.push([name, args])
		if (errors[name]) return { data: null, error: errors[name] }
		const data = typeof answers[name] == 'function' ? answers[name](args) : answers[name]
		return { data: data ?? null, error: null }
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
