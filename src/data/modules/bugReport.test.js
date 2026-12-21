import { describe, expect, it } from 'vitest'
import { submitBugReport } from './bugReport'

// supabase.functions.invoke's shape: { data, error }; `sent` collects what reached it
function invoker(answer) {
	const sent = []
	const invoke = async (name, opts) => (sent.push([name, opts.body]), answer)
	return { sent, invoke }
}

const context = { platform: 'Web', page: '/my/0' }

describe('submitBugReport', () => {
	it('sends the report to create-issue and gives back the issue', async () => {
		const { sent, invoke } = invoker({ data: { number: 7, url: 'https://github.com/o/r/issues/7' }, error: null })

		expect(await submitBugReport(invoke, { title: ' Crash ', description: 'On open' }, context)).toEqual({
			number: 7,
			url: 'https://github.com/o/r/issues/7',
		})
		expect(sent).toEqual([['create-issue', { title: 'Crash', description: 'On open', context }]])
	})

	it('refuses a blank title without calling the function', async () => {
		const { sent, invoke } = invoker({ data: null, error: null })
		await expect(submitBugReport(invoke, { title: '  ', description: 'x' }, context)).rejects.toThrow(
			'Title is required',
		)
		expect(sent).toEqual([])
	})

	it('throws when the function fails, so the form keeps the typed text', async () => {
		const { invoke } = invoker({ data: null, error: { message: 'Edge Function returned a non-2xx status code' } })
		await expect(submitBugReport(invoke, { title: 'Crash', description: '' }, context)).rejects.toThrow(
			'Edge Function returned a non-2xx status code',
		)
	})
})
