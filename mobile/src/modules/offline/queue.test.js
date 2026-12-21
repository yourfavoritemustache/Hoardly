import { Alert, AppRegistry, AppState, NativeModules } from 'react-native'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { Bootstrap } from '../../index'
import ExtensionRegistry from '../../extension'
import { account, bookmarkRow, client, data } from '../../test/supabase'
import { renderApp } from '../../test/render'

jest.mock('data/modules/supabase', () => require('../../test/supabase').client)

// A stateful backend: list_bookmarks answers each space from `bookmarks`; the calls that change them are recorded
let bookmarks, sent
const original = { ...data }
const onlineRpc = client.rpc
beforeEach(async () => {
	account.level = 'aal1'
	account.factors = []
	sent = []
	bookmarks = [
		bookmarkRow({ id: 11, title: 'First page', collection_id: 1, url: 'https://example.com/11' }),
		bookmarkRow({ id: 12, title: 'Second page', collection_id: 1, url: 'https://example.com/12' }),
	]
	data.list_bookmarks = ({ space, search, page = 0, per_page = 40 }) => {
		const rows = bookmarks.filter(
			(b) =>
				!b.deleted_at &&
				(space == 'all' || String(b.collection_id ?? 'unsorted') == space) &&
				(search != 'reminder:true' || b.remind_at),
		)
		return rows.slice(page * per_page, (page + 1) * per_page).map((b) => ({ ...b, count: rows.length }))
	}
	data.delete_bookmarks = ({ selection: { ids } }) => {
		sent.push(['delete', ids])
		bookmarks.forEach((b) => ids.includes(b.id) && (b.deleted_at = '2026-12-20T00:00:00+00:00'))
		return ids.length
	}
	data.update_bookmark = ({ id, patch }) => {
		sent.push(['update', id, patch])
		const row = bookmarks.find((b) => b.id == id)
		if (!row) return []
		Object.assign(row, patch)
		return [row]
	}
	jest.spyOn(Alert, 'alert').mockImplementation(() => {})
	await renderApp()
})
afterEach(() => {
	client.rpc = onlineRpc
	for (const fn in data) if (!(fn in original)) delete data[fn]
	Object.assign(data, original)
	jest.restoreAllMocks()
})

// No answer from the server, as supabase-js reports a failed fetch
const noAnswer = { data: null, error: { message: 'TypeError: Network request failed', code: '' }, status: 0 }
const goOffline = () => (client.rpc = async () => noAnswer)
// Online, but Trash gets no answer: the queued changes stay
const trashUnreachable = () =>
	(client.rpc = async (fn, args) => (fn == 'delete_bookmarks' ? noAnswer : onlineRpc(fn, args)))

// RN's AppState mock records listeners only (the first, index.js's, needs a real client): back in the foreground,
// the queued changes are sent
const backOnline = () => {
	client.rpc = onlineRpc
	return act(async () => {
		for (const [event, listener] of AppState.addEventListener.mock.calls.slice(1))
			if (event == 'change') listener('active')
	})
}

// Downloads Projects for offline use, then opens it
const openProjects = async () => {
	await fireEvent.press(await screen.findByLabelText('Download for offline use Projects'))
	await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith('2 bookmarks downloaded for offline use'))
	Alert.alert.mockClear()
	await fireEvent.press(screen.getByText('Projects'))
	await screen.findByText('Second page')
}

it('sends to Trash offline at once, and sends the change once back online', async () => {
	await openProjects()
	goOffline()

	await fireEvent.press(screen.getAllByLabelText('Delete')[0])
	await waitFor(() => expect(screen.getAllByText(/page$/)).toHaveLength(1))
	expect(Alert.alert).not.toHaveBeenCalledWith('Error', expect.anything())
	expect(sent).toEqual([])

	await backOnline()

	await waitFor(() => expect(sent).toEqual([['delete', [11]]]))
})

it('counts a Bookmark opened offline once back online, at the time it was opened', async () => {
	data.record_access = ({ id, at }) => (sent.push(['access', id, at]), null)
	await openProjects()
	goOffline()
	const before = new Date().toISOString()

	await fireEvent.press(screen.getByText('Second page'))
	expect(sent).toEqual([])

	await backOnline()

	await waitFor(() => expect(sent).toEqual([['access', 12, expect.any(String)]]))
	expect(sent[0][2] >= before && sent[0][2] <= new Date().toISOString()).toBe(true)
})

it('shows in Settings how many changes wait for the network, kept when the app restarts', async () => {
	await openProjects()
	goOffline()
	await fireEvent.press(screen.getAllByLabelText('Delete')[0])
	await waitFor(() => expect(screen.getAllByText(/page$/)).toHaveLength(1))
	await fireEvent.press(screen.getAllByLabelText('Delete')[0])
	await waitFor(() => expect(screen.queryAllByText(/page$/)).toHaveLength(0))

	trashUnreachable()
	await screen.unmount()
	await renderApp()
	await fireEvent.press(await screen.findByLabelText('Settings'))

	expect(await screen.findByText('2 changes waiting')).toBeTruthy()
	expect(screen.getByText('Offline changes')).toBeTruthy()
})

