import { runSaga } from 'redux-saga'
import ApiError from './error'
import adapter from './adapter'
import supabase from './supabase'

// Every endpoint goes to Supabase through the adapter; one it doesn't know is refused here, never sent to Raindrop
const adapt = adapter(supabase)

// A target can answer requests the server never got an answer to (error status 0, no network): standIn(method, url,
// error, data) resolves with what the target holds, or rejects with the error. The Android app answers from its
// downloads and queues changes.
let standIn
export const setStandIn = (fn) => (standIn = fn)

function route(method, url, data) {
	const adapted = adapt(method, url, data)
	if (!adapted) throw new ApiError({ status: 501, errorMessage: `${method} ${url.split('?')[0]}: not supported` })
	if (!standIn) return adapted
	return adapted.catch((error) => {
		if (error?.status !== 0) throw error
		return standIn(method, url, error, data)
	})
}

function* get(url) {
	return yield route('GET', url)
}

function* put(url, data = {}) {
	return yield route('PUT', url, data)
}

function* post(url, data = {}) {
	return yield route('POST', url, data)
}

function* upload(url, body) {
	return yield route('PUT', url, body)
}

function* del(url, data = {}) {
	return yield route('DELETE', url, data)
}

const convertGeneratorToPromise = (gen) =>
	function () {
		const a = arguments
		return runSaga({ onError: () => {} }, function* () {
			return yield gen(...a)
		}).toPromise()
	}

export default {
	get,
	put,
	post,
	del,
	upload,

	_get: convertGeneratorToPromise(get),
	_put: convertGeneratorToPromise(put),
	_post: convertGeneratorToPromise(post),
	_del: convertGeneratorToPromise(del),
	_upload: convertGeneratorToPromise(upload),
}
