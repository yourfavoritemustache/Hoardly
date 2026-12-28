import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { runSaga, stdChannel } from 'redux-saga'

vi.mock('../../modules/api', () => ({ default: { get: vi.fn() } }))
import Api from '../../modules/api'
import details, { poll } from './details'
import { SPACE_LOAD_SUCCESS, SPACE_NEXTPAGE_SUCCESS } from '../../constants/bookmarks'

const run = async (start, answers, drafts = {}) => {
	Api.get.mockReset()
	answers.forEach((a) => Api.get.mockResolvedValueOnce({ item: a }))
	const dispatched = []
	const task = runSaga(
		{ dispatch: (a) => dispatched.push(a), getState: () => ({ bookmarks: { drafts } }) },
		poll,
		start,
	)
	await vi.runAllTimersAsync()
	await task.toPromise()
	return dispatched
}

describe('waiting for page details', () => {
	beforeEach(() => vi.useFakeTimers())
	afterEach(() => vi.useRealTimers())

	it('asks again until the fetch is done, updating the list and the open edit panel', async () => {
		const waiting = { _id: 7, reparse: true, issues: [] }
		const done = { _id: 7, reparse: false, issues: [] }
		const dispatched = await run(waiting, [waiting, done], { 7: { item: { _id: 7 } }, 8: { item: { _id: 8 } } })
		expect(Api.get).toHaveBeenCalledTimes(2)
		expect(dispatched.map((a) => [a.type, a._id, a.item.reparse])).toEqual([
			['BOOKMARK_LOAD_SUCCESS', 7, true],
			['BOOKMARK_DRAFT_LOAD_SUCCESS', '7', true],
			['BOOKMARK_LOAD_SUCCESS', 7, false],
			['BOOKMARK_DRAFT_LOAD_SUCCESS', '7', false],
		])
	})

	it('stops when a new Issue log entry appears, though a retry is still pending', async () => {
		const old = { reason: 'Page answered 503 (server error)' }
		const failed = { _id: 7, reparse: true, issues: [{ reason: 'Timed out after 20 s' }, old] }
		await run({ _id: 7, reparse: true, issues: [old] }, [failed])
		expect(Api.get).toHaveBeenCalledTimes(1)
	})

	it('asks for Bookmarks a list shows waiting, such as one saved from the Android share sheet, unless the retry is far off', async () => {
		Api.get.mockReset()
		Api.get.mockResolvedValue({ item: { _id: 7, reparse: false, issues: [] } })
		const channel = stdChannel()
		const task = runSaga({ channel, dispatch: () => {}, getState: () => ({ bookmarks: { drafts: {} } }) }, details)
		const later = (minutes) => new Date(Date.now() + minutes * 60000).toISOString()
		channel.put({
			type: SPACE_LOAD_SUCCESS,
			items: [
				{ _id: 7, reparse: true, issues: [] },
				{ _id: 8, reparse: false },
				// Its retry is an hour away: nothing to see for now
				{ _id: 9, reparse: true, issues: [{ reason: 'Timed out', retry_at: later(60) }] },
			],
		})
		channel.put({
			type: SPACE_NEXTPAGE_SUCCESS,
			items: [{ _id: 10, reparse: true, issues: [{ reason: 'Timed out', retry_at: later(2) }] }],
		})
		await vi.advanceTimersByTimeAsync(500)
		task.cancel()
		expect(Api.get.mock.calls).toEqual([['raindrop/7'], ['raindrop/10']])
	})

	it('asks twice a second at first, then every second while the page may still answer, then every 10 s, and gives up after 3 minutes', async () => {
		const waiting = { _id: 7, reparse: true, issues: [] }
		const start = Date.now()
		const asked = []
		Api.get.mockReset()
		Api.get.mockImplementation(async () => (asked.push((Date.now() - start) / 1000), { item: waiting }))
		const task = runSaga({ dispatch: () => {}, getState: () => ({ bookmarks: { drafts: {} } }) }, poll, waiting)
		await vi.runAllTimersAsync()
		await task.toPromise()
		expect(asked).toEqual([
			0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24,
			25, 26, 27, 28, 29, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 170, 180,
		])
	})
})
