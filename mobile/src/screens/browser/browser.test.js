import { Linking } from 'react-native'
import { InAppBrowser } from 'react-native-inappbrowser-reborn'
import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { store } from 'data'
import { setBrowser } from 'local/actions/app'
import { account, client, data } from '../../test/supabase'
import { renderApp } from '../../test/render'
import readerScript from './internal/reader'

jest.mock('data/modules/supabase', () => require('../../test/supabase').client)

const row = (id, title, type, url = `https://example.com/${id}`) => ({
	id,
	title,
	description: '',
	url,
	domain: 'example.com',
	cover_url: null,
	favicon_url: null,
	images: [],
	note: '',
	favorite: false,
	type,
	position: null,
	created_at: '2026-12-08T10:00:00+00:00',
	updated_at: '2026-12-08T11:00:00+00:00',
	collection_id: 1,
	deleted_at: null,
	remind_at: null,
	needs_details: false,
	tags: [],
	issues: [],
	file_path: url ? null : 'u1/report',
	file_name: url ? null : 'report.pdf',
})

const original = { ...data }
beforeEach(async () => {
	account.level = 'aal1'
	account.factors = []
	const rows = [row(11, 'An article', 'article'), row(12, 'A page', 'link'), row(13, 'report.pdf', 'file', null)]
	data.list_bookmarks = () => rows.map((b) => ({ ...b, count: rows.length }))
	data.get_bookmark = ({ id }) => rows.filter((b) => b.id == id)
	client.storage = {
		from: () => ({ createSignedUrl: async () => ({ data: { signedUrl: 'https://files.test/signed' } }) }),
	}
	jest.spyOn(Linking, 'openURL').mockResolvedValue(true)
	await renderApp()
	await fireEvent.press(await screen.findByText('Projects'))
})
afterEach(() => {
	for (const fn in data) if (!(fn in original)) delete data[fn]
	Object.assign(data, original)
	delete client.storage
	jest.restoreAllMocks()
	InAppBrowser.open.mockClear()
})

it('opens a Bookmark in the in-app browser, an article in reader view', async () => {
	await fireEvent.press(await screen.findByText('An article'))

	const reader = await screen.findByLabelText('Reader view')
	expect(reader.props.accessibilityState).toMatchObject({ selected: true })

	await fireEvent.press(reader)
	expect(screen.getByLabelText('Reader view').props.accessibilityState).toMatchObject({ selected: false })
})

it('builds a reader script the page can run, in light and dark', () => {
	// Runs in the WebView's page, which Jest has none of: this checks it parses
	for (const dark of [false, true]) expect(() => new Function(readerScript(dark))).not.toThrow()
})

it('opens a page that is not an article without reader view', async () => {
	await fireEvent.press(await screen.findByText('A page'))

	expect((await screen.findByLabelText('Reader view')).props.accessibilityState).toMatchObject({ selected: false })
})

it('opens a Bookmark in a Chrome custom tab when chosen in Settings', async () => {
	store.dispatch(setBrowser('chrome'))

	await fireEvent.press(await screen.findByText('A page'))

	await waitFor(() => expect(InAppBrowser.open).toHaveBeenCalledWith('https://example.com/12', expect.anything()))
	expect(screen.queryByLabelText('Reader view')).toBeNull()
})

it('opens a Bookmark in the system browser when chosen in Settings', async () => {
	store.dispatch(setBrowser('system'))

	await fireEvent.press(await screen.findByText('A page'))

	await waitFor(() => expect(Linking.openURL).toHaveBeenCalledWith('https://example.com/12'))
})

it('opens an uploaded file through a link the session makes', async () => {
	await fireEvent.press(await screen.findByText('report.pdf'))

	await waitFor(() => expect(Linking.openURL).toHaveBeenCalledWith('https://files.test/signed'))
})
