import { describe, expect, it } from 'vitest'
import { handleCreateIssue } from './handler.js'

const at = new Date('2026-12-21T10:00:00Z')

// The deps a signed-in report reaches: `filed` collects the issues sent to GitHub
function deps({ session = true, github } = {}) {
	const filed = []
	return {
		filed,
		verifySession: async (jwt) => session && jwt == 'good-jwt',
		createIssue:
			github ??
			(async (issue) => {
				filed.push(issue)
				return { number: 7, url: 'https://github.com/o/r/issues/7' }
			}),
		now: () => at,
	}
}

const post = (body, jwt = 'good-jwt') =>
	new Request('https://fn.local/create-issue', {
		method: 'POST',
		headers: { 'content-type': 'application/json', ...(jwt && { authorization: `Bearer ${jwt}` }) },
		body: typeof body == 'string' ? body : JSON.stringify(body),
	})

describe('create-issue', () => {
	it('refuses a request without a valid session', async () => {
		const d = deps()
		expect((await handleCreateIssue(post({ title: 'x' }, null), d)).status).toBe(401)
		expect((await handleCreateIssue(post({ title: 'x' }, 'forged'), d)).status).toBe(401)
		expect(d.filed).toEqual([])
	})

	it('files the report as an issue for triage and answers with its number and link', async () => {
		const d = deps()
		const res = await handleCreateIssue(
			post({
				title: '  Cover missing  ',
				description: 'The cover of my Bookmark is blank.',
				context: {
					platform: 'Android',
					page: 'space/browse',
					appVersion: '1.1.0',
					os: 'Android 15',
					device: 'Google Pixel 8',
					window: '412x915',
					secret: 'dropped',
				},
			}),
			d,
		)

		expect(res.status).toBe(200)
		expect(await res.json()).toEqual({ number: 7, url: 'https://github.com/o/r/issues/7' })
		expect(d.filed).toEqual([
			{
				title: 'Cover missing',
				labels: ['needs-triage', 'from-app'],
				body: [
					'## Description',
					'',
					'The cover of my Bookmark is blank.',
					'',
					'## Context',
					'',
					'- Platform: Android',
					'- Page: space/browse',
					'- App version: 1.1.0',
					'- OS: Android 15',
					'- Device: Google Pixel 8',
					'- Window size: 412x915',
					'- Reported at: 2026-12-21T10:00:00.000Z',
				].join('\n'),
			},
		])
	})

	it('refuses a blank title or a body that is not JSON', async () => {
		const d = deps()
		expect((await handleCreateIssue(post({ title: '   ', description: 'x' }), d)).status).toBe(400)
		expect((await handleCreateIssue(post({ title: 42 }), d)).status).toBe(400)
		expect((await handleCreateIssue(post('{oops'), d)).status).toBe(400)
		expect(d.filed).toEqual([])
	})

	it('caps the title at 200 characters and the description at 5000', async () => {
		const d = deps()
		await handleCreateIssue(post({ title: 't'.repeat(250), description: 'd'.repeat(6000) }), d)
		const [{ title, body }] = d.filed
		expect(title).toHaveLength(200)
		expect(body).toContain('d'.repeat(5000) + '\n')
		expect(body).not.toContain('d'.repeat(5001))
	})

	it('says so when there is no description or context', async () => {
		const d = deps()
		await handleCreateIssue(post({ title: 'Crash' }), d)
		expect(d.filed[0].body).toBe(
			['## Description', '', '_No description._', '', '## Context', '', '- Reported at: 2026-12-21T10:00:00.000Z'].join(
				'\n',
			),
		)
	})

	it('answers 502 when GitHub refuses the issue', async () => {
		const d = deps({
			github: async () => {
				throw new Error('GitHub 403')
			},
		})
		const res = await handleCreateIssue(post({ title: 'Crash' }), d)
		expect(res.status).toBe(502)
		expect(await res.json()).toEqual({ error: 'Could not create the issue' })
	})

	it('answers the browser preflight without a session', async () => {
		const res = await handleCreateIssue(new Request('https://fn.local/create-issue', { method: 'OPTIONS' }), deps())
		expect(res.status).toBe(200)
		expect(res.headers.get('access-control-allow-headers')).toContain('authorization')
	})
})
