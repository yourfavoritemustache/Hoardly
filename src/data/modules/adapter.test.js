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