// Moves the first Bookmark to Drafts from its swipe button
const moveFirst = async () => {
	await fireEvent.press(screen.getAllByLabelText('Move')[0])
	await waitFor(() => expect(screen.queryByText('Second page')).toBeNull())
	await fireEvent.press(screen.getByText('Drafts'))
	await screen.findByText('Second page')
}

it('moves a Bookmark offline at once, and sends the change once back online', async () => {
	await openProjects()
	goOffline()

	await moveFirst()

	await waitFor(() => expect(screen.queryByText('First page')).toBeNull())
	expect(Alert.alert).not.toHaveBeenCalledWith('Error', expect.anything())
	expect(sent).toEqual([])

	await backOnline()

	await waitFor(() => expect(sent).toEqual([['update', 11, expect.objectContaining({ collection_id: 2 })]]))
})

it('reports a change the server refuses once back online, and drops it', async () => {
	await openProjects()
	goOffline()
	await moveFirst()
	// Deleted elsewhere meanwhile
	bookmarks.splice(0, 1)

	await backOnline()

	await waitFor(() =>
		expect(Alert.alert).toHaveBeenCalledWith('1 change made offline could not be saved', expect.any(String)),
	)
	expect(sent).toEqual([['update', 11, expect.anything()]])
})

it('tags the selected Bookmarks offline, and sends the change once back online', async () => {
	const tagged = []
	data.add_tags = ({ selection: { ids }, names }) => (tagged.push([ids, names]), ids.length)
	await openProjects()
	goOffline()
	await fireEvent.press(screen.getAllByLabelText('Select')[0])
	await screen.findByText('1 selected')

	await fireEvent.press(screen.getByText('Add tags'))
	await fireEvent.changeText(await screen.findByPlaceholderText('Add tags...'), 'read,')
	await screen.findByText('read')
	await fireEvent.press(screen.getByText('Add'))
	await waitFor(() => expect(screen.queryByText('1 selected')).toBeNull())
	expect(tagged).toEqual([])

	await backOnline()

	await waitFor(() => expect(tagged).toEqual([[[11], ['read']]]))
})

// Saves a link from the Android share sheet, Save pressed on its edit sheet
const share = async (text, subject) => {
	NativeModules.ShareViewController.data.mockResolvedValue({ text, subject, files: [] })
	const Root = Bootstrap(ExtensionRegistry)
	await render(<Root />)
	await fireEvent.press(await screen.findByText('Save'))
	await waitFor(() => expect(NativeModules.ShareViewController.close).toHaveBeenCalled())
	await screen.unmount()
}

it('lists a link saved offline from the share sheet in its Collection, and sends a later move to its new id', async () => {
	data.save_bookmarks = ({ items }) => {
		const row = bookmarkRow({ id: 9, title: items[0].title, url: items[0].url })
		sent.push(['save', items[0].url])
		bookmarks.push(row)
		return [row]
	}
	// The session is kept on the phone
	await act(() => new Promise((resolve) => setTimeout(resolve, 100)))
	await screen.unmount()
	goOffline()
	await share('https://example.com/cats', 'Cats')

	await renderApp()
	await fireEvent.press(await screen.findByText('Unsorted'))
	expect(await screen.findByText('Cats')).toBeTruthy()
	await fireEvent.press(screen.getByLabelText('Move'))
	await fireEvent.press(await screen.findByText('Drafts'))
	await waitFor(() => expect(screen.queryByText('Drafts')).toBeNull())

	await backOnline()

	await waitFor(() =>
		expect(sent).toEqual([
			['save', 'https://example.com/cats'],
			['update', 9, expect.objectContaining({ collection_id: 2 })],
		]),
	)
})

it('sends the queued changes from the background sync while the app is closed', async () => {
	await openProjects()
	goOffline()
	await fireEvent.press(screen.getAllByLabelText('Delete')[0])
	await waitFor(() => expect(screen.getAllByText(/page$/)).toHaveLength(1))
	await screen.unmount()
	client.rpc = onlineRpc

	// As reminders/ReminderSyncJob.kt starts it
	await act(async () => AppRegistry.startHeadlessTask(1, 'ReminderSync', {}))

	await waitFor(() => expect(sent).toEqual([['delete', [11]]]))
})

it('drops the queued changes on signing out', async () => {
	await openProjects()
	goOffline()
	await fireEvent.press(screen.getAllByLabelText('Delete')[0])
	await waitFor(() => expect(screen.getAllByText(/page$/)).toHaveLength(1))
	trashUnreachable()
	await screen.unmount()
	await renderApp()
	await fireEvent.press(await screen.findByLabelText('Settings'))
	expect(await screen.findByText('1 change waiting')).toBeTruthy()

	await fireEvent.press(screen.getByText('Log out'))
	client.rpc = onlineRpc
	await fireEvent.press(await screen.findByText('Sign in'))
	await fireEvent.changeText(await screen.findByPlaceholderText('Email'), 'me@test.local')
	await fireEvent.changeText(screen.getByPlaceholderText('Password'), 'secret')
	await fireEvent.press(screen.getAllByText('Sign in').at(-1))
	await fireEvent.press(await screen.findByLabelText('Settings'))

	expect(await screen.findByText('Offline bookmarks')).toBeTruthy()
	expect(screen.queryByText('1 change waiting')).toBeNull()
	expect(sent).toEqual([])
})
