import { Alert, AppState, NativeModules } from 'react-native'
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native'
import { account, bookmarkRow, client, data } from '../../test/supabase'
import { renderApp } from '../../test/render'

jest.mock('data/modules/supabase', () => require('../../test/supabase').client)

// A stateful backend: list_bookmarks answers each space from `bookmarks`
let bookmarks
const original = { ...data }
const onlineRpc = client.rpc
beforeEach(async () => {
	account.level = 'aal1'
	account.factors = []
	// Two in Projects, one in its nested Drafts, one in Unsorted
	bookmarks = [
		bookmarkRow({ id: 11, title: 'First page', collection_id: 1, url: 'https://example.com/11' }),
		bookmarkRow({ id: 12, title: 'Second page', collection_id: 1, url: 'https://example.com/12' }),
		bookmarkRow({ id: 13, title: 'Draft page', collection_id: 2, url: 'https://example.com/13' }),
		bookmarkRow({ id: 14, title: 'Loose page', collection_id: null, url: 'https://example.com/14' }),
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
const goOffline = () => {
	client.rpc = async () => ({
		data: null,
		error: { message: 'TypeError: Network request failed', code: '' },
		status: 0,
	})
}

// Pull to refresh on the open list
const refresh = () => fireEvent(screen.getAllByText(/page$/)[0], 'refresh')

it('downloads the selected Bookmarks, and shows them offline', async () => {
	await fireEvent.press(await screen.findByText('Projects'))
	await screen.findByText('Second page')
	await fireEvent.press(screen.getAllByLabelText('Select')[0])
	await screen.findByText('1 selected')

	await fireEvent.press(screen.getByText('Offline'))
	await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith('1 bookmark downloaded for offline use'))

	goOffline()
	await refresh()

	expect(await screen.findByText('Offline: downloaded bookmarks only')).toBeTruthy()
	expect(screen.getByText('First page')).toBeTruthy()
	expect(screen.queryByText('Second page')).toBeNull()
})

it("downloads a Collection's Bookmarks, nested Collections included, from its swipe button", async () => {
	await fireEvent.press(await screen.findByLabelText('Download for offline use Projects'))
	await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith('3 bookmarks downloaded for offline use'))

	goOffline()
	await fireEvent.press(screen.getByText('Drafts'))

	expect(await screen.findByText('Draft page')).toBeTruthy()
	expect(screen.getByText('Offline: downloaded bookmarks only')).toBeTruthy()
})

it("downloads the Bookmarks of a Group's Collections from its swipe button", async () => {
	await fireEvent.press(await screen.findByLabelText('Download for offline use Work'))
	await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith('3 bookmarks downloaded for offline use'))

	goOffline()
	await fireEvent.press(screen.getByText('Projects'))

	expect(await screen.findByText('First page')).toBeTruthy()
	expect(screen.getByText('Second page')).toBeTruthy()
})

// Cover downloads: a small PNG at a.png, a cover over 1 MB at big.png
const fetchCovers = () =>
	jest.spyOn(global, 'fetch').mockImplementation(async (url) => {
		const bytes = url.endsWith('big.png') ? new Uint8Array(1024 * 1024 + 1) : new Uint8Array([137, 80, 78, 71])
		return { ok: true, headers: { get: () => 'image/png' }, arrayBuffer: async () => bytes.buffer }
	})

const coverSources = () =>
	screen.container.queryAll((i) => i.type == 'Image').map((i) => i.props.source?.uri ?? i.props.src)

it('keeps covers up to 1 MB on the phone and shows them offline', async () => {
	fetchCovers()
	bookmarks[0].cover_url = 'https://covers.test/a.png'
	bookmarks[1].cover_url = 'https://covers.test/big.png'
	await fireEvent.press(await screen.findByLabelText('Download for offline use Projects'))
	await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith('3 bookmarks downloaded for offline use'))

	goOffline()
	await fireEvent.press(screen.getByText('Projects'))
	await screen.findByText('Second page')

	await waitFor(() => expect(coverSources()).toEqual(['data:image/png;base64,iVBORw==', 'https://covers.test/big.png']))
})

