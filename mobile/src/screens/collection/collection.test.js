import { Alert } from 'react-native'
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native'
import { State } from 'react-native-gesture-handler'
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils'
import { account, data } from '../../test/supabase'
import { renderApp } from '../../test/render'

jest.mock('data/modules/supabase', () => require('../../test/supabase').client)

const collection = (id, name, parent_id, position = 0) => ({
	id,
	name,
	parent_id,
	position,
	icon: null,
	expanded: true,
	view_settings: {},
	count: 0,
})

// A stateful backend for Collections and Groups, answering as the api functions do
let collections, settings, nextId
const original = { ...data }
beforeEach(async () => {
	account.level = 'aal1'
	account.factors = []
	// Work holds Projects (with Drafts inside) and Ideas; Home is empty
	collections = [collection(1, 'Projects', null, 0), collection(2, 'Drafts', 1), collection(3, 'Ideas', null, 1)]
	settings = {
		...original.get_settings[0],
		groups: [
			{ name: 'Work', collapsed: false, position: 0, collections: [1, 3] },
			{ name: 'Home', collapsed: false, position: 1, collections: [] },
		],
	}
	nextId = 10
	data.get_settings = () => [settings]
	data.update_settings = () => [settings]
	data.set_groups = ({ groups }) => {
		settings = { ...settings, groups: groups.map((g, position) => ({ ...g, position })) }
	}
	data.list_collections = () => collections.map((c) => ({ ...c }))
	// All, Unsorted and Trash keep the fake's counts; a Collection opened holds no Bookmarks
	data.list_bookmarks = ({ space }) => (isNaN(space) ? original.list_bookmarks : [])
	data.save_collection = ({ item }) => {
		const row = { ...collection(nextId++, item.name, item.parent_id ?? null), ...item }
		collections.push(row)
		return [row]
	}
	data.update_collection = ({ id, patch }) => {
		const row = collections.find((c) => c.id == id)
		Object.assign(row, patch)
		return [row]
	}
	// Nested ones go too; their Bookmarks go to Trash in SQL (pgTAP covers it)
	data.delete_collections = ({ ids }) => {
		const gone = (c) => ids.includes(c.id) || (c.parent_id && gone(collections.find((p) => p.id == c.parent_id)))
		const n = collections.length
		collections = collections.filter((c) => !gone(c))
		return n - collections.length
	}
	await renderApp()
	await screen.findByText('Projects')
})
afterEach(() => {
	for (const fn in data) if (!(fn in original)) delete data[fn]
	Object.assign(data, original)
	jest.restoreAllMocks()
})

// Confirms an Alert with its last button
const confirm = () =>
	jest.spyOn(Alert, 'alert').mockImplementation((title, message, buttons) => buttons?.at(-1).onPress?.())

const icons = 'https://hoardly-app.pages.dev/icons'
const iconSources = () => iconImages().map((i) => i.props.source.uri)
const iconImages = () => screen.container.queryAll((i) => i.type == 'Image' && i.props.source?.uri)

const groupNames = () => settings.groups.map((g) => [g.name, g.collections])

