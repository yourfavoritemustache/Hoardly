import { Linking } from 'react-native'
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native'
import { store } from 'data'
import { oneRemove } from 'data/actions/bookmarks'
import { account, bookmarkRow, client, data } from '../../test/supabase'
import { renderApp } from '../../test/render'

jest.mock('data/modules/supabase', () => require('../../test/supabase').client)
// The page itself is native: a stand-in that keeps the props the screen gives it
jest.mock('react-native-webview', () => {
	const { View } = require('react-native')
	return { WebView: (props) => <View testID='page' {...props} /> }
})

const original = { ...data }
let rows, listed, accessed
beforeEach(async () => {
	account.level = 'aal1'
	account.factors = []
	rows = [
		bookmarkRow({ id: 11, title: 'First page', collection_id: 1, url: 'https://example.com/11' }),
		bookmarkRow({ id: 12, title: 'Second page', collection_id: 2, url: 'https://example.com/12' }),
	]
	listed = []
	accessed = []
	data.list_bookmarks = (args) => {
		if (args.sort != 'random') return [{ count: 7 }]
		listed.push(args)
		return rows.map((row) => ({ ...row, count: rows.length }))
	}
	data.get_bookmark = ({ id }) => rows.filter((row) => row.id == id)
	data.record_access = ({ id }) => (accessed.push(id), null)
	await renderApp()
	await fireEvent.press(await screen.findByLabelText('Shuffle'))
	await screen.findByText('Never accessed')
})
afterEach(() => {
	for (const fn in data) if (!(fn in original)) delete data[fn]
	Object.assign(data, original)
	jest.restoreAllMocks()
})

const start = () => fireEvent.press(screen.getByLabelText('Start'))
const page = () => screen.getByTestId('page').props.source.uri
const height = 1000
const list = () => screen.container.queryAll((i) => i.type == 'RCTScrollView').at(-1)
// What the native list reports as it moves to a page
const scrolled = async (index, event = 'scroll') =>
	fireEvent(list(), event, {
		nativeEvent: {
			contentOffset: { x: 0, y: index * height },
			contentSize: { width: 400, height: (rows.length + 1) * height },
			layoutMeasurement: { width: 400, height },
		},
	})
const layout = async () => {
	await fireEvent(list(), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 400, height } } })
	await fireEvent(list(), 'contentSizeChange', 400, (rows.length + 1) * height)
}
// A swipe past the end or the start of the page, as the script inside it reports; the list then moves to `index`
const swipe = async (direction, index) => {
	await fireEvent(screen.getByTestId('page'), 'message', { nativeEvent: { data: `{"swipe":"${direction}"}` } })
	await scrolled(index)
}

it('shuffles the never accessed Bookmarks of every Collection by default', async () => {
	await start()

	await waitFor(() => expect(page()).toBe('https://example.com/11'))
	expect(listed).toMatchObject([{ space: 'all', search: 'accessed:never', sort: 'random' }])
})

it('shuffles accessed Bookmarks too, from one Collection and its nested ones, when chosen', async () => {
	await fireEvent(screen.getByLabelText('Never accessed'), 'valueChange', false)
	await fireEvent.press(screen.getByText('Select collection'))
	await fireEvent.press(await screen.findByText('Drafts'))
	expect(await screen.findByText(/Drafts/)).toBeTruthy()
	await start()

	await waitFor(() => expect(listed).toMatchObject([{ space: '2+', search: '', sort: 'random' }]))
})

it('shuffles Unsorted when chosen', async () => {
	await fireEvent.press(screen.getAllByText('Unsorted').at(-1))
	await start()

	await waitFor(() => expect(listed).toMatchObject([{ space: 'unsorted', search: 'accessed:never', sort: 'random' }]))
})

