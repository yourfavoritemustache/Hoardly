import { Alert, DeviceEventEmitter, Linking } from 'react-native'
import { State } from 'react-native-gesture-handler'
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils'
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native'
import { account, bookmarkRow, client, data } from '../../test/supabase'
import { renderApp } from '../../test/render'

jest.mock('data/modules/supabase', () => require('../../test/supabase').client)

// The page itself is native: a stand-in that shows its address and keeps the props the card gives it
const mockPage = { goBack: jest.fn(), reload: jest.fn(), injectJavaScript: jest.fn() }
jest.mock('react-native-webview', () => {
	const { useImperativeHandle } = require('react')
	const { Text } = require('react-native')
	return {
		WebView: ({ ref, ...props }) => {
			useImperativeHandle(ref, () => mockPage)
			return (
				<Text testID='page' {...props}>
					{props.source.uri}
				</Text>
			)
		},
	}
})
// Jest runs as iOS, whose BackHandler does nothing
jest.mock('react-native/Libraries/Utilities/BackHandler', () =>
	jest.requireActual('react-native/Libraries/Utilities/BackHandler.android'),
)

const first = 'https://example.com/11'
const second = 'https://example.com/12'
const original = { ...data }
const online = client.rpc
let rows, listed, removed, restored, accessed
beforeEach(async () => {
	account.level = 'aal1'
	account.factors = []
	rows = [
		bookmarkRow({ id: 11, title: 'First page', collection_id: 1, url: 'https://example.com/11' }),
		bookmarkRow({ id: 12, title: 'Second page', collection_id: 2, url: 'https://example.com/12' }),
	]
	listed = []
	removed = []
	restored = []
	accessed = []
	data.list_bookmarks = (args) => {
		if (args.sort != 'random') return [{ count: 7 }]
		listed.push(args)
		return rows.map((row) => ({ ...row, count: rows.length }))
	}
	data.get_bookmark = ({ id }) => rows.filter((row) => row.id == id)
	// The bulk edit, which leaves a Bookmark already in Trash there; delete_bookmarks would delete it forever
	data.update_bookmarks = ({ selection: { ids }, patch }) => (patch.trash && removed.push(...ids), ids.length)
	data.restore_bookmarks = ({ selection: { ids } }) => (restored.push(...ids), [])
	data.update_bookmark = ({ id }) => rows.filter((row) => row.id == id)
	data.delete_bookmarks = () => {
		throw new Error('deletes forever what is in Trash')
	}
	data.record_access = ({ id }) => (accessed.push(id), null)
	await renderApp()
	await fireEvent.press(await screen.findByLabelText('Review'))
	await screen.findByLabelText('Start')
})
afterEach(() => {
	for (const fn in data) if (!(fn in original)) delete data[fn]
	Object.assign(data, original)
	jest.restoreAllMocks()
	jest.clearAllMocks()
	client.rpc = online
})

const start = () => fireEvent.press(screen.getByLabelText('Start'))
// The finger moves the top card by `x` and lets go; over a page from its top (0) or bottom (1) edge
const swipe = (x, end = State.END, part = 0) =>
	act(() =>
		fireGestureHandler(getByGestureTestId(`review-card-${part}`), [
			{ state: State.BEGAN, translationX: 0, velocityX: 0 },
			{ state: State.ACTIVE, translationX: x / 2, velocityX: 0 },
			{ translationX: x, velocityX: 0 },
			{ state: end, translationX: x, velocityX: 0 },
		]),
	)

it('reviews the never accessed Bookmarks of every Collection by default', async () => {
	await start()

	expect(await screen.findByText(first)).toBeTruthy()
	expect(listed).toMatchObject([{ space: 'all', search: 'accessed:never', sort: 'random' }])
	expect(accessed).toEqual([])
})

it('reviews accessed Bookmarks too, when the switch is off', async () => {
	await fireEvent(screen.getByLabelText('Never accessed'), 'valueChange', false)
	await start()

	await waitFor(() => expect(listed).toMatchObject([{ space: 'all', search: '', sort: 'random' }]))
})

it('reviews one Collection and its nested ones, when chosen', async () => {
	await fireEvent.press(screen.getByText('Select collection'))
	await fireEvent.press(await screen.findByText('Drafts'))
	await screen.findByText(/Drafts/)
	await start()

	await waitFor(() => expect(listed).toMatchObject([{ space: '2+', search: 'accessed:never' }]))
})

it('reviews Unsorted when chosen', async () => {
	await fireEvent.press(screen.getAllByText('Unsorted').at(-1))
	await start()

	await waitFor(() => expect(listed).toMatchObject([{ space: 'unsorted', search: 'accessed:never', sort: 'random' }]))
})

