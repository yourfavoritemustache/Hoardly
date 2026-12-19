import { act, fireEvent, screen } from '@testing-library/react-native'
import { account, data, bookmarkRow } from '../../../test/supabase'
import { renderApp } from '../../../test/render'

jest.mock('data/modules/supabase', () => require('../../../test/supabase').client)

// Its own file: fake timers from the start, as switching them on after the app has started breaks the next tests' app
it('shows the page details of a Bookmark saved from the share sheet once the server has them', async () => {
	account.level = 'aal1'
	// The share sheet runs apart from the app: only the list knows the Bookmark is waiting
	const waiting = bookmarkRow({ title: 'example.com/a', collection_id: 1, needs_details: true })
	data.list_bookmarks = [{ ...waiting, count: 1 }]
	data.get_bookmark = [{ ...waiting, title: 'Fetched title', needs_details: false }]
	jest.useFakeTimers()
	await renderApp()

	fireEvent.press(await screen.findByText('Projects'))
	await screen.findByText('example.com/a')
	await act(() => jest.advanceTimersByTimeAsync(10000))

	expect(await screen.findByText('Fetched title')).toBeTruthy()
})
