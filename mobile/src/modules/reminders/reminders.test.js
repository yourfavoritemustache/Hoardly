import { AppState, Linking, NativeModules } from 'react-native'
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native'
import { account, bookmarkRow, data } from '../../test/supabase'
import { renderApp } from '../../test/render'

jest.mock('data/modules/supabase', () => require('../../test/supabase').client)

const { alarms } = NativeModules.Reminders

// The server's Bookmarks with a Reminder, as the reminder:true filter lists them
let withReminder = []
const original = data.list_bookmarks
beforeEach(() => {
	account.level = 'aal1'
	account.factors = []
	withReminder = []
	data.list_bookmarks = ({ search }) =>
		search == 'reminder:true' ? withReminder.map((row) => ({ ...row, count: withReminder.length })) : original
})
afterEach(() => {
	data.list_bookmarks = original
})

// RN's AppState mock records listeners only; src/index.js's (the Supabase token refresh) needs the real client
function backInForeground() {
	for (const [event, listener] of AppState.addEventListener.mock.calls.slice(1))
		if (event == 'change') listener('active')
}

it('schedules at app start a Reminder set elsewhere, with its title and Note', async () => {
	withReminder = [bookmarkRow({ id: 3, title: 'Read later', note: 'Why', remind_at: '2026-12-20T09:00:00+00:00' })]
	await renderApp()

	await waitFor(() =>
		expect([...alarms.values()]).toEqual([
			{ id: 3, at: Date.parse('2026-12-20T09:00:00Z'), title: 'Read later', text: 'Why' },
		]),
	)
})

it('picks up Reminders changed elsewhere when the app comes back to the foreground', async () => {
	withReminder = [bookmarkRow({ id: 3, remind_at: '2026-12-20T09:00:00+00:00' })]
	await renderApp()
	await waitFor(() => expect(alarms.has(3)).toBe(true))

	withReminder = [bookmarkRow({ id: 4, remind_at: '2026-12-21T09:00:00+00:00' })]
	await act(async () => backInForeground())

	await waitFor(() => expect([...alarms.keys()]).toEqual([4]))
})

it("opens the Bookmark from its notification's link", async () => {
	// RN's Linking mock, a jest.fn
	Linking.getInitialURL.mockResolvedValueOnce('hoardly://bookmark/7')
	data.get_bookmark = [bookmarkRow({ title: 'Due today' })]
	await renderApp()

	expect(await screen.findByDisplayValue('Due today')).toBeTruthy()
	delete data.get_bookmark
})

it('cancels every Reminder on sign-out', async () => {
	withReminder = [bookmarkRow({ id: 3, remind_at: '2026-12-20T09:00:00+00:00' })]
	await renderApp()
	await waitFor(() => expect(alarms.size).toBe(1))

	await fireEvent.press(await screen.findByLabelText('Settings'))
	await fireEvent.press(await screen.findByText('Log out'))

	await waitFor(() => expect(alarms.size).toBe(0))
})
