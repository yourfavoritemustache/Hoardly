import { Alert } from 'react-native'
import Share from 'react-native-share'
import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { account, data } from '../../../test/supabase'
import { renderApp } from '../../../test/render'

jest.mock('data/modules/supabase', () => require('../../../test/supabase').client)

const row = (id, title, collection_id) => ({
	id,
	title,
	description: '',
	url: `https://example.com/${id}`,
	domain: 'example.com',
	cover_url: null,
	favicon_url: null,
	images: [],
	note: '',
	favorite: false,
	type: 'link',
	position: null,
	created_at: '2026-12-08T10:00:00+00:00',
	updated_at: '2026-12-08T11:00:00+00:00',
	collection_id,
	deleted_at: null,
	remind_at: null,
	needs_details: false,
	tags: [],
	issues: [],
})

// A stateful backend: list_bookmarks answers each space from `bookmarks`, delete_bookmarks sends ids to Trash
let bookmarks, pages
// The fake's answers before any test adds its own
const original = { ...data }
beforeEach(async () => {
	account.level = 'aal1'
	account.factors = []
	// Two in Projects, one in Trash, one in Unsorted
	bookmarks = [
		row(11, 'First page', 1),
		row(12, 'Second page', 1),
		{ ...row(13, 'Old page', 1), deleted_at: '2026-12-11T00:00:00+00:00' },
		row(14, 'Loose page', null),
	]
	pages = []
	data.list_bookmarks = ({ space, page = 0, per_page = 40 }) => {
		pages.push([space, page])
		const rows = bookmarks.filter((b) =>
			space == 'trash'
				? b.deleted_at
				: !b.deleted_at && (space == 'all' || String(b.collection_id ?? 'unsorted') == space),
		)
		return rows.slice(page * per_page, (page + 1) * per_page).map((b) => ({ ...b, count: rows.length }))
	}
	// As the real one: to Trash, and from Trash forever
	data.delete_bookmarks = ({ selection: { ids } }) => {
		const gone = bookmarks.filter((b) => ids.includes(b.id) && b.deleted_at)
		bookmarks = bookmarks.filter((b) => !gone.includes(b))
		bookmarks.forEach((b) => ids.includes(b.id) && (b.deleted_at = '2026-12-12T00:00:00+00:00'))
		return ids.length
	}
	await renderApp()
})
afterEach(() => {
	for (const fn in data) if (!(fn in original)) delete data[fn]
	Object.assign(data, original)
	jest.restoreAllMocks()
	Share.open.mockClear()
})

// Picks one of an Alert's buttons by its text
const choose = (text) =>
	jest
		.spyOn(Alert, 'alert')
		.mockImplementation((title, message, buttons) => buttons.find((b) => b.text == text).onPress?.())

// export_bookmarks answers its file as text; the share sheet gets it as a base64 data URL
const exported = []
const expectShared = (type, base64) =>
	waitFor(() =>
		expect(Share.open).toHaveBeenCalledWith(
			expect.objectContaining({
				url: `data:${type};base64,${base64}`,
				filename: 'hoardly',
				type,
			}),
		),
	)

it.each([
	['HTML', 'html', 'text/html'],
	['CSV', 'csv', 'text/csv'],
])('exports a Collection as %s to the share sheet', async (choice, format, type) => {
	exported.length = 0
	data.export_bookmarks = (args) => (exported.push(args), 'Café ☕ file')
	choose(choice)
	fireEvent.press(await screen.findByText('Projects'))
	await screen.findByText('First page')

	fireEvent.press(screen.getByLabelText('Export'))

	// UTF-8, so the accent and emoji survive
	await expectShared(type, 'Q2Fmw6kg4piVIGZpbGU=')
	expect(exported).toEqual([{ selection: { space: '1', search: '' }, format }])
})

it('lists the Bookmarks of a Collection, without those in Trash', async () => {
	fireEvent.press(await screen.findByText('Projects'))

	expect(await screen.findByText('First page')).toBeTruthy()
	expect(screen.getByText('Second page')).toBeTruthy()
	expect(screen.queryByText('Old page')).toBeNull()
})

it('marks a Bookmark with Issue log entries with its latest reason', async () => {
	bookmarks[0].issues = [
		{ reason: 'Not found (404)', retry_at: null, created_at: '2026-12-09T10:00:00+00:00' },
		{ reason: 'Timed out', retry_at: null, created_at: '2026-12-08T10:00:00+00:00' },
	]
	fireEvent.press(await screen.findByText('Projects'))

	expect(await screen.findByText('Not found (404)')).toBeTruthy()
	expect(screen.queryByText('Timed out')).toBeNull()
})

it('deletes a Bookmark to Trash', async () => {
	fireEvent.press(await screen.findByText('Projects'))
	await screen.findByText('First page')

	fireEvent.press(screen.getAllByLabelText('Delete')[0])

	await waitFor(() => expect(screen.queryByText('First page')).toBeNull())
	expect(bookmarks.filter((b) => b.deleted_at).map((b) => b.id)).toEqual([11, 13])
})

