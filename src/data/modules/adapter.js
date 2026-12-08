import ApiError from './error'

// Raindrop endpoints answered by Hoardly's `api` functions. Each handler returns Raindrop's JSON shape.
const routes = {
	'GET ping': async (rpc) => ({ result: true, item: await rpc('ping') }),
}

// Returns call(method, url, data): a promise for routed endpoints, undefined for the rest.
export default function adapter(client) {
	async function rpc(fn, args) {
		const { data, error, status } = await client.rpc(fn, args)
		if (error) throw new ApiError({ status, error: error.code, errorMessage: error.message })
		return data
	}

	return (method, url, data) => routes[`${method} ${url}`]?.(rpc, data)
}
