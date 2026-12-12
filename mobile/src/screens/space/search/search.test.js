import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { account, data } from '../../../test/supabase'
import { renderApp } from '../../../test/render'

jest.mock('data/modules/supabase', () => require('../../../test/supabase').client)

const row = (id, title, tags = []) => ({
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
	collection_id: 1,
	deleted_at: null,
	remind_at: null,
	needs_details: false,
	tags,
	issues: [],
})

// A small backend: list_bookmarks finds a word in the title or `#tag`, as the SQL search does for these queries;
// the Tag functions change `bookmarks`
let bookmarks, searches, sorts
const original = { ...data }
beforeEach(async () => {
	account.level = 'aal1'
	account.factors = []
	bookmarks = [row(11, 'React guide', ['dev']), row(12, 'Pasta recipe', ['food']), row(13, 'Vue guide', ['dev'])]
	searches = []
	sorts = {}
	data.list_bookmarks = ({ space, search = '', sort }) => {
		sorts[search] = sort
		searches.push([space, search])
		const words = search.split(/\s+/).filter(Boolean)
		const rows = bookmarks.filter((b) =>
			words.every((w) =>
				w.startsWith('#') ? b.tags.includes(w.slice(1)) : b.title.toLowerCase().includes(w.toLowerCase()),
			),
		)
		return rows.map((b) => ({ ...b, count: rows.length }))
	}
	data.list_tags = () => {
		const counts = {}
		bookmarks.forEach((b) => b.tags.forEach((t) => (counts[t] = (counts[t] || 0) + 1)))
		return Object.entries(counts).map(([name, count]) => ({ name, count }))
	}
	data.bookmark_filters = {
		...original.bookmark_filters,
		note: 1,
		reminder: 1,
		duplicates: 1,
		types: [{ type: 'link', count: 3 }],
	}
	// As the real one: names match ignoring case and spaces, and a name another Tag has merges into it
	data.rename_tag = ({ old, new: name }) => {
		const key = (n) => n.trim().toLowerCase()
		const other = bookmarks.flatMap((b) => b.tags).find((t) => key(t) == key(name) && key(t) != key(old))
		const target = other || name.trim()
		bookmarks.forEach((b) => (b.tags = [...new Set(b.tags.map((t) => (key(t) == key(old) ? target : t)))]))
		return target
	}
	data.delete_tags = ({ names }) => {
		bookmarks.forEach((b) => (b.tags = b.tags.filter((t) => !names.includes(t))))
		return names.length
	}
	await renderApp()
})
afterEach(() => {
	for (const fn in data) if (!(fn in original)) delete data[fn]
	Object.assign(data, original)
})

it('searches all Bookmarks', async () => {
	fireEvent.press(await screen.findByLabelText('Search'))
	const field = await screen.findByPlaceholderText('Search')

	fireEvent.changeText(field, 'guide')
	fireEvent(await screen.findByDisplayValue('guide'), 'submitEditing')

	// The empty query listed everything first
	await waitFor(() => expect(screen.queryByText('Pasta recipe')).toBeNull())
	expect(screen.getByText('React guide')).toBeTruthy()
	expect(screen.getByText('Vue guide')).toBeTruthy()
	expect(searches).toContainEqual(['all', 'guide'])
	// Most relevant first, as the web app sorts a search
	expect(sorts.guide).toBe('relevance')
})

it('shows filters and Tags while searching, and a tap narrows the search', async () => {
	fireEvent.press(await screen.findByLabelText('Search'))
	const field = await screen.findByPlaceholderText('Search')

	// Empty query: the filters
	expect(await screen.findByText('Notes')).toBeTruthy()
	expect(screen.getByText('Reminders')).toBeTruthy()
	expect(screen.getByText('Duplicates')).toBeTruthy()

	// Typing a Tag's start suggests it
	fireEvent.changeText(field, '#d')
	await screen.findByText('Narrow your search')
	// Home, under this screen, and the Bookmarks found list it too: the suggestions, on top, come last
	fireEvent.press(screen.getAllByText('dev').at(-1))

	await waitFor(() => expect(searches).toContainEqual(['all', '#dev']))
	await waitFor(() => expect(screen.queryByText('Pasta recipe')).toBeNull())
	expect(screen.getByText('React guide')).toBeTruthy()
})

it('opens a Tag from home and lists its Bookmarks', async () => {
	fireEvent.press(await screen.findByText('food'))

	expect(await screen.findByText('Pasta recipe')).toBeTruthy()
	expect(screen.queryByText('React guide')).toBeNull()
	expect(searches).toContainEqual(['all', '#food'])
})

describe('Tag edit', () => {
	const edit = async (name) => {
		fireEvent.press(await screen.findByLabelText(`Edit ${name}`))
		return await screen.findByDisplayValue(name)
	}

	it('renames a Tag', async () => {
		const field = await edit('food')
		fireEvent.changeText(field, 'cooking')
		fireEvent(await screen.findByDisplayValue('cooking'), 'submitEditing')

		expect(await screen.findByText('cooking')).toBeTruthy()
		expect(bookmarks[1].tags).toEqual(['cooking'])
	})

	it('keeps a Tag left unchanged', async () => {
		fireEvent(await edit('food'), 'submitEditing')

		await waitFor(() => expect(screen.queryByDisplayValue('food')).toBeNull())
		expect(screen.getByText('food')).toBeTruthy()
	})

	it('merges a Tag into one of the same name', async () => {
		const field = await edit('food')
		// The server matches names ignoring case and spaces
		fireEvent.changeText(field, 'Dev ')
		fireEvent(await screen.findByDisplayValue('Dev '), 'submitEditing')

		await waitFor(() => expect(screen.queryByText('food')).toBeNull())
		expect(screen.getAllByText('dev')).toHaveLength(1)
		expect(bookmarks.map((b) => b.tags)).toEqual([['dev'], ['dev'], ['dev']])
	})

	it('deletes a Tag', async () => {
		await edit('food')
		fireEvent.press(screen.getByText('Delete'))

		await waitFor(() => expect(screen.queryByText('food')).toBeNull())
		expect(bookmarks[1].tags).toEqual([])
	})
})