describe('Collections', () => {
	it('creates one in a Group', async () => {
		await fireEvent.press(screen.getByLabelText('Create collection Home'))
		await fireEvent.changeText(await screen.findByPlaceholderText('Name'), 'Recipes')
		await fireEvent.press(screen.getByText('Create'))

		// Listed under Home, behind the new Collection the app opens
		expect(await screen.findByText('Recipes', { includeHiddenElements: true })).toBeTruthy()
		expect(collections.at(-1)).toMatchObject({ id: 10, name: 'Recipes', parent_id: null })
		await waitFor(() =>
			expect(groupNames()).toEqual([
				['Work', [1, 3]],
				['Home', [10]],
			]),
		)
	})

	it('creates one inside another', async () => {
		await fireEvent.press(screen.getByLabelText('Create nested collection Ideas'))
		await fireEvent.changeText(await screen.findByPlaceholderText('Name'), 'Later')
		await fireEvent.press(screen.getByText('Create'))

		expect(await screen.findByText('Later')).toBeTruthy()
		expect(collections.at(-1)).toMatchObject({ name: 'Later', parent_id: 3 })
	})

	it('renames one', async () => {
		await fireEvent.press(screen.getByLabelText('Edit Ideas'))
		const input = await screen.findByDisplayValue('Ideas')
		await fireEvent.changeText(input, 'Thoughts')
		await fireEvent(input, 'submitEditing')

		expect(await screen.findByText('Thoughts')).toBeTruthy()
		await waitFor(() => expect(collections[2].name).toBe('Thoughts'))
	})

	it('changes its icon', async () => {
		const fetch = jest.spyOn(global, 'fetch').mockResolvedValue({ ok: false, headers: { get: () => '' } })
		await fireEvent.press(screen.getByLabelText('Edit Ideas'))
		await fireEvent.press(await screen.findByText('Icon'))
		await fireEvent.changeText(await screen.findByPlaceholderText('Search icon...'), 'star')
		await fireEvent.press(await screen.findByLabelText('noto:star'))

		await waitFor(() => expect(collections[2].icon).toBe('noto:star'))
		// Back on the edit screen, as a PNG: Android's Image can't draw SVG
		await screen.findByDisplayValue('Ideas')
		await waitFor(() => expect(iconSources()).toContain(`${icons}/noto/star.png`))
		// Fetched to be kept on the phone
		await waitFor(() => expect(fetch).toHaveBeenCalledWith(`${icons}/noto/star.png`))
	})

	it('keeps a new name typed before moving it', async () => {
		await fireEvent.press(screen.getByLabelText('Edit Ideas'))
		await fireEvent.changeText(await screen.findByDisplayValue('Ideas'), 'Thoughts')
		await fireEvent.press(screen.getByText('Path'))
		await fireEvent.press(await screen.findByText('Drafts'))

		await waitFor(() => expect(collections[2].parent_id).toBe(2))
		await screen.findByDisplayValue('Thoughts')
		expect(collections[2].name).toBe('Thoughts')
	})

	it('moves one into another', async () => {
		await fireEvent.press(screen.getByLabelText('Edit Ideas'))
		await fireEvent.press(await screen.findByText('Path'))
		await fireEvent.press(await screen.findByText('Drafts'))

		await waitFor(() => expect(collections[2].parent_id).toBe(2))
		await waitFor(() =>
			expect(groupNames()).toEqual([
				['Work', [1]],
				['Home', []],
			]),
		)
	})

	it('moves one to another Group', async () => {
		await fireEvent.press(screen.getByLabelText('Edit Drafts'))
		await fireEvent.press(await screen.findByText('Path'))
		await fireEvent.press(await screen.findByText('Home'))

		await waitFor(() => expect(collections[1].parent_id).toBeNull())
		await waitFor(() =>
			expect(groupNames()).toEqual([
				['Work', [1, 3]],
				['Home', [2]],
			]),
		)
	})

	it('deletes one with its nested Collections', async () => {
		const error = jest.spyOn(console, 'error')
		await fireEvent.press(screen.getByLabelText('Delete Projects'))
		await fireEvent.press(await screen.findByText('Delete collection'))

		await waitFor(() => expect(screen.queryByText('Projects')).toBeNull())
		expect(screen.queryByText('Drafts')).toBeNull()
		expect(collections.map((c) => c.id)).toEqual([3])
		await waitFor(() =>
			expect(groupNames()).toEqual([
				['Work', [3]],
				['Home', []],
			]),
		)
		// It goes back once, to the list
		expect(error.mock.calls.filter(([message]) => String(message).includes('GO_BACK'))).toEqual([])
	})
})

describe('Collections: tidy up', () => {
	it('merges one into another, after confirming', async () => {
		const merges = []
		data.merge_collections = ({ ids, to }) => {
			merges.push([ids, to])
			collections = collections.filter((c) => !ids.includes(c.id))
			return ids.length
		}
		confirm()
		await fireEvent.press(screen.getByLabelText('Edit Ideas'))
		await fireEvent.press(await screen.findByText('Merge into…'))
		await fireEvent.press(await screen.findByText('Drafts'))

		await waitFor(() => expect(merges).toEqual([[[3], 2]]))
		await waitFor(() => expect(screen.queryByText('Ideas')).toBeNull())
		expect(screen.getByText('Projects')).toBeTruthy()
	})

	it('deletes every empty Collection, after confirming', async () => {
		data.remove_empty_collections = () => {
			collections = collections.filter((c) => c.id != 3)
			return 1
		}
		confirm()
		await fireEvent.press(screen.getByLabelText('More Work'))
		await fireEvent.press(await screen.findByText('Delete all empty collections'))

		await waitFor(() => expect(screen.queryByText('Ideas')).toBeNull())
		expect(screen.getByText('Projects')).toBeTruthy()
	})
})

function sortableList() {
	let list = screen.getByText('Projects')
	while (!list.props.onSortEnd) list = list.parent
	return list
}

// Where the row keyed `key` (a Collection's id or a Group's) is in the sortable list
const rowIndex = (key) => sortableList().props.data.findIndex((row) => String(row.item?._id ?? row._id) == key)

// Drags the row keyed `from` onto the row keyed `to`, as the sortable list ends it
const drag = (from, to) => fireEvent(sortableList(), 'sortEnd', { from: rowIndex(from), to: rowIndex(to) })