it.each([
	['Projects', '1'],
	['Unsorted', 'unsorted'],
	['All bookmarks', 'all'],
	['Trash', 'trash'],
])('%s: pull to refresh shows new Bookmarks, scrolling to the end loads the next page', async (name, space) => {
	fireEvent.press(await screen.findByText(name))
	const [item] = await screen.findAllByText(/page$/)

	// A Bookmark the server got meanwhile, in this space
	const added = (id, title) => ({
		...row(id, title, space == 'unsorted' ? null : 1),
		deleted_at: space == 'trash' ? '2026-12-12T00:00:00+00:00' : null,
	})
	bookmarks.push(added(15, 'New page'))
	fireEvent(item, 'refresh')
	expect(await screen.findByText('New page')).toBeTruthy()

	// A full first page (40) asks for the second
	bookmarks.push(...Array.from({ length: 40 }, (_, i) => added(100 + i, `Filler ${i}`)))
	fireEvent(item, 'refresh')
	await screen.findByText('Filler 0')
	fireEvent(screen.getByText('Filler 0'), 'endReached')
	await waitFor(() => expect(pages).toContainEqual([space, 1]))
})

it("saves a Collection's view", async () => {
	const patches = []
	data.update_collection = ({ id, patch }) => {
		patches.push([id, patch])
		return []
	}
	fireEvent.press(await screen.findByText('Projects'))
	await screen.findByText('First page')

	fireEvent.press(screen.getByLabelText('View'))
	fireEvent.press(await screen.findByText('Cards'))

	await waitFor(() => expect(patches).toEqual([[1, { view_settings: { view: 'grid' } }]]))
})

it('shows no cover area in Cards for a Bookmark without a cover', async () => {
	data.update_collection = () => []
	bookmarks[1].cover_url = 'https://example.com/b.png'
	fireEvent.press(await screen.findByText('Projects'))
	await screen.findByText('First page')

	fireEvent.press(screen.getByLabelText('View'))
	fireEvent.press(await screen.findByText('Cards'))

	// Only Second page's cover: First page has none, so no blank image takes its place
	await waitFor(() =>
		expect(screen.container.queryAll((i) => i.type == 'Image').map((i) => i.props.source?.uri ?? i.props.src)).toEqual([
			'https://example.com/b.png',
		]),
	)
})

it("saves Unsorted's sort in the settings", async () => {
	const patches = []
	data.update_settings = ({ patch }) => {
		patches.push(patch)
		return []
	}
	fireEvent.press(await screen.findByText('Unsorted'))
	await screen.findByText('Loose page')

	fireEvent.press(screen.getByLabelText('Sort by'))
	fireEvent.press(await screen.findByText('By name (A-Z)'))

	await waitFor(() => expect(patches).toEqual([{ spaces: { unsorted: { sort: 'name' } } }]))
})

describe('select mode', () => {
	// Projects open, First page and Second page selected
	beforeEach(async () => {
		fireEvent.press(await screen.findByText('Projects'))
		await screen.findByText('First page')
		fireEvent.press(screen.getAllByLabelText('Select')[0])
		fireEvent.press(await screen.findByText('Second page'))
		await screen.findByText('2 selected')
	})

	it('moves the selected Bookmarks', async () => {
		data.update_bookmarks = ({ selection: { ids }, patch }) => {
			bookmarks.forEach((b) => ids.includes(b.id) && (b.collection_id = patch.collection_id))
			return ids.length
		}
		fireEvent.press(screen.getByText('Move'))
		// The move screen covers Projects, whose nested Drafts would open it instead
		await waitFor(() => expect(screen.queryByText('First page')).toBeNull())
		fireEvent.press(screen.getByText('Drafts'))

		await waitFor(() => expect(bookmarks.map((b) => b.collection_id)).toEqual([2, 2, 1, null]))
	})

	it('tags the selected Bookmarks', async () => {
		const tagged = []
		data.add_tags = ({ selection: { ids }, names }) => tagged.push([ids, names])
		fireEvent.press(screen.getByText('Add tags'))
		fireEvent.changeText(await screen.findByPlaceholderText('Add tags...'), 'read,')
		await screen.findByText('read')
		fireEvent.press(screen.getByText('Add'))

		await waitFor(() => expect(tagged).toEqual([[[11, 12], ['read']]]))
	})

	it('exports the selected Bookmarks', async () => {
		exported.length = 0
		data.export_bookmarks = (args) => (exported.push(args), '<DL>')
		choose('HTML')
		fireEvent.press(screen.getByText('More'))
		fireEvent.press(await screen.findByText('Export'))

		await expectShared('text/html', 'PERMPg==')
		// The select mode keeps the last one picked first
		expect(exported).toEqual([{ selection: { ids: [12, 11] }, format: 'html' }])
	})

	it('deletes all Tags of the selected Bookmarks, after confirming', async () => {
		const cleared = []
		data.clear_tags = ({ selection }) => (cleared.push(selection), 2)
		choose('Delete all tags')
		fireEvent.press(screen.getByText('More'))
		fireEvent.press(await screen.findByText('Delete all tags'))

		await waitFor(() => expect(cleared).toEqual([{ ids: [11, 12] }]))
	})

	it('adds the selected Bookmarks to Favorites', async () => {
		const patches = []
		data.update_bookmarks = ({ selection, patch }) => (patches.push([selection, patch]), 2)
		fireEvent.press(screen.getByText('More'))
		fireEvent.press(await screen.findByText('Add to favorites'))

		await waitFor(() => expect(patches).toEqual([[{ ids: [11, 12] }, { favorite: true }]]))
	})

	it('deletes the selected Bookmarks to Trash', async () => {
		jest.spyOn(Alert, 'alert').mockImplementation((title, message, [remove]) => remove.onPress())
		fireEvent.press(screen.getByText('Delete'))

		await waitFor(() => expect(screen.queryByText('Second page')).toBeNull())
		expect(bookmarks.filter((b) => b.deleted_at).map((b) => b.id)).toEqual([11, 12, 13])
	})
})

