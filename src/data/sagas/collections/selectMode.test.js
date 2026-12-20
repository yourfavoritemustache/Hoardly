import { describe, it, expect, vi, beforeEach } from 'vitest'
import { runSaga } from 'redux-saga'

const put = vi.fn()
vi.mock('../../modules/api', () => ({ default: { put: (...args) => put(...args) } }))
import { merge } from './selectMode'

const run = async (action, ids = [1, 2, 3]) => {
	const dispatched = []
	const state = { collections: { selectMode: { ids }, items: {} } }
	await runSaga({ dispatch: (a) => dispatched.push(a), getState: () => state }, merge, action).toPromise()
	return dispatched
}

describe('Merge selected Collections', () => {
	beforeEach(() => put.mockReset().mockResolvedValue({ result: true }))

	it('merges the other selected Collections into the one picked', async () => {
		const onSuccess = vi.fn()
		const dispatched = await run({ to: 2, onSuccess })
		expect(put).toHaveBeenCalledWith('collections/merge', { ids: [1, 3], to: 2 }, { timeout: 0 })
		expect(dispatched).toContainEqual({ type: 'SPACE_REFRESH_REQ', spaceId: '2' })
		expect(onSuccess).toHaveBeenCalledWith()
	})

	it('fails without a Collection to merge into', async () => {
		const onFail = vi.fn()
		await run({ onFail })
		expect(put).not.toHaveBeenCalled()
		expect(onFail).toHaveBeenCalled()
	})
})
