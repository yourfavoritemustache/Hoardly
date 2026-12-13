import { Clipboard } from 'react-native'
import { launchImageLibrary } from 'react-native-image-picker'
import { pick } from '@react-native-documents/picker'
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import NavigationContainer from 'co/navigation/container'
import Stack from 'co/navigation/stack'
import Create from 'screens/create'
import { Bootstrap } from '../../../index'
import { account, data, uploads } from '../../../test/supabase'
import { Add, Edit } from '..'

jest.mock('data/modules/supabase', () => require('../../../test/supabase').client)

const row = (fields) => ({
	id: 7,
	title: 'Example',
	description: '',
	url: 'https://example.com/a',
	domain: 'example.com',
	cover_url: null,
	favicon_url: null,
	images: [],
	note: '',
	favorite: false,
	type: 'link',
	position: null,
	created_at: '2026-12-08T10:00:00+00:00',
	updated_at: '2026-12-08T10:00:00+00:00',
	collection_id: null,
	deleted_at: null,
	remind_at: null,
	needs_details: false,
	tags: [],
	issues: [],
	...fields,
})

let saved
beforeEach(() => {
	account.level = 'aal1'
	account.factors = []
	saved = []
	data.save_bookmarks = ({ items }) => {
		saved.push(...items)
		// The edit screen then reads the new Bookmark
		data.get_bookmark = items.map((item) =>
			row({ id: 9, title: item.file_name || 'New page', url: item.url ?? null, file_name: item.file_name }),
		)
		return data.get_bookmark
	}
	data.get_bookmark = [row()]
	jest.spyOn(Clipboard, 'getString').mockResolvedValue('')
})

// The fake's answers before any test adds its own
const original = { ...data }
const fetch = global.fetch
afterEach(() => {
	for (const fn in data) if (!(fn in original)) delete data[fn]
	Object.assign(data, original)
	uploads.length = 0
	global.fetch = fetch
	jest.restoreAllMocks()
})

const renderAdd = async () => {
	const Root = Bootstrap(() => (
		<NavigationContainer>
			<Stack.Navigator>
				<Stack.Screen name='bookmark/add' component={Add} initialParams={{ collectionId: -1 }} />
				<Stack.Screen name='create' component={Create} options={Create.options} />
				<Stack.Screen name='bookmark/edit' component={Edit} />
			</Stack.Navigator>
		</NavigationContainer>
	))
	await render(<Root />)
}

it('saves a typed link, then opens its edit screen', async () => {
	await renderAdd()

	await fireEvent.changeText(await screen.findByPlaceholderText('Enter URL'), 'example.com/new')
	await fireEvent.press(screen.getByText('Add Bookmark'))

	expect(await screen.findByDisplayValue('New page')).toBeTruthy()
	expect(saved).toMatchObject([{ url: 'http://example.com/new' }])
})

it("offers the clipboard's link, saved in one tap", async () => {
	Clipboard.getString.mockResolvedValue('https://example.com/copied')
	await renderAdd()

	expect(await screen.findByDisplayValue('https://example.com/copied')).toBeTruthy()
	await fireEvent.press(screen.getByText('Add Bookmark'))

	expect(await screen.findByDisplayValue('New page')).toBeTruthy()
	expect(saved).toMatchObject([{ url: 'https://example.com/copied' }])
})

it('opens the existing Bookmark for a link already saved, saving no Duplicate', async () => {
	data.find_bookmarks = [7]
	await renderAdd()

	await fireEvent.changeText(await screen.findByPlaceholderText('Enter URL'), 'https://example.com/a')
	await fireEvent.press(screen.getByText('Add Bookmark'))

	expect(await screen.findByDisplayValue('Example')).toBeTruthy()
	expect(saved).toEqual([])
})

it('uploads a photo as a file Bookmark, then opens its edit screen', async () => {
	global.fetch = jest.fn(async () => ({ arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer }))
	launchImageLibrary.mockImplementation((options, done) =>
		done({ assets: [{ uri: 'content://media/1', fileName: 'cat.png', type: 'image/png' }] }),
	)
	await renderAdd()

	await fireEvent.press(await screen.findByText('Add images'))

	expect(await screen.findByDisplayValue('cat.png')).toBeTruthy()
	expect(global.fetch).toHaveBeenCalledWith('content://media/1')
	expect(uploads).toMatchObject([
		['files', expect.stringMatching(/^u1\//), expect.any(ArrayBuffer), { contentType: 'image/png' }],
	])
	expect(saved).toMatchObject([{ type: 'file', file_name: 'cat.png', file_size: 3 }])
})

it('uploads a PDF as a file Bookmark', async () => {
	global.fetch = jest.fn(async () => ({ arrayBuffer: async () => new Uint8Array([1]).buffer }))
	pick.mockResolvedValue([{ uri: 'content://docs/2', name: 'Report.pdf', type: 'application/pdf' }])
	await renderAdd()

	await fireEvent.press(await screen.findByText('Add file'))

	expect(await screen.findByDisplayValue('Report.pdf')).toBeTruthy()
	await waitFor(() => expect(saved).toMatchObject([{ type: 'file', file_name: 'Report.pdf' }]))
	expect(uploads[0][3]).toEqual({ contentType: 'application/pdf' })
})