describe('Reminder from the swipe actions', () => {
	const patches = []
	beforeEach(() => {
		patches.length = 0
		data.update_bookmark = ({ id, patch }) => {
			patches.push([id, patch])
			bookmarks = bookmarks.map((b) => (b.id == id ? { ...b, ...patch } : b))
			return bookmarks.filter((b) => b.id == id)
		}
	})

	const openReminder = async () => {
		fireEvent.press(await screen.findByText('Projects'))
		await screen.findByText('First page')
		fireEvent.press(screen.getAllByLabelText('Add reminder')[0])
	}

	it('sets a preset and returns to the list', async () => {
		await openReminder()
		fireEvent.press(await screen.findByText('Tonight'))

		await waitFor(() => expect(patches).toEqual([[11, { remind_at: expect.any(Date) }]]))
		expect(patches[0][1].remind_at.getHours()).toBe(21)
		await waitFor(() => expect(screen.queryByText('Tonight')).toBeNull())
		expect(screen.getByText('First page')).toBeTruthy()
	})

	it('shows the Reminder already set, and clears it', async () => {
		bookmarks[0].remind_at = '2099-12-20T09:00:00+00:00'
		await openReminder()
		fireEvent.press(await screen.findByLabelText('Clear reminder'))

		await waitFor(() => expect(patches).toEqual([[11, { remind_at: null }]]))
		await waitFor(() => expect(screen.queryByText('Tomorrow')).toBeNull())
		expect(screen.queryByLabelText('Clear reminder')).toBeNull()
	})

	it('leaves a move still saving alone', async () => {
		// The move's answer never comes
		const update = data.update_bookmark
		data.update_bookmark = (args) => {
			if (!('collection_id' in args.patch)) return update(args)
			patches.push([args.id, args.patch])
			return new Promise(() => {})
		}
		fireEvent.press(await screen.findByText('Projects'))
		await screen.findByText('First page')
		fireEvent.press(screen.getAllByLabelText('Move')[0])
		await waitFor(() => expect(screen.queryByText('First page')).toBeNull())
		fireEvent.press(screen.getByText('Drafts'))
		await screen.findByText('First page')

		fireEvent.press(screen.getAllByLabelText('Add reminder')[0])
		fireEvent.press(await screen.findByText('Tonight'))

		await waitFor(() => expect(patches).toHaveLength(2))
		expect(patches[0]).toEqual([11, { collection_id: 2 }])
		expect(patches[1]).toEqual([11, { remind_at: expect.any(Date) }])
	})

	it('says why a Reminder was not saved', async () => {
		data.update_bookmark = () => {
			throw new Error('Not today')
		}
		const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
		await openReminder()
		fireEvent.press(await screen.findByText('Tonight'))

		await waitFor(() => expect(alert).toHaveBeenCalledWith('Error', 'Not today'))
	})

	it('is not offered in Trash', async () => {
		fireEvent.press(await screen.findByText('Trash'))
		await screen.findByText('Old page')

		expect(screen.getByLabelText('Select')).toBeTruthy()
		expect(screen.queryByLabelText('Add reminder')).toBeNull()
	})
})

it('deletes a Bookmark forever from Trash', async () => {
	fireEvent.press(await screen.findByText('Trash'))
	await screen.findByText('Old page')
	expect(screen.queryByText('First page')).toBeNull()

	fireEvent.press(screen.getByLabelText('Delete'))

	await waitFor(() => expect(screen.queryByText('Old page')).toBeNull())
	expect(bookmarks.map((b) => b.id)).toEqual([11, 12, 14])
})