describe('Collections: tapping on the home screen', () => {
	it('expands and collapses an empty one that holds others', async () => {
		await fireEvent.press(screen.getByText('Projects'))
		await waitFor(() => expect(screen.queryByText('Drafts')).toBeNull())
		await waitFor(() => expect(collections[0].expanded).toBe(false))

		await fireEvent.press(screen.getByText('Projects'))
		expect(await screen.findByText('Drafts')).toBeTruthy()
		// Still on the home screen
		expect(screen.getByText('Work')).toBeTruthy()
	})

	it('opens an empty one that holds no others', async () => {
		await fireEvent.press(screen.getByText('Ideas'))

		expect(await screen.findByText('No bookmarks')).toBeTruthy()
		expect(screen.queryByText('Work')).toBeNull()
	})

	it('opens one that holds Bookmarks and others', async () => {
		collections[0].count = 3
		await fireEvent(screen.getByText('Projects'), 'refresh')
		await screen.findByText('3')
		await fireEvent.press(screen.getByText('Projects'))

		await waitFor(() => expect(screen.queryByText('Work')).toBeNull())
	})
})

describe('Collections: dragging', () => {
	it('picks up the one held after the list got shorter and jumped to fit', async () => {
		const rowHeight = 48
		const scrolled = 48

		// Android reports this jump as scrolling, without a scroll end
		await fireEvent.scroll(screen.getByText('Ideas'), {
			nativeEvent: {
				contentOffset: { x: 0, y: scrolled },
				contentSize: { width: 400, height: 2000 },
				layoutMeasurement: { width: 400, height: 800 },
			},
		})
		const finger = { x: 100, y: rowHeight * rowIndex('3') + rowHeight / 2 - scrolled }
		await act(() =>
			fireGestureHandler(getByGestureTestId('sortable-list'), [
				{ state: State.BEGAN, ...finger },
				{ state: State.ACTIVE, ...finger },
			]),
		)

		// Its own row, and the copy under the finger
		expect(screen.getAllByText('Ideas')).toHaveLength(2)
		expect(screen.getAllByText('Drafts')).toHaveLength(1)
	})

	it('reorders one within its Group', async () => {
		await drag('3', '1')

		await waitFor(() =>
			expect(groupNames()).toEqual([
				['Work', [3, 1]],
				['Home', []],
			]),
		)
	})

	it('nests one by dropping it among nested Collections', async () => {
		// Dragged up onto Drafts: before it, inside Projects
		await drag('3', '2')

		await waitFor(() => expect(collections[2]).toMatchObject({ parent_id: 1, position: 0 }))
		await waitFor(() =>
			expect(groupNames()).toEqual([
				['Work', [1]],
				['Home', []],
			]),
		)
	})
})

describe('Groups', () => {
	it('creates one', async () => {
		await fireEvent.press(screen.getByLabelText('More Work'))
		await fireEvent.press(await screen.findByText('Create New group'))
		await fireEvent.changeText(await screen.findByPlaceholderText('Enter title'), 'Hobbies')
		await fireEvent.press(screen.getByText('Create'))

		expect(await screen.findByText('Hobbies')).toBeTruthy()
		await waitFor(() =>
			expect(groupNames()).toEqual([
				['Work', [1, 3]],
				['Home', []],
				['Hobbies', []],
			]),
		)
	})

	it('renames one', async () => {
		await fireEvent.press(screen.getByLabelText('More Work'))
		const input = await screen.findByDisplayValue('Work')
		await fireEvent.changeText(input, 'Job')
		await fireEvent(input, 'submitEditing')

		expect(await screen.findByText('Job')).toBeTruthy()
		await waitFor(() =>
			expect(groupNames()).toEqual([
				['Job', [1, 3]],
				['Home', []],
			]),
		)
	})

	it('reorders them by dragging', async () => {
		// The app numbers Groups g1, g2... in their order
		await drag('g2', 'g1')

		await waitFor(() =>
			expect(groupNames()).toEqual([
				['Home', []],
				['Work', [1, 3]],
			]),
		)
	})

	it('deletes an empty one', async () => {
		await fireEvent.press(screen.getByLabelText('More Home'))
		await fireEvent.press(await screen.findByText('Delete group'))

		await waitFor(() => expect(screen.queryByText('Home')).toBeNull())
		expect(groupNames()).toEqual([['Work', [1, 3]]])
	})

	it('deletes an empty one above another, which keeps its name', async () => {
		// Home first: deleting it hands its id (g1) to Work
		await drag('g2', 'g1')
		await waitFor(() => expect(groupNames()[0][0]).toBe('Home'))
		await fireEvent.press(screen.getByLabelText('More Home'))
		await fireEvent.press(await screen.findByText('Delete group'))

		await waitFor(() => expect(screen.queryByText('Delete group')).toBeNull())
		await waitFor(() => expect(screen.getByText('Projects')).toBeTruthy())
		expect(groupNames()).toEqual([['Work', [1, 3]]])
	})

	it('keeps one that holds Collections', async () => {
		await fireEvent.press(screen.getByLabelText('More Work'))
		await fireEvent.press(await screen.findByText('Delete group'))

		expect(await screen.findByText('You cannot delete a populated group!')).toBeTruthy()
		expect(groupNames()).toEqual([
			['Work', [1, 3]],
			['Home', []],
		])
	})
})