it("draws Collections' icons, kept on the phone, and an emoji without an image as text", async () => {
	const fetch = jest.spyOn(global, 'fetch').mockImplementation(async (url) => ({
		ok: true,
		// The web host answers a missing file with its page
		headers: { get: () => (url.includes('emoji') ? 'text/html' : 'image/png') },
		arrayBuffer: async () => new Uint8Array([137, 80, 78, 71]).buffer,
	}))
	data.list_collections = original.list_collections.map((c) => ({
		...c,
		icon: c.id == 1 ? 'flat-color-icons:folder' : '🇮🇹',
	}))
	await renderApp()
	const icons = 'https://hoardly-app.pages.dev/icons'
	const flag = `${icons}/emoji/1f1ee-1f1f9.png`
	await waitFor(() => expect(coverSources()).toContain(flag))
	expect(fetch.mock.calls.map(([url]) => url)).toContain(`${icons}/flat-color-icons/folder.png`)

	const image = screen.container.queryAll((i) => i.type == 'Image' && i.props.source?.uri == flag)[0]
	await fireEvent(image, 'error')
	expect(await screen.findByText('🇮🇹')).toBeTruthy()

	// Started again without a network, once the app has saved its state: the icon comes from the phone
	await require('redux-persist').__stopAll()
	goOffline()
	await renderApp()
	await waitFor(() => expect(coverSources()).toContain('data:image/png;base64,iVBORw=='))
})

it("opens a downloaded Bookmark's edit screen offline, with its Note and Tags", async () => {
	bookmarks[0].note = 'Read on the plane'
	bookmarks[0].tags = ['travel']
	bookmarks[0].created_at = '2026-12-09T10:00:00+00:00'
	await fireEvent.press(await screen.findByLabelText('Download for offline use Projects'))
	await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith('3 bookmarks downloaded for offline use'))

	goOffline()
	await fireEvent.press(screen.getByText('Projects'))
	await screen.findByText('First page')
	// The newest first
	await fireEvent.press(screen.getAllByLabelText('Edit')[0])

	expect(await screen.findByDisplayValue('First page')).toBeTruthy()
	expect(screen.getByDisplayValue('Read on the plane')).toBeTruthy()
	expect(screen.getByText('travel')).toBeTruthy()
	expect(Alert.alert).not.toHaveBeenCalledWith('Error', expect.anything())
})

it('searches the downloaded Bookmarks offline by text', async () => {
	bookmarks[1].note = 'pasta recipe'
	await fireEvent.press(await screen.findByLabelText('Download for offline use Work'))
	await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith('3 bookmarks downloaded for offline use'))

	goOffline()
	await fireEvent.press(await screen.findByLabelText('Search'))
	await fireEvent.changeText(await screen.findByPlaceholderText('Search'), 'pasta')
	await fireEvent(await screen.findByDisplayValue('pasta'), 'submitEditing')

	expect(await screen.findByText('Second page')).toBeTruthy()
	expect(screen.queryByText('First page')).toBeNull()
	expect(screen.queryByText('Draft page')).toBeNull()
})

// Downloads Projects (and its nested Drafts) from the swipe button
const downloadProjects = async () => {
	await fireEvent.press(await screen.findByLabelText('Download for offline use Projects'))
	await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith('3 bookmarks downloaded for offline use'))
	Alert.alert.mockClear()
}

it('keeps a downloaded Bookmark up to date with what the server sends online', async () => {
	await downloadProjects()
	bookmarks[0].title = 'Renamed page'
	await fireEvent.press(screen.getByText('Projects'))
	await screen.findByText('Renamed page')

	goOffline()
	await refresh()

	expect(await screen.findByText('Offline: downloaded bookmarks only')).toBeTruthy()
	expect(screen.getByText('Renamed page')).toBeTruthy()
})