it('sends a Bookmark swiped left to Trash and shows the next', async () => {
	await start()
	await screen.findByText(first)
	await swipe(-600)

	expect(await screen.findByText(second)).toBeTruthy()
	expect(screen.queryByText(first)).toBeNull()
	await waitFor(() => expect(removed).toEqual([11]))
})

it('keeps a Bookmark swiped right and shows the next', async () => {
	await start()
	await screen.findByText(first)
	await swipe(600)
	expect(await screen.findByText(second)).toBeTruthy()
	await swipe(600)

	expect(await screen.findByText('Review again')).toBeTruthy()
	expect(removed).toEqual([])
})

it('leaves the card in place after a short swipe', async () => {
	await start()
	await screen.findByText(first)
	await swipe(-30)

	expect(screen.getByText(first)).toBeTruthy()
	expect(removed).toEqual([])
})

it('leaves the card in place when the system takes the touch away', async () => {
	await start()
	await screen.findByText(first)
	await swipe(-600, State.CANCELLED)

	expect(screen.getByText(first)).toBeTruthy()
	expect(removed).toEqual([])
})

it('deletes and keeps from the buttons too', async () => {
	await start()
	await screen.findByText(first)
	await fireEvent.press(screen.getByLabelText('Delete'))
	await screen.findByText(second)
	await fireEvent.press(screen.getByLabelText('Keep'))

	expect(await screen.findByText('Review again')).toBeTruthy()
	await waitFor(() => expect(removed).toEqual([11]))
})

it('brings back a Bookmark that could not be deleted', async () => {
	jest.spyOn(Alert, 'alert').mockImplementation(() => {})
	data.update_bookmarks = () => {
		throw new Error('boom')
	}
	await start()
	await screen.findByText(first)
	await swipe(-600)

	await waitFor(() => expect(Alert.alert).toHaveBeenCalled())
	expect(await screen.findByText(first)).toBeTruthy()
})

// Enabled once the server has the last deletion or its undo
const undo = async () => {
	await waitFor(() => expect(screen.getByLabelText('Undo delete')).toBeEnabled())
	await fireEvent.press(screen.getByLabelText('Undo delete'))
}

it('undoes deletions, the last one first, even after the last card', async () => {
	await start()
	await screen.findByText(first)
	expect(screen.getByLabelText('Undo delete')).toBeDisabled()
	await swipe(-600)
	await screen.findByText(second)
	await swipe(-600)
	await screen.findByText('Review again')
	await undo()
	expect(await screen.findByText(second)).toBeTruthy()
	await undo()

	expect(await screen.findByText(first)).toBeTruthy()
	expect(restored).toEqual([12, 11])
	expect(screen.getByLabelText('Undo delete')).toBeDisabled()
})

it('undoes the last deletion past Bookmarks kept since', async () => {
	await start()
	await screen.findByText(first)
	await swipe(-600)
	await screen.findByText(second)
	await swipe(600)
	await screen.findByText('Review again')
	await undo()

	expect(await screen.findByText(first)).toBeTruthy()
	expect(restored).toEqual([11])
})

it('can undo again when the undo fails', async () => {
	jest.spyOn(Alert, 'alert').mockImplementation(() => {})
	const restore = data.restore_bookmarks
	data.restore_bookmarks = () => {
		throw new Error('boom')
	}
	await start()
	await screen.findByText(first)
	await swipe(-600)
	await undo()
	await waitFor(() => expect(Alert.alert).toHaveBeenCalled())
	expect(screen.queryByText(first)).toBeNull()
	data.restore_bookmarks = restore
	await undo()

	expect(await screen.findByText(first)).toBeTruthy()
})

it('starts over with a new order after the last Bookmark', async () => {
	rows = [rows[0]]
	await start()
	await screen.findByText(first)
	await swipe(600)
	await fireEvent.press(await screen.findByText('Review again'))

	expect(await screen.findByText(first)).toBeTruthy()
	expect(listed).toHaveLength(2)
})

const openMenu = async () => {
	await start()
	await screen.findByText(first)
	await fireEvent.press(screen.getByLabelText('Open'))
}

it('opens the Bookmark shown in the default app from the menu, an access', async () => {
	jest.spyOn(Linking, 'openURL').mockResolvedValue(true)
	await openMenu()
	expect(accessed).toEqual([])
	await fireEvent.press(screen.getByLabelText('Open in browser'))

	await waitFor(() => expect(Linking.openURL).toHaveBeenCalledWith(first))
	await waitFor(() => expect(accessed).toEqual([11]))
	expect(screen.queryByLabelText('Open in browser')).toBeNull()
})

it('opens the edit view from the menu', async () => {
	await openMenu()
	await fireEvent.press(screen.getByLabelText('Edit'))

	expect(await screen.findByDisplayValue('First page')).toBeTruthy()
})