it('goes through the pages by swipe, an access each, once', async () => {
	await start()
	await waitFor(() => expect(page()).toBe('https://example.com/11'))
	await layout()
	await swipe('next', 1)
	await waitFor(() => expect(page()).toBe('https://example.com/12'))
	await swipe('prev', 0)
	await waitFor(() => expect(page()).toBe('https://example.com/11'))

	expect(accessed).toEqual([11, 12])
})

it('opens the page the list was dragged to, and only that one', async () => {
	await start()
	await waitFor(() => expect(page()).toBe('https://example.com/11'))
	await layout()
	await scrolled(1)
	await scrolled(1, 'momentumScrollEnd')

	await waitFor(() => expect(page()).toBe('https://example.com/12'))
})

it('leaves out a Bookmark removed from its edit view', async () => {
	data.trash_bookmarks = () => 1
	await start()
	await waitFor(() => expect(page()).toBe('https://example.com/11'))
	await act(() => store.dispatch(oneRemove(11)))

	await waitFor(() => expect(page()).toBe('https://example.com/12'))
})

it('offers a new shuffle after the last Bookmark', async () => {
	await start()
	await waitFor(() => expect(page()).toBe('https://example.com/11'))
	await layout()
	await swipe('next', 1)
	await waitFor(() => expect(page()).toBe('https://example.com/12'))
	await swipe('next', 2)
	rows = [rows[0]]
	await fireEvent.press(await screen.findByText('Shuffle again'))

	await waitFor(() => expect(page()).toBe('https://example.com/11'))
	expect(listed).toHaveLength(2)
	await waitFor(() => expect(accessed).toEqual([11, 12, 11]))
})

it('opens the edit view of the Bookmark shown', async () => {
	await start()
	await waitFor(() => expect(page()).toBe('https://example.com/11'))
	await fireEvent.press(screen.getAllByLabelText('Edit')[0])

	expect(await screen.findByDisplayValue('First page')).toBeTruthy()
})

it('shows a file as a card, opened outside the app', async () => {
	rows = [bookmarkRow({ id: 14, title: 'report.pdf', url: null, type: 'document', file_path: 'u1/report' })]
	jest.spyOn(Linking, 'openURL').mockResolvedValue(true)
	await start()

	expect((await screen.findAllByText('report.pdf')).length).toBeGreaterThan(0)
	expect(screen.queryByTestId('page')).toBeNull()
	await fireEvent.press(screen.getByLabelText('Open in browser'))
	await waitFor(() => expect(Linking.openURL).toHaveBeenCalledWith('https://files.test/signed'))
})

it('says so when nothing matches', async () => {
	rows = []
	await start()

	expect(await screen.findByText('No bookmarks')).toBeTruthy()
})

it('leaves from the back arrow, even when the page has a history of its own', async () => {
	await start()
	await waitFor(() => expect(page()).toBe('https://example.com/11'))
	await fireEvent(screen.getByTestId('page'), 'loadProgress', { nativeEvent: { canGoBack: true, progress: 1 } })
	await fireEvent.press(screen.getAllByLabelText('Back').at(-1))

	expect(await screen.findByLabelText('Start')).toBeTruthy()
	expect(screen.queryByTestId('page')).toBeNull()
})

it('needs the server: downloaded Bookmarks are not shuffled', async () => {
	const online = client.rpc
	client.rpc = async () => ({ data: null, error: { message: 'Network request failed', code: '' }, status: 0 })
	await fireEvent(screen.getByLabelText('Never accessed'), 'valueChange', false)
	await start()

	expect(await screen.findByText('Error, please try again!')).toBeTruthy()
	client.rpc = online
})

it('offers to try again when the server gives no answer', async () => {
	const online = client.rpc
	client.rpc = async () => ({ data: null, error: { message: 'boom', code: '' }, status: 500 })
	await start()
	const retry = await screen.findByText('Try again')
	client.rpc = online
	await act(() => fireEvent.press(retry))

	await waitFor(() => expect(page()).toBe('https://example.com/11'))
})
