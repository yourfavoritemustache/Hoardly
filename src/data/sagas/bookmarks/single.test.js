import { describe, it, expect, vi } from 'vitest'
import { runSaga } from 'redux-saga'

vi.mock('../../modules/api', () => ({ default: {} }))
import { reparse } from './single'

const run = async (action) => {
	const dispatched = []
	const state = { bookmarks: { elements: { 7: { _id: 7, link: 'https://a.test/' } }, drafts: {} } }
	await runSaga({ dispatch: (a) => dispatched.push(a), getState: () => state }, reparse, action).toPromise()
	return dispatched[0].set
}

describe('Refresh', () => {
	it('Refresh image empties only the cover, so title and description stay', async () => {
		const set = await run({ _id: 7, imageOnly: true })
		expect(Object.keys(set).sort()).toEqual(['cover', 'media', 'pleaseParse'])
		expect(set.cover).toBe('')
	})

	it('Refresh all fields empties title, description and cover', async () => {
		expect(await run({ _id: 7 })).toMatchObject({ title: 'https://a.test/', excerpt: '', cover: '' })
	})
})