it('switches the reader view from the menu', async () => {
	await openMenu()
	expect(screen.getByLabelText('Reader view').props.accessibilityState).toMatchObject({ selected: false })
	await fireEvent.press(screen.getByLabelText('Reader view'))
	expect(mockPage.injectJavaScript).toHaveBeenCalledTimes(1)
	await fireEvent.press(screen.getByLabelText('Open'))

	expect(screen.getByLabelText('Reader view').props.accessibilityState).toMatchObject({ selected: true })
})

it('closes the menu by the button, a tap outside, the back gesture and the next card', async () => {
	const closed = () => expect(screen.queryByLabelText('Edit')).toBeNull()
	const open = () => fireEvent.press(screen.getByLabelText('Open'))
	await openMenu()
	await open()
	closed()
	await open()
	await fireEvent.press(screen.getByLabelText('Close'))
	closed()
	await open()
	await act(() => DeviceEventEmitter.emit('hardwareBackPress'))
	closed()
	expect(screen.getByText(first)).toBeTruthy()
	await open()
	await fireEvent.press(screen.getByLabelText('Keep'))
	await screen.findByText(second)
	closed()
})

it('has no reader view in the menu of a file', async () => {
	rows = [bookmarkRow({ id: 14, title: 'report.pdf', url: null, type: 'document', file_path: 'u1/report' })]
	await start()
	await screen.findByText('report.pdf')
	await fireEvent.press(screen.getByLabelText('Open'))

	expect(screen.getByLabelText('Edit')).toBeTruthy()
	expect(screen.queryByLabelText('Reader view')).toBeNull()
})

it('says so when there is nothing to review', async () => {
	rows = []
	await start()

	expect(await screen.findByText('No bookmarks')).toBeTruthy()
})

it('needs the server: downloaded Bookmarks are not reviewed', async () => {
	client.rpc = async () => ({ data: null, error: { message: 'Network request failed', code: '' }, status: 0 })
	await start()

	expect(await screen.findByText('Error, please try again!')).toBeTruthy()
})

it('offers to try again when the server gives no answer', async () => {
	client.rpc = async () => ({ data: null, error: { message: 'boom', code: '' }, status: 500 })
	await start()
	const retry = await screen.findByText('Try again')
	client.rpc = online
	await act(() => fireEvent.press(retry))

	expect(await screen.findByText(first)).toBeTruthy()
})

it('shows the page alone, loaded for the top card only', async () => {
	await start()
	await screen.findByText(first)

	expect(screen.queryByText(second)).toBeNull()
	expect(screen.queryByText('First page')).toBeNull()
	// Else the WebView would claim every touch and the card could not be swiped
	expect(screen.getByTestId('page').props.nestedScrollEnabled).toBe(false)
})

it('shows the details of a Bookmark whose page fails to load', async () => {
	await start()
	await fireEvent(await screen.findByTestId('page'), 'error', { nativeEvent: { url: first, description: 'boom' } })

	expect(await screen.findByText('First page')).toBeTruthy()
	expect(screen.queryByTestId('page')).toBeNull()
})

it('shows the details of a file', async () => {
	rows = [bookmarkRow({ id: 14, title: 'report.pdf', url: null, type: 'document', file_path: 'u1/report' })]
	await start()

	expect(await screen.findByText('report.pdf')).toBeTruthy()
	expect(screen.queryByTestId('page')).toBeNull()
})

it('goes back within the page by gesture, and leaves from the header', async () => {
	await start()
	const page = await screen.findByTestId('page')
	await fireEvent(page, 'loadProgress', { nativeEvent: { canGoBack: true, progress: 1 } })
	await act(() => DeviceEventEmitter.emit('hardwareBackPress'))
	expect(mockPage.goBack).toHaveBeenCalledTimes(1)
	expect(screen.getByTestId('page')).toBeTruthy()
	await fireEvent(page, 'headerBackButtonClicked')

	expect(await screen.findByLabelText('Start')).toBeTruthy()
	await waitFor(() => expect(screen.queryByTestId('page')).toBeNull())
})

it('moves the card only from its top and bottom edges over a page, to leave carousels alone', async () => {
	await start()
	await screen.findByText(first)

	const parts = [0, 1].map((part) => getByGestureTestId(`review-card-${part}`).config.hitSlop)
	expect(parts).toEqual([
		{ top: 0, height: 95 },
		{ bottom: 0, height: 95 },
	])
	await swipe(-600, State.END, 1)
	expect(await screen.findByText(second)).toBeTruthy()
	await waitFor(() => expect(removed).toEqual([11]))
})

it('moves the card from anywhere over the details', async () => {
	await start()
	await fireEvent(await screen.findByTestId('page'), 'error', { nativeEvent: { url: first, description: 'boom' } })
	await screen.findByText('First page')

	expect(getByGestureTestId('review-card-0').config.hitSlop).toBeUndefined()
	await swipe(600)
	expect(await screen.findByText(second)).toBeTruthy()
})