it('forgets a downloaded Bookmark sent to Trash', async () => {
	data.delete_bookmarks = ({ selection: { ids } }) => {
		bookmarks.forEach((b) => ids.includes(b.id) && (b.deleted_at = '2026-12-12T00:00:00+00:00'))
		return ids.length
	}
	await downloadProjects()
	await fireEvent.press(screen.getByText('Projects'))
	await screen.findByText('First page')
	await fireEvent.press(screen.getAllByLabelText('Delete')[0])
	await waitFor(() => expect(screen.getAllByText(/page$/)).toHaveLength(1))
	const kept = screen.getByText(/page$/).props.children

	goOffline()
	await refresh()

	expect(await screen.findByText('Offline: downloaded bookmarks only')).toBeTruthy()
	expect(screen.getAllByText(/page$/).map((t) => t.props.children)).toEqual([kept])
})

it('says a download needs the network', async () => {
	goOffline()
	await fireEvent.press(await screen.findByLabelText('Download for offline use Projects'))

	await waitFor(() =>
		expect(Alert.alert).toHaveBeenCalledWith('Download failed', 'No connection. Try again when online.'),
	)
})

it('downloads one Bookmark from its swipe button', async () => {
	await fireEvent.press(await screen.findByText('Projects'))
	await fireEvent.press(await screen.findByLabelText('Download for offline use Second page'))
	await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith('1 bookmark downloaded for offline use'))

	goOffline()
	await refresh()

	expect(await screen.findByText('Second page')).toBeTruthy()
	expect(screen.queryByText('First page')).toBeNull()
	expect(screen.getByText('1 bookmark')).toBeTruthy()
})

it('lists every download under Offline bookmarks on the home screen, only while offline', async () => {
	await downloadProjects()
	expect(screen.queryByText('Offline bookmarks')).toBeNull()

	goOffline()
	await backInForeground()
	await fireEvent.press(await screen.findByText('Offline bookmarks'))

	expect(await screen.findByText('Draft page')).toBeTruthy()
	expect(screen.getByText('First page')).toBeTruthy()
	expect(screen.queryByText('Loose page')).toBeNull()
	expect(screen.getByText('3 bookmarks')).toBeTruthy()
})

// Picks one of an Alert's buttons by its text
const choose = (text) =>
	Alert.alert.mockImplementation((title, message, buttons) => buttons?.find((b) => b.text == text)?.onPress?.())

it('shows in Settings how many Bookmarks are downloaded, and removes them all', async () => {
	await downloadProjects()
	await fireEvent.press(screen.getByLabelText('Settings'))
	expect(await screen.findByText('3 bookmarks')).toBeTruthy()

	choose('Delete')
	await fireEvent.press(screen.getByText('Offline bookmarks'))

	expect(await screen.findByText('0 bookmarks')).toBeTruthy()
})

it('removes the downloads on signing out', async () => {
	await downloadProjects()
	await fireEvent.press(screen.getByLabelText('Settings'))
	await fireEvent.press(await screen.findByText('Log out'))

	await fireEvent.press(await screen.findByText('Sign in'))
	await fireEvent.changeText(await screen.findByPlaceholderText('Email'), 'me@test.local')
	await fireEvent.changeText(screen.getByPlaceholderText('Password'), 'secret')
	await fireEvent.press(screen.getAllByText('Sign in').at(-1))
	await fireEvent.press(await screen.findByLabelText('Settings'))

	expect(await screen.findByText('0 bookmarks')).toBeTruthy()
})

// RN's AppState mock records listeners only: the Reminders sync runs again back in the foreground
const backInForeground = () =>
	act(async () => {
		for (const [event, listener] of AppState.addEventListener.mock.calls.slice(1))
			if (event == 'change') listener('active')
	})

it("keeps the Reminder alarms when the phone can't reach the server", async () => {
	bookmarks[0].remind_at = '2026-12-20T09:00:00+00:00'
	await downloadProjects()
	await backInForeground()
	await waitFor(() => expect([...NativeModules.Reminders.alarms.keys()]).toEqual([11]))

	goOffline()
	await backInForeground()

	// The sync fails at its first request; give it time to (wrongly) cancel alarms
	await new Promise((resolve) => setTimeout(resolve, 50))
	expect([...NativeModules.Reminders.alarms.keys()]).toEqual([11])
})
