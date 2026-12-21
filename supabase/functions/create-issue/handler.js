// Report a problem: turns a signed-in user's report into a GitHub issue. All logic lives here, with its
// dependencies passed in, so the tests run under Node; index.js wires in Supabase and GitHub for Deno.

const CORS = {
	'access-control-allow-origin': '*',
	'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
	'access-control-allow-methods': 'POST, OPTIONS',
}

const json = (status, body) =>
	new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json' } })

// deps: { verifySession(jwt) → boolean, createIssue({ title, body, labels }) → { number, url }, now() → Date }
export async function handleCreateIssue(req, deps) {
	if (req.method == 'OPTIONS') return new Response('ok', { headers: CORS })

	const jwt = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? ''
	if (!jwt || !(await deps.verifySession(jwt))) return json(401, { error: 'Unauthorized' })

	let input
	try {
		input = await req.json()
	} catch {
		return json(400, { error: 'Invalid JSON' })
	}
	const title = text(input?.title, MAX_TITLE)
	if (!title) return json(400, { error: 'Title is required' })

	const context = input.context && typeof input.context == 'object' ? input.context : {}
	const body = buildBody(text(input.description, MAX_TEXT), context, deps.now())

	try {
		return json(200, await deps.createIssue({ title, body, labels: LABELS }))
	} catch {
		return json(502, { error: 'Could not create the issue' })
	}
}

const LABELS = ['needs-triage', 'from-app']
const MAX_TITLE = 200
const MAX_TEXT = 5000

// What the clients send in `context`, in the order the issue lists it; any other key is dropped.
// The web app sends page, browser and window; the Android app page, OS, device and window.
const CONTEXT = [
	['platform', 'Platform'],
	['page', 'Page'],
	['appVersion', 'App version'],
	['os', 'OS'],
	['device', 'Device'],
	['browser', 'Browser'],
	['window', 'Window size'],
]

// The client's text goes into an issue anyone with the repo can read: coerce, trim and cap it.
const text = (value, max, fallback = '') =>
	typeof value == 'string' && value.trim() ? value.trim().slice(0, max) : fallback

function buildBody(description, context, reportedAt) {
	return [
		'## Description',
		'',
		description || '_No description._',
		'',
		'## Context',
		'',
		...CONTEXT.filter(([key]) => text(context[key], 1)).map(
			([key, label]) => `- ${label}: ${text(context[key], 500).replace(/\s+/g, ' ')}`,
		),
		`- Reported at: ${reportedAt.toISOString()}`,
	].join('\n')
}
