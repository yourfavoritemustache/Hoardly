import plan from './plan'

// Bookmarks as the adapter lists them, and alarms as the phone keeps them
const bookmark = (_id, date, fields) => ({ _id, title: `Bookmark ${_id}`, note: '', reminder: { date }, ...fields })
const alarm = (id, date, fields) => ({ id, at: Date.parse(date), title: `Bookmark ${id}`, text: '', ...fields })

it('schedules a new Reminder at its time, with the title and the start of the Note', () => {
	const note = 'n'.repeat(250)
	expect(plan([bookmark(1, '2026-12-20T09:00:00Z', { note })], [])).toEqual({
		cancel: [],
		schedule: [alarm(1, '2026-12-20T09:00:00Z', { text: 'n'.repeat(200) + '…' })],
	})
})

it('moves a Reminder whose time changed', () => {
	expect(plan([bookmark(1, '2026-12-21T09:00:00Z')], [alarm(1, '2026-12-20T09:00:00Z')])).toEqual({
		cancel: [],
		schedule: [alarm(1, '2026-12-21T09:00:00Z')],
	})
})

it('updates a Reminder whose title or Note changed', () => {
	expect(plan([bookmark(1, '2026-12-20T09:00:00Z', { note: 'Why' })], [alarm(1, '2026-12-20T09:00:00Z')])).toEqual({
		cancel: [],
		schedule: [alarm(1, '2026-12-20T09:00:00Z', { text: 'Why' })],
	})
})

it('cancels a Reminder no longer listed: cleared, in Trash, deleted forever or signed out', () => {
	expect(
		plan([bookmark(2, '2026-12-20T09:00:00Z')], [alarm(1, '2026-12-20T09:00:00Z'), alarm(2, '2026-12-20T09:00:00Z')]),
	).toEqual({
		cancel: [1],
		schedule: [],
	})
	expect(plan([], [alarm(1, '2026-12-20T09:00:00Z'), alarm(2, '2026-12-21T09:00:00Z')])).toEqual({
		cancel: [1, 2],
		schedule: [],
	})
})

it('schedules a Reminder already due but not yet cleared, so it notifies at once', () => {
	expect(plan([bookmark(1, '2020-01-01T00:00:00Z')], [])).toEqual({
		cancel: [],
		schedule: [alarm(1, '2020-01-01T00:00:00Z')],
	})
})

it('does not schedule again one the phone already has, so a due one notifies once', () => {
	const list = [bookmark(1, '2020-01-01T00:00:00Z'), bookmark(2, '2026-12-20T09:00:00Z')]
	expect(plan(list, [alarm(1, '2020-01-01T00:00:00Z'), alarm(2, '2026-12-20T09:00:00Z')])).toEqual({
		cancel: [],
		schedule: [],
	})
})

it('schedules each of several Reminders due at the same time', () => {
	const list = [bookmark(1, '2026-12-20T09:00:00Z'), bookmark(2, '2026-12-20T09:00:00Z')]
	expect(plan(list, []).schedule).toEqual([alarm(1, '2026-12-20T09:00:00Z'), alarm(2, '2026-12-20T09:00:00Z')])
})
