import { Alert } from 'react-native'
import { pick } from '@react-native-documents/picker'
import { act, screen, fireEvent, waitFor } from '@testing-library/react-native'
import { account, data } from '../../test/supabase'
import { renderApp } from '../../test/render'

jest.mock('data/modules/supabase', () => require('../../test/supabase').client)

const openSettings = async () => fireEvent.press(await screen.findByLabelText('Settings'))

beforeEach(async () => {
	account.level = 'aal1'
	account.factors = []
	await renderApp()
	await openSettings()
})

// The fake's answers before any test adds its own
const original = { ...data }
const fetch = global.fetch
afterEach(() => {
	for (const fn in data) if (!(fn in original)) delete data[fn]
	Object.assign(data, original)
	global.fetch = fetch
	jest.restoreAllMocks()
})

it('lists only the entries Hoardly has', async () => {
	expect(await screen.findByText('Log out')).toBeTruthy()
	for (const gone of ['Help', 'Support', 'Backups', 'Used space', 'Blog']) expect(screen.queryByText(gone)).toBeNull()
})

it('shows the signed-in account', async () => {
	expect(await screen.findByText('me@test.local')).toBeTruthy()
})

it('turns Reminder emails off, on by default, saying when only email reaches the owner', async () => {
	const patches = []
	data.update_settings = ({ patch }) => (patches.push(patch), [{ ...original.get_settings[0], ...patch }])
	const toggle = await screen.findByLabelText('Email me Reminders')
	expect(toggle.props.value).toBe(true)
	expect(screen.getByText(/only reaches you by email/)).toBeTruthy()

	await fireEvent(toggle, 'valueChange', false)

	await waitFor(() => expect(patches).toEqual([{ reminder_email: false }]))
	expect(screen.getByLabelText('Email me Reminders').props.value).toBe(false)
})

it.each([
	['Open in browser', 'Chrome'],
	['Theme', 'Midnight'],
	['Language', 'Deutsch'],
	['Share extension', 'Save automatically'],
	['Import bookmarks', 'Upload bookmarks file'],
])('%s opens its screen', async (entry, content) => {
	await fireEvent.press(await screen.findByText(entry))
	expect(await screen.findByText(content)).toBeTruthy()
})

it('keeps the browser, theme and language after the app restarts', async () => {
	jest.spyOn(Alert, 'alert').mockImplementation(() => {})
	for (const [entry, choice] of [
		['Open in browser', 'Chrome'],
		['Theme', 'Midnight'],
		['Language', 'Italiano'],
	]) {
		await fireEvent.press(await screen.findByText(entry))
		await fireEvent.press(await screen.findByText(choice))
		// redux-persist writes to the phone a moment after a change
		await act(() => new Promise((resolve) => setTimeout(resolve, 500)))
		await screen.unmount()
		await renderApp()
		await openSettings()
	}

	for (const choice of ['Chrome', 'Midnight', 'Italiano']) expect(await screen.findByText(choice)).toBeTruthy()
})

it('imports a bookmarks HTML file, skipping Duplicates', async () => {
	const html =
		'<DL><p><DT><H3>Reading</H3><DL><p>' +
		'<DT><A HREF="https://a.test/">A</A><DT><A HREF="https://b.test/">B</A></DL></DL>'
	global.fetch = jest.fn(async () => ({ text: async () => html }))
	pick.mockResolvedValue([{ uri: 'content://docs/1', name: 'bookmarks.html', type: 'text/html' }])
	data.find_urls = ['https://a.test/']
	const saved = { collections: [], bookmarks: [] }
	data.save_collection = ({ item }) => {
		saved.collections.push(item)
		return [{ ...original.list_collections[0], id: 5, name: item.name }]
	}
	data.save_bookmarks = (args) => {
		saved.bookmarks.push(args)
		return []
	}

	await fireEvent.press(await screen.findByText('Import bookmarks'))
	await fireEvent.press(await screen.findByText('Upload bookmarks file'))

	expect(global.fetch).toHaveBeenCalledWith('content://docs/1')
	expect(await screen.findByText(/1 duplicates are skipped: 1 will be imported/)).toBeTruthy()
	await fireEvent.press(screen.getByText('Start import'))

	expect(await screen.findByText('Import completed!')).toBeTruthy()
	expect(saved.collections).toMatchObject([{ name: 'Reading' }])
	// The server skips the Duplicate: import_mode
	expect(saved.bookmarks).toMatchObject([
		{ import_mode: true, items: [{ url: 'https://a.test/', collection_id: 5 }, { url: 'https://b.test/' }] },
	])
})
